import { EqBand, GraphicEqState, ParametricEqState, GEQ_FREQUENCIES } from '../types/console';

export const MIN_DB = -90;

export function dbToGain(db: number): number {
  if (db <= MIN_DB) return 0;
  return Math.pow(10, db / 20);
}

export function gainToDb(gain: number): number {
  if (gain <= 0.0000316228) return MIN_DB;
  return Math.max(MIN_DB, 20 * Math.log10(gain));
}

/**
 * Realistic digital console fader taper:
 * pos = 0.00 -> -Infinity (-90 dB)
 * pos = 0.75 ->  0.0 dB (Unity)
 * pos = 1.00 -> +10.0 dB
 */
export function faderPosToDb(pos: number): number {
  const p = Math.max(0, Math.min(1, pos));
  if (p <= 0.001) return -Infinity;
  if (p >= 0.75) {
    // Linear from 0 dB at 0.75 to +10 dB at 1.0
    return ((p - 0.75) / 0.25) * 10;
  }
  if (p >= 0.5) {
    // 0.50 -> -10 dB, 0.75 -> 0 dB
    return -10 + ((p - 0.5) / 0.25) * 10;
  }
  if (p >= 0.25) {
    // 0.25 -> -30 dB, 0.50 -> -10 dB
    return -30 + ((p - 0.25) / 0.25) * 20;
  }
  // 0.001 -> -80 dB, 0.25 -> -30 dB
  return -80 + (p / 0.25) * 50;
}

export function faderPosToGain(pos: number): number {
  const db = faderPosToDb(pos);
  if (!Number.isFinite(db)) return 0;
  return dbToGain(db);
}

export function dbToFaderPos(db: number): number {
  if (!Number.isFinite(db) || db <= -80) return 0;
  if (db >= 10) return 1;
  if (db >= 0) return 0.75 + (db / 10) * 0.25;
  if (db >= -10) return 0.5 + ((db + 10) / 10) * 0.25;
  if (db >= -30) return 0.25 + ((db + 30) / 20) * 0.25;
  return Math.max(0, ((db + 80) / 50) * 0.25);
}

export function formatDb(db: number, decimals = 1): string {
  if (!Number.isFinite(db) || db <= -79.5) return '-∞';
  const sign = db > 0.05 ? '+' : '';
  return `${sign}${db.toFixed(decimals)}`;
}

export function formatFreq(hz: number): string {
  if (hz >= 1000) {
    const k = hz / 1000;
    return `${k >= 10 ? k.toFixed(1) : k.toFixed(2)} kHz`;
  }
  return `${Math.round(hz)} Hz`;
}

/**
 * Compute exact Biquad magnitude response in dB at frequency f (Hz)
 * following Robert Bristow-Johnson Audio EQ Cookbook formulas.
 */
function biquadMagnitudeDb(
  type: 'lowshelf' | 'peaking' | 'highshelf' | 'highpass',
  f0: number,
  gainDb: number,
  q: number,
  freq: number,
  sampleRate = 48000
): number {
  const w0 = (2 * Math.PI * Math.min(f0, sampleRate * 0.48)) / sampleRate;
  const cosW0 = Math.cos(w0);
  const sinW0 = Math.sin(w0);
  const A = Math.pow(10, gainDb / 40);
  const alpha = sinW0 / (2 * Math.max(0.1, q));

  let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;

  if (type === 'peaking') {
    b0 = 1 + alpha * A;
    b1 = -2 * cosW0;
    b2 = 1 - alpha * A;
    a0 = 1 + alpha / A;
    a1 = -2 * cosW0;
    a2 = 1 - alpha / A;
  } else if (type === 'lowshelf') {
    const sqrtA = Math.sqrt(A);
    const twoSqrtAAlpha = 2 * sqrtA * sinW0 / 2 * Math.sqrt((A + 1 / A) * (1 / Math.max(0.2, Math.min(1, 0.707)) - 1) + 2);
    // Web Audio API uses S = 1 for shelf filters:
    const alphaShelf = (sinW0 / 2) * Math.SQRT2;
    const t = 2 * sqrtA * alphaShelf;
    void twoSqrtAAlpha;
    b0 = A * ((A + 1) - (A - 1) * cosW0 + t);
    b1 = 2 * A * ((A - 1) - (A + 1) * cosW0);
    b2 = A * ((A + 1) - (A - 1) * cosW0 - t);
    a0 = (A + 1) + (A - 1) * cosW0 + t;
    a1 = -2 * ((A - 1) + (A + 1) * cosW0);
    a2 = (A + 1) + (A - 1) * cosW0 - t;
  } else if (type === 'highshelf') {
    const sqrtA = Math.sqrt(A);
    const alphaShelf = (sinW0 / 2) * Math.SQRT2;
    const t = 2 * sqrtA * alphaShelf;
    b0 = A * ((A + 1) + (A - 1) * cosW0 + t);
    b1 = -2 * A * ((A - 1) + (A + 1) * cosW0);
    b2 = A * ((A + 1) + (A - 1) * cosW0 - t);
    a0 = (A + 1) - (A - 1) * cosW0 + t;
    a1 = 2 * ((A - 1) - (A + 1) * cosW0);
    a2 = (A + 1) - (A - 1) * cosW0 - t;
  } else if (type === 'highpass') {
    const alphaHP = sinW0 / (2 * 0.70710678);
    b0 = (1 + cosW0) / 2;
    b1 = -(1 + cosW0);
    b2 = (1 + cosW0) / 2;
    a0 = 1 + alphaHP;
    a1 = -2 * cosW0;
    a2 = 1 - alphaHP;
  }

  const w = (2 * Math.PI * freq) / sampleRate;
  const cw = Math.cos(w);
  const c2w = Math.cos(2 * w);
  const sw = Math.sin(w);
  const s2w = Math.sin(2 * w);

  const numRe = b0 + b1 * cw + b2 * c2w;
  const numIm = -(b1 * sw + b2 * s2w);
  const denRe = a0 + a1 * cw + a2 * c2w;
  const denIm = -(a1 * sw + a2 * s2w);

  const magSq = (numRe * numRe + numIm * numIm) / Math.max(1e-18, denRe * denRe + denIm * denIm);
  return 10 * Math.log10(Math.max(1e-12, magSq));
}

export function computeBandResponseDb(band: EqBand, freq: number, sampleRate = 48000): number {
  if (!band.enabled || Math.abs(band.gain) < 0.01) return 0;
  return biquadMagnitudeDb(band.type, band.frequency, band.gain, band.q, freq, sampleRate);
}

export function computeTotalEqResponseDb(
  eq: ParametricEqState,
  freq: number,
  hpfEnabled = false,
  hpfFreq = 80,
  geq?: GraphicEqState,
  sampleRate = 48000
): number {
  let db = 0;
  if (hpfEnabled) {
    db += biquadMagnitudeDb('highpass', hpfFreq, 0, 0.7071, freq, sampleRate);
  }
  if (eq.enabled) {
    for (const band of eq.bands) {
      db += computeBandResponseDb(band, freq, sampleRate);
    }
  }
  if (geq && geq.enabled) {
    for (let i = 0; i < GEQ_FREQUENCIES.length; i++) {
      const g = geq.gains[i] ?? 0;
      if (Math.abs(g) > 0.01) {
        db += biquadMagnitudeDb('peaking', GEQ_FREQUENCIES[i], g, 2.2, freq, sampleRate);
      }
    }
  }
  return db;
}

/**
 * Generates a realistic synthetic stereo Reverb Impulse Response
 */
export function generateReverbIR(
  ctx: BaseAudioContext,
  preset: 'hall' | 'plate' | 'room',
  decaySec: number,
  dampingHz: number
): AudioBuffer {
  const sr = ctx.sampleRate;
  const duration = Math.max(0.3, Math.min(7.0, decaySec));
  const length = Math.floor(sr * duration);
  const buffer = ctx.createBuffer(2, length, sr);

  // Simple 1-pole lowpass coefficient for damping high frequencies over decay
  const cutoff = Math.max(800, Math.min(sr * 0.45, dampingHz));
  const lpAlpha = Math.exp((-2 * Math.PI * cutoff) / sr);

  const earlyDensity = preset === 'room' ? 0.018 : preset === 'plate' ? 0.008 : 0.032;
  const decayPower = preset === 'plate' ? 2.2 : preset === 'room' ? 3.2 : 2.6;

  // Deterministic pseudo-random for consistent reverb sound
  let seed = preset === 'hall' ? 1337 : preset === 'plate' ? 4242 : 9001;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lpState = 0;
    let lpState2 = 0;

    // Early reflections
    const numEarly = preset === 'room' ? 14 : preset === 'hall' ? 18 : 10;
    for (let e = 0; e < numEarly; e++) {
      const idx = Math.floor(((e + 1) / numEarly) * earlyDensity * sr * (0.85 + 0.3 * Math.abs(rand())));
      if (idx < length) {
        data[idx] += rand() * 0.45 * Math.pow(0.86, e);
      }
    }

    // Late diffuse tail
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, decayPower);
      // Smooth fade-in over first 5ms for plate/hall
      const attackFade = i < sr * 0.008 ? i / (sr * 0.008) : 1;
      const noise = rand() * env * attackFade;
      // Progressive lowpass damping
      const dynAlpha = Math.min(0.985, lpAlpha + (1 - lpAlpha) * t * 0.65);
      lpState = (1 - dynAlpha) * noise + dynAlpha * lpState;
      lpState2 = (1 - dynAlpha * 0.5) * lpState + dynAlpha * 0.5 * lpState2;
      data[i] = (data[i] + lpState2 * 0.45) * 0.7;
    }
  }

  return buffer;
}
