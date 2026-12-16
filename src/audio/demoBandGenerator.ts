/**
 * Procedural 10-track live band stem generator (112 BPM, 4-bar seamless loop).
 * Designed specifically for sound engineering training:
 * - Snare & Kick include realistic stage/hi-hat bleed to practice Noise Gates.
 * - Bass & Lead Vocal include wide dynamic accents to practice Compressors.
 * - Vocal & Guitars include low-mid proximity buildup to practice HPF & Parametric EQ.
 * - Drums/Vocals/Guitars work cleanly with Subgroups, Monitor Aux Sends, and FX Sends.
 */

export interface DemoTrackResult {
  channelIndex: number;
  name: string;
  trackName: string;
  buffer: AudioBuffer;
}

function createNoise(seedInit: number): () => number {
  let seed = seedInit >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Simple 2-pole resonant bandpass filter helper for realistic vocal formants / drum resonance
 */
function applyBandpassInPlace(
  src: Float32Array,
  dst: Float32Array,
  freq: number,
  q: number,
  gain: number,
  sr: number
): void {
  const w0 = (2 * Math.PI * freq) / sr;
  const alpha = Math.sin(w0) / (2 * q);
  const b0 = alpha;
  const b1 = 0;
  const b2 = -alpha;
  const a0 = 1 + alpha;
  const a1 = -2 * Math.cos(w0);
  const a2 = 1 - alpha;

  const nb0 = b0 / a0, nb1 = b1 / a0, nb2 = b2 / a0;
  const na1 = a1 / a0, na2 = a2 / a0;

  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < src.length; i++) {
    const x0 = src[i];
    const y0 = nb0 * x0 + nb1 * x1 + nb2 * x2 - na1 * y1 - na2 * y2;
    x2 = x1; x1 = x0;
    y2 = y1; y1 = y0;
    dst[i] += y0 * gain;
  }
}

function applyLowpassInPlace(buf: Float32Array, cutoffHz: number, sr: number): void {
  const alpha = Math.exp((-2 * Math.PI * cutoffHz) / sr);
  let y = 0;
  for (let i = 0; i < buf.length; i++) {
    y = (1 - alpha) * buf[i] + alpha * y;
    buf[i] = y;
  }
}

function applyHighpassInPlace(buf: Float32Array, cutoffHz: number, sr: number): void {
  const rc = 1 / (2 * Math.PI * cutoffHz);
  const dt = 1 / sr;
  const alpha = rc / (rc + dt);
  let prevX = 0;
  let prevY = 0;
  for (let i = 0; i < buf.length; i++) {
    const y = alpha * (prevY + buf[i] - prevX);
    prevX = buf[i];
    prevY = y;
    buf[i] = y;
  }
}

export function generateDemoBandTracks(ctx: BaseAudioContext): DemoTrackResult[] {
  const sr = ctx.sampleRate;
  const bpm = 112;
  const beatSec = 60 / bpm;
  const sixteenthSec = beatSec / 4;
  const totalBeats = 16; // 4 bars of 4/4
  const totalSec = totalBeats * beatSec;
  const totalSamples = Math.floor(totalSec * sr);

  const rand = createNoise(20261216);

  const makeMono = (data: Float32Array): AudioBuffer => {
    const buf = ctx.createBuffer(1, totalSamples, sr);
    buf.getChannelData(0).set(data);
    return buf;
  };

  const makeStereo = (left: Float32Array, right: Float32Array): AudioBuffer => {
    const buf = ctx.createBuffer(2, totalSamples, sr);
    buf.getChannelData(0).set(left);
    buf.getChannelData(1).set(right);
    return buf;
  };

  // ==================== 1. KICK (CH 0) ====================
  const kick = new Float32Array(totalSamples);
  // 16th-note grid per bar (64 steps total)
  const kickSteps = [
    0, 6, 10, 14,
    16, 22, 26,
    32, 38, 42, 46,
    48, 54, 58, 61,
  ];
  for (const step of kickSteps) {
    const start = Math.floor(step * sixteenthSec * sr);
    const vel = step % 16 === 0 ? 1.0 : 0.82;
    const len = Math.floor(0.28 * sr);
    let phase = 0;
    for (let i = 0; i < len && start + i < totalSamples; i++) {
      const t = i / sr;
      const freq = 52 + 125 * Math.exp(-t * 42);
      phase += (2 * Math.PI * freq) / sr;
      const body = Math.sin(phase) * Math.exp(-t * 11);
      // Intentional 320 Hz boxiness + beater click
      const boxy = Math.sin(2 * Math.PI * 310 * t) * Math.exp(-t * 30) * 0.24;
      const click = rand() * Math.exp(-t * 180) * 0.35;
      kick[start + i] += (body * 0.85 + boxy + click) * vel * 0.72;
    }
  }

  // ==================== 2. HI-HAT (CH 2) ====================
  // Generate Hi-Hat first so we can inject realistic bleed into Snare & Kick!
  const hihat = new Float32Array(totalSamples);
  for (let step = 0; step < 64; step++) {
    const start = Math.floor(step * sixteenthSec * sr);
    const isOpen = step % 16 === 14;
    const accent = step % 4 === 0 ? 1.0 : step % 2 === 0 ? 0.65 : 0.38;
    const decay = isOpen ? 9 : 55;
    const len = Math.floor((isOpen ? 0.24 : 0.07) * sr);
    for (let i = 0; i < len && start + i < totalSamples; i++) {
      const t = i / sr;
      // Metallic inharmonic partials + noise
      const metal =
        Math.sin(2 * Math.PI * 3420 * t) * 0.25 +
        Math.sin(2 * Math.PI * 5180 * t) * 0.25 +
        Math.sin(2 * Math.PI * 7890 * t) * 0.2 +
        rand() * 0.7;
      hihat[start + i] += metal * Math.exp(-t * decay) * accent * 0.38;
    }
  }
  applyHighpassInPlace(hihat, 4200, sr);
  // Add realistic stage low-end rumble to Hi-Hat mic (great for practicing HPF!)
  for (let i = 0; i < totalSamples; i++) {
    hihat[i] += kick[i] * 0.14;
  }

  // ==================== 3. SNARE (CH 1) ====================
  const snare = new Float32Array(totalSamples);
  const snareSteps = [
    4, 12,
    20, 28, 31,
    36, 44,
    52, 60, 62,
  ];
  for (const step of snareSteps) {
    const start = Math.floor(step * sixteenthSec * sr);
    const isGhost = step === 31 || step === 62;
    const vel = isGhost ? 0.42 : 0.95;
    const len = Math.floor(0.24 * sr);
    let phase = 0;
    for (let i = 0; i < len && start + i < totalSamples; i++) {
      const t = i / sr;
      const freq = 188 + 90 * Math.exp(-t * 55);
      phase += (2 * Math.PI * freq) / sr;
      const shell = Math.sin(phase) * Math.exp(-t * 18);
      const ring = Math.sin(2 * Math.PI * 640 * t) * Math.exp(-t * 14) * 0.22;
      const wires = rand() * Math.exp(-t * 22);
      snare[start + i] += (shell * 0.65 + ring + wires * 0.55) * vel * 0.68;
    }
  }
  // Inject realistic hi-hat + stage bleed into Snare mic (~-22 dB) so Gate practice is crystal clear!
  for (let i = 0; i < totalSamples; i++) {
    snare[i] += hihat[i] * 0.24 + kick[i] * 0.11;
  }
  // Subtle stage bleed on kick mic too
  for (let i = 0; i < totalSamples; i++) {
    kick[i] += hihat[i] * 0.08 + snare[i] * 0.05;
  }

  // ==================== 4. OVERHEADS STEREO (CH 3) ====================
  const ohL = new Float32Array(totalSamples);
  const ohR = new Float32Array(totalSamples);
  // Crash cymbal on Bar 1 Beat 1 & Bar 3 Beat 1
  for (const crashStep of [0, 32]) {
    const start = Math.floor(crashStep * sixteenthSec * sr);
    const len = Math.floor(1.5 * sr);
    for (let i = 0; i < len && start + i < totalSamples; i++) {
      const t = i / sr;
      const env = Math.exp(-t * 2.4) * (1 - Math.exp(-t * 200));
      const nL = (rand() * 0.7 + Math.sin(2 * Math.PI * 4120 * t) * 0.2) * env * 0.26;
      const nR = (rand() * 0.7 + Math.sin(2 * Math.PI * 4390 * t) * 0.2) * env * 0.26;
      ohL[start + i] += nL;
      ohR[start + i] += nR;
    }
  }
  applyHighpassInPlace(ohL, 1800, sr);
  applyHighpassInPlace(ohR, 1800, sr);
  // Blend wide drum kit ambience into overheads
  for (let i = 0; i < totalSamples; i++) {
    const d1 = i > 180 ? snare[i - 180] : 0;
    const d2 = i > 230 ? snare[i - 230] : 0;
    ohL[i] += hihat[i] * 0.42 + d1 * 0.25 + kick[i] * 0.22;
    ohR[i] += hihat[i] * 0.22 + d2 * 0.25 + kick[i] * 0.22;
  }

  // ==================== 5. ELECTRIC BASS (CH 4) ====================
  const bass = new Float32Array(totalSamples);
  // [step, durationIn16ths, midiNote, velocity (deliberately dynamic!)]
  const bassNotes: [number, number, number, number][] = [
    // Bar 1: Dm
    [0, 3, 38, 0.95], [3, 2, 38, 0.45], [6, 2, 41, 0.65], [8, 2, 43, 0.55], [10, 3, 45, 1.0], [14, 2, 43, 0.5],
    // Bar 2: Gm
    [16, 3, 43, 0.92], [20, 2, 43, 0.48], [22, 2, 46, 0.72], [26, 3, 45, 0.98], [30, 2, 41, 0.52],
    // Bar 3: Bb
    [32, 3, 46, 0.95], [36, 2, 46, 0.44], [38, 2, 45, 0.62], [42, 3, 43, 0.96], [46, 2, 41, 0.5],
    // Bar 4: A7
    [48, 3, 45, 0.95], [52, 2, 45, 0.45], [54, 2, 48, 0.8], [58, 3, 45, 1.0], [62, 2, 40, 0.58],
  ];
  for (const [step, dur16, midi, vel] of bassNotes) {
    const start = Math.floor(step * sixteenthSec * sr);
    const len = Math.floor(dur16 * sixteenthSec * sr);
    const f = midiToFreq(midi);
    for (let i = 0; i < len && start + i < totalSamples; i++) {
      const t = i / sr;
      const env = Math.min(1, t / 0.008) * Math.exp(-t * 3.2) * (i > len - 400 ? (len - i) / 400 : 1);
      // Rich fundamental + punchy 2nd/3rd harmonics + slap transient on high velocity
      const tone =
        Math.sin(2 * Math.PI * f * t) * 0.72 +
        Math.sin(2 * Math.PI * f * 2 * t) * 0.34 * Math.exp(-t * 4) +
        Math.sin(2 * Math.PI * f * 3 * t) * 0.16 * Math.exp(-t * 8) +
        (vel > 0.9 ? Math.sin(2 * Math.PI * f * 6 * t) * 0.22 * Math.exp(-t * 28) : 0);
      bass[start + i] += tone * env * vel * 0.62;
    }
  }
  applyLowpassInPlace(bass, 1800, sr);

  // ==================== 6. RHYTHM GUITAR (CH 5) ====================
  const gtrRhythm = new Float32Array(totalSamples);
  const chords: [number, number[]][] = [
    [0, [50, 57, 60, 65]],   // Dm7
    [16, [55, 58, 62, 65]],  // Gm7
    [32, [58, 62, 65, 69]],  // Bbmaj7
    [48, [57, 61, 64, 67]],  // A7
  ];
  const strumOffsets = [2, 6, 10, 14];
  for (const [barStart, notes] of chords) {
    for (const off of strumOffsets) {
      const step = barStart + off;
      const start = Math.floor(step * sixteenthSec * sr);
      const dur = off === 10 ? 0.22 : 0.13;
      const len = Math.floor(dur * sr);
      notes.forEach((midi, nIdx) => {
        const f = midiToFreq(midi);
        const strumDelay = Math.floor(nIdx * 0.006 * sr);
        for (let i = 0; i < len && start + strumDelay + i < totalSamples; i++) {
          const t = i / sr;
          const env = Math.min(1, t / 0.004) * Math.exp(-t * (off === 10 ? 7 : 15));
          // Saw-like warm electric guitar harmonics
          const s =
            Math.sin(2 * Math.PI * f * t) * 0.5 +
            Math.sin(2 * Math.PI * f * 2 * t) * 0.32 +
            Math.sin(2 * Math.PI * f * 3 * t) * 0.18 +
            Math.sin(2 * Math.PI * f * 4 * t) * 0.09;
          gtrRhythm[start + strumDelay + i] += Math.tanh(s * 1.4) * env * 0.14;
        }
      });
    }
  }
  applyLowpassInPlace(gtrRhythm, 3400, sr);

  // ==================== 7. LEAD GUITAR (CH 6) ====================
  const gtrLead = new Float32Array(totalSamples);
  const leadNotes: [number, number, number][] = [
    [4, 4, 69], [8, 2, 72], [10, 4, 74],
    [20, 3, 72], [23, 3, 70], [26, 4, 69],
    [36, 4, 65], [40, 2, 69], [42, 4, 70],
    [52, 3, 69], [55, 3, 67], [58, 5, 64],
  ];
  for (const [step, dur16, midi] of leadNotes) {
    const start = Math.floor(step * sixteenthSec * sr);
    const len = Math.floor(dur16 * sixteenthSec * sr);
    const baseF = midiToFreq(midi);
    let phase = 0;
    for (let i = 0; i < len && start + i < totalSamples; i++) {
      const t = i / sr;
      const vib = 1 + 0.006 * Math.sin(2 * Math.PI * 5.6 * t) * Math.min(1, t / 0.15);
      phase += (2 * Math.PI * baseF * vib) / sr;
      const env = Math.min(1, t / 0.012) * Math.exp(-t * 2.2) * (i > len - 600 ? (len - i) / 600 : 1);
      const raw = Math.sin(phase) + 0.45 * Math.sin(2 * phase) + 0.25 * Math.sin(3 * phase);
      gtrLead[start + i] += Math.tanh(raw * 1.7) * env * 0.22;
    }
  }
  applyLowpassInPlace(gtrLead, 4200, sr);

  // ==================== 8. KEYS / ELECTRIC PIANO STEREO (CH 7) ====================
  const keysL = new Float32Array(totalSamples);
  const keysR = new Float32Array(totalSamples);
  for (const [barStart, notes] of chords) {
    const start = Math.floor(barStart * sixteenthSec * sr);
    const len = Math.floor(15 * sixteenthSec * sr);
    notes.forEach((midi, idx) => {
      const f = midiToFreq(midi);
      const panL = 0.7 - idx * 0.12;
      const panR = 0.3 + idx * 0.12;
      for (let i = 0; i < len && start + i < totalSamples; i++) {
        const t = i / sr;
        const env = Math.min(1, t / 0.015) * Math.exp(-t * 1.1) * (i > len - 1200 ? (len - i) / 1200 : 1);
        const trem = 0.85 + 0.15 * Math.sin(2 * Math.PI * 3.8 * t);
        const tine = Math.sin(2 * Math.PI * f * 7 * t) * Math.exp(-t * 24) * 0.12;
        const body = Math.sin(2 * Math.PI * f * t) * 0.7 + Math.sin(2 * Math.PI * f * 2 * t) * 0.18;
        const sample = (body + tine) * env * trem * 0.14;
        keysL[start + i] += sample * panL;
        keysR[start + i] += sample * panR;
      }
    });
  }

  // ==================== 9. LEAD VOCAL (CH 8) ====================
  // Formant-filtered expressive vocal melody with intentional low-mid mud (~280 Hz) & wide dynamics
  const voxSource = new Float32Array(totalSamples);
  const voxNotes: [number, number, number, number][] = [
    // [step, dur16, midi, vel]
    [0, 5, 62, 0.88], [6, 3, 65, 0.62], [10, 5, 69, 1.0],
    [18, 4, 67, 0.68], [22, 4, 65, 0.76], [26, 5, 62, 0.92],
    [34, 5, 65, 0.85], [40, 3, 69, 0.65], [44, 4, 70, 1.0],
    [50, 5, 69, 0.95], [56, 3, 67, 0.60], [59, 4, 64, 0.82],
  ];
  for (const [step, dur16, midi, vel] of voxNotes) {
    const start = Math.floor(step * sixteenthSec * sr);
    const len = Math.floor(dur16 * sixteenthSec * sr);
    const f = midiToFreq(midi);
    let phase = 0;
    for (let i = 0; i < len && start + i < totalSamples; i++) {
      const t = i / sr;
      const vib = 1 + 0.011 * Math.sin(2 * Math.PI * 5.3 * t) * Math.min(1, t / 0.18);
      phase += (2 * Math.PI * f * vib) / sr;
      const env = Math.min(1, t / 0.035) * (i > len - 1500 ? (len - i) / 1500 : 1);
      // Glottal pulse wave (rich odd + even harmonics) + breathiness
      const saw = ((phase / (2 * Math.PI)) % 1) * 2 - 1;
      const breath = rand() * 0.08;
      // Intentional proximity low-end rumble below 110 Hz so HPF practice shines!
      const proximity = Math.sin(2 * Math.PI * 82 * t) * 0.22;
      voxSource[start + i] += (saw * 0.65 + breath + proximity) * env * vel * 0.45;
    }
  }
  const voxOut = new Float32Array(totalSamples);
  // Warm "ah/oh" vocal formants + deliberate 300 Hz muddiness for EQ practice
  applyBandpassInPlace(voxSource, voxOut, 300, 2.2, 0.55, sr);  // Proximity mud
  applyBandpassInPlace(voxSource, voxOut, 720, 4.5, 0.85, sr);  // F1
  applyBandpassInPlace(voxSource, voxOut, 1280, 6.0, 0.62, sr); // F2
  applyBandpassInPlace(voxSource, voxOut, 2750, 7.0, 0.48, sr); // F3 (Singer's formant)
  // Add small direct sub-proximity component so HPF at 100 Hz visibly cleans RTA
  for (let i = 0; i < totalSamples; i++) {
    voxOut[i] += voxSource[i] * 0.15;
  }

  // ==================== 10. BACKING VOCALS STEREO (CH 9) ====================
  const bvoxRawL = new Float32Array(totalSamples);
  const bvoxRawR = new Float32Array(totalSamples);
  const bvoxChords: [number, number, number, number][] = [
    [16, 14, 62, 67], // Bar 2 harmony
    [48, 14, 61, 67], // Bar 4 harmony
  ];
  for (const [step, dur16, midiL, midiR] of bvoxChords) {
    const start = Math.floor(step * sixteenthSec * sr);
    const len = Math.floor(dur16 * sixteenthSec * sr);
    const fL = midiToFreq(midiL);
    const fR = midiToFreq(midiR);
    let pL = 0, pR = 0;
    for (let i = 0; i < len && start + i < totalSamples; i++) {
      const t = i / sr;
      const env = Math.min(1, t / 0.12) * (i > len - 3500 ? (len - i) / 3500 : 1);
      pL += (2 * Math.PI * fL * (1 + 0.008 * Math.sin(2 * Math.PI * 4.9 * t))) / sr;
      pR += (2 * Math.PI * fR * (1 + 0.008 * Math.sin(2 * Math.PI * 5.2 * t))) / sr;
      bvoxRawL[start + i] += (((pL / (2 * Math.PI)) % 1) * 2 - 1) * env * 0.35;
      bvoxRawR[start + i] += (((pR / (2 * Math.PI)) % 1) * 2 - 1) * env * 0.35;
    }
  }
  const bvoxL = new Float32Array(totalSamples);
  const bvoxR = new Float32Array(totalSamples);
  applyBandpassInPlace(bvoxRawL, bvoxL, 620, 4.0, 0.7, sr);
  applyBandpassInPlace(bvoxRawL, bvoxL, 1450, 5.5, 0.5, sr);
  applyBandpassInPlace(bvoxRawL, bvoxL, 2850, 6.5, 0.35, sr);
  applyBandpassInPlace(bvoxRawR, bvoxR, 640, 4.0, 0.7, sr);
  applyBandpassInPlace(bvoxRawR, bvoxR, 1520, 5.5, 0.5, sr);
  applyBandpassInPlace(bvoxRawR, bvoxR, 2950, 6.5, 0.35, sr);

  return [
    { channelIndex: 0, name: 'Bombo', trackName: 'Demo_01_Kick.wav', buffer: makeMono(kick) },
    { channelIndex: 1, name: 'Caja', trackName: 'Demo_02_Snare_Bleed.wav', buffer: makeMono(snare) },
    { channelIndex: 2, name: 'Hi-Hat', trackName: 'Demo_03_HiHat.wav', buffer: makeMono(hihat) },
    { channelIndex: 3, name: 'Overheads', trackName: 'Demo_04_Overheads_ST.wav', buffer: makeStereo(ohL, ohR) },
    { channelIndex: 4, name: 'Bajo', trackName: 'Demo_05_Bass_Dyn.wav', buffer: makeMono(bass) },
    { channelIndex: 5, name: 'Guit. Rítm', trackName: 'Demo_06_Gtr_Rhythm.wav', buffer: makeMono(gtrRhythm) },
    { channelIndex: 6, name: 'Guit. Lead', trackName: 'Demo_07_Gtr_Lead.wav', buffer: makeMono(gtrLead) },
    { channelIndex: 7, name: 'Teclado', trackName: 'Demo_08_Keys_ST.wav', buffer: makeStereo(keysL, keysR) },
    { channelIndex: 8, name: 'Voz Lead', trackName: 'Demo_09_LeadVocal.wav', buffer: makeMono(voxOut) },
    { channelIndex: 9, name: 'Coros', trackName: 'Demo_10_BackingVox_ST.wav', buffer: makeStereo(bvoxL, bvoxR) },
  ];
}
