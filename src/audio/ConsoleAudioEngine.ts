import {
  AuxBusState,
  BusMeterData,
  ChannelMeterData,
  CompressorState,
  ConsoleMetersSnapshot,
  ConsoleState,
  FxBusState,
  GateState,
  GraphicEqState,
  InputChannelState,
  MasterState,
  ParametricEqState,
  SelectedTarget,
  SubgroupState,
  GEQ_FREQUENCIES,
} from '../types/console';
import { dbToGain, faderPosToDb, faderPosToGain, gainToDb, generateReverbIR, MIN_DB } from './dspMath';
import { DYNAMICS_WORKLET_SOURCE } from './workletSource';

interface ChannelNodes {
  inputSum: GainNode;
  preamp: GainNode;
  dynamics: AudioWorkletNode;
  eqFilters: BiquadFilterNode[];
  postEqTap: GainNode;
  pflTap: GainNode;
  preAuxSends: GainNode[];
  preFxSends: GainNode[];
  fader: GainNode;
  panner: StereoPannerNode;
  postFaderTap: GainNode;
  aflTap: GainNode;
  postAuxSends: GainNode[];
  postFxSends: GainNode[];
  lrRoute: GainNode;
  subRoutes: GainNode[];
}

interface SubgroupNodes {
  sum: GainNode;
  dynamics: AudioWorkletNode;
  eqFilters: BiquadFilterNode[];
  postEqTap: GainNode;
  fader: GainNode;
  panner: StereoPannerNode;
  lrRoute: GainNode;
  soloTap: GainNode;
  splitter: ChannelSplitterNode;
  analyserL: AnalyserNode;
  analyserR: AnalyserNode;
}

interface AuxNodes {
  sum: GainNode;
  eqFilters: BiquadFilterNode[];
  geqFilters: BiquadFilterNode[];
  dynamics: AudioWorkletNode;
  postProcTap: GainNode;
  fader: GainNode;
  soloTap: GainNode;
  splitter: ChannelSplitterNode;
  analyserL: AnalyserNode;
  analyserR: AnalyserNode;
}

interface ReverbFxNodes {
  sum: GainNode;
  preDelay: DelayNode;
  convolver: ConvolverNode;
  eqFilters: BiquadFilterNode[];
  postProcTap: GainNode;
  fader: GainNode;
  lrRoute: GainNode;
  soloTap: GainNode;
  splitter: ChannelSplitterNode;
  analyserL: AnalyserNode;
  analyserR: AnalyserNode;
  lastKey: string;
}

interface DelayFxNodes {
  sum: GainNode;
  lowCut: BiquadFilterNode;
  highCut: BiquadFilterNode;
  delayL: DelayNode;
  delayR: DelayNode;
  inGainL: GainNode;
  inGainR: GainNode;
  fbSelfL: GainNode;
  fbSelfR: GainNode;
  fbCrossLR: GainNode;
  fbCrossRL: GainNode;
  merger: ChannelMergerNode;
  eqFilters: BiquadFilterNode[];
  postProcTap: GainNode;
  fader: GainNode;
  lrRoute: GainNode;
  soloTap: GainNode;
  splitter: ChannelSplitterNode;
  analyserL: AnalyserNode;
  analyserR: AnalyserNode;
}

interface MasterNodes {
  sum: GainNode;
  eqFilters: BiquadFilterNode[];
  geqFilters: BiquadFilterNode[];
  dynamics: AudioWorkletNode;
  fader: GainNode;
  mainToControlRoom: GainNode;
  splitter: ChannelSplitterNode;
  analyserL: AnalyserNode;
  analyserR: AnalyserNode;
}

export class ConsoleAudioEngine {
  private ctx: AudioContext | null = null;
  private initPromise: Promise<void> | null = null;
  private isReady = false;

  private channelNodes: ChannelNodes[] = [];
  private subgroupNodes: SubgroupNodes[] = [];
  private auxNodes: AuxNodes[] = [];
  private reverbFx: ReverbFxNodes | null = null;
  private delayFx: DelayFxNodes | null = null;
  private masterNodes: MasterNodes | null = null;

  private soloBusSum: GainNode | null = null;
  private soloToControlRoom: GainNode | null = null;
  private soloSplitter: ChannelSplitterNode | null = null;
  private soloAnalyserL: AnalyserNode | null = null;
  private soloAnalyserR: AnalyserNode | null = null;
  private monitorGain: GainNode | null = null;

  // Shared RTA analyser attached to the currently selected channel/bus
  private rtaAnalyser: AnalyserNode | null = null;
  private rtaSourceNode: AudioNode | null = null;
  private rtaTarget: SelectedTarget = { kind: 'channel', index: 0 };

  // Built-in Console Oscillator / Pink Noise Test Generator (standard on digital consoles)
  private oscMode: 'off' | 'sine1k' | 'pink' = 'off';
  private oscNode: AudioNode | null = null;
  private oscGain: GainNode | null = null;

  // Stage Monitor Acoustic Feedback Simulator (injects resonant feedback into a target Aux bus)
  private feedbackVoices: {
    freq: number;
    osc: OscillatorNode;
    modOsc: OscillatorNode;
    modGain: GainNode;
    gain: GainNode;
    auxIndex: number;
  }[] = [];
  private feedbackConfig: {
    active: boolean;
    auxIndex: number;
    frequencies: number[];
    cutThresholdDb: number;
  } = { active: false, auxIndex: 0, frequencies: [], cutThresholdDb: -4.5 };

  // Multitrack buffers & transport
  private buffers: (AudioBuffer | null)[] = new Array(16).fill(null);
  private activeSources: (AudioBufferSourceNode | null)[] = new Array(16).fill(null);
  private isPlaying = false;
  private loopEnabled = true;
  private startCtxTime = 0;
  private offsetSeconds = 0;
  private totalDuration = 0;
  private loopCheckTimer: number | null = null;

  // Cached latest state for applying once initialized
  private latestState: ConsoleState | null = null;

  // Reusable scratch buffer for peak reads
  private tempTimeData = new Float32Array(256);

  // Live meters snapshot (mutated in-place for zero GC pressure)
  public readonly meters: ConsoleMetersSnapshot = {
    channels: Array.from({ length: 16 }, () => ({
      prePeakDb: MIN_DB,
      postGateDb: MIN_DB,
      postCompDb: MIN_DB,
      postFaderDb: MIN_DB,
      gateGrDb: 0,
      compGrDb: 0,
      gateState: 'open',
    })),
    subgroups: Array.from({ length: 4 }, () => ({ leftDb: MIN_DB, rightDb: MIN_DB, compGrDb: 0 })),
    auxes: Array.from({ length: 4 }, () => ({ leftDb: MIN_DB, rightDb: MIN_DB, compGrDb: 0 })),
    fx: Array.from({ length: 2 }, () => ({ leftDb: MIN_DB, rightDb: MIN_DB, compGrDb: 0 })),
    master: { leftDb: MIN_DB, rightDb: MIN_DB, compGrDb: 0 },
    soloBus: { leftDb: MIN_DB, rightDb: MIN_DB, compGrDb: 0 },
    rtaBins: new Float32Array(1024).fill(-100),
  };

  public getContext(): AudioContext | null {
    return this.ctx;
  }

  public getAudioState(): AudioContextState | 'uninitialized' {
    return this.ctx ? this.ctx.state : 'uninitialized';
  }

  public getOscMode(): 'off' | 'sine1k' | 'pink' {
    return this.oscMode;
  }

  public stopFeedbackSimulation(): void {
    for (const v of this.feedbackVoices) {
      try {
        v.osc.stop();
        v.modOsc.stop();
        v.osc.disconnect();
        v.modOsc.disconnect();
        v.modGain.disconnect();
        v.gain.disconnect();
      } catch {
        // ignore
      }
    }
    this.feedbackVoices = [];
    this.feedbackConfig = { active: false, auxIndex: 0, frequencies: [], cutThresholdDb: -4.5 };
  }

  /**
   * Starts realistic acoustic monitor feedback on a target AUX bus.
   * Each feedback frequency is injected into the AUX bus BEFORE its PEQ & 15-band GEQ,
   * and its loop-gain amplitude dynamically collapses as the student cuts that frequency!
   */
  public async startFeedbackSimulation(
    auxIndex: number,
    frequencies: number[],
    state: ConsoleState,
    cutThresholdDb = -4.5
  ): Promise<void> {
    await this.ensureInitialized(state);
    this.stopFeedbackSimulation();
    if (!this.ctx || !this.auxNodes[auxIndex]) return;

    this.feedbackConfig = {
      active: true,
      auxIndex,
      frequencies: [...frequencies],
      cutThresholdDb,
    };

    const auxSum = this.auxNodes[auxIndex].sum;
    const now = this.ctx.currentTime;

    for (const freq of frequencies) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;

      // Subtle organic room/mic shimmer (2.5 Hz micro-vibrato) so it sounds like real acoustic howl
      const modOsc = this.ctx.createOscillator();
      modOsc.type = 'sine';
      modOsc.frequency.value = 2.4 + Math.random() * 1.2;
      const modGain = this.ctx.createGain();
      modGain.gain.value = Math.max(0.8, freq * 0.0015);
      modOsc.connect(modGain);
      modGain.connect(osc.frequency);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      osc.connect(gain);
      gain.connect(auxSum);

      osc.start(now);
      modOsc.start(now);

      this.feedbackVoices.push({ freq, osc, modOsc, modGain, gain, auxIndex });
    }

    this.updateFeedbackLoopGains(state);
  }

  /**
   * Computes real-time loop gain for each simulated feedback frequency based on
   * the target AUX bus's PEQ + 15-band GEQ response at that frequency.
   * Once the student cuts >= cutThresholdDb (e.g. -4.5 dB), the acoustic loop breaks and silences!
   */
  public updateFeedbackLoopGains(state: ConsoleState): void {
    if (!this.feedbackConfig.active || !this.ctx || this.feedbackVoices.length === 0) return;
    const aux = state.auxes[this.feedbackConfig.auxIndex];
    if (!aux) return;

    const now = this.ctx.currentTime;
    const sr = this.ctx.sampleRate;
    const thresh = this.feedbackConfig.cutThresholdDb; // e.g. -4.5 dB

    for (const voice of this.feedbackVoices) {
      const eqRespDb = this.computeAuxEqResponseAtFreq(aux, voice.freq, sr);
      // If EQ boosts or hasn't cut enough, feedback rings up to safe ear-friendly ceiling (0.14 linear ~ -17 dBFS)
      // Once eqRespDb <= thresh (e.g. -4.5 dB), feedback loop breaks smoothly to 0!
      let targetLin = 0;
      if (!aux.mute && eqRespDb > thresh) {
        // Excess loop gain above threshold (0 dB -> 0.02, +4.5 dB -> 0.13, clamped at 0.16 max for ear safety)
        const excessDb = eqRespDb - thresh;
        const norm = Math.min(1, excessDb / Math.abs(thresh));
        targetLin = 0.015 + Math.pow(norm, 1.35) * 0.125;
      }
      voice.gain.gain.setTargetAtTime(targetLin, now, 0.09);
    }
  }

  private computeAuxEqResponseAtFreq(aux: AuxBusState, freq: number, sampleRate: number): number {
    // Inline exact sum of PEQ + GEQ using dspMath helper imported at top
    let db = 0;
    if (aux.eq.enabled) {
      for (const band of aux.eq.bands) {
        if (!band.enabled || Math.abs(band.gain) < 0.05) continue;
        db += this.quickPeakingOrShelfDb(band.type, band.frequency, band.gain, band.q, freq, sampleRate);
      }
    }
    if (aux.geq.enabled) {
      for (let i = 0; i < GEQ_FREQUENCIES.length; i++) {
        const g = aux.geq.gains[i] ?? 0;
        if (Math.abs(g) > 0.05) {
          db += this.quickPeakingOrShelfDb('peaking', GEQ_FREQUENCIES[i], g, 2.2, freq, sampleRate);
        }
      }
    }
    return db;
  }

  private quickPeakingOrShelfDb(
    type: 'lowshelf' | 'peaking' | 'highshelf',
    f0: number,
    gainDb: number,
    q: number,
    freq: number,
    sampleRate: number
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
      const t = 2 * Math.sqrt(A) * (sinW0 / 2) * Math.SQRT2;
      b0 = A * ((A + 1) - (A - 1) * cosW0 + t);
      b1 = 2 * A * ((A - 1) - (A + 1) * cosW0);
      b2 = A * ((A + 1) - (A - 1) * cosW0 - t);
      a0 = (A + 1) + (A - 1) * cosW0 + t;
      a1 = -2 * ((A - 1) + (A + 1) * cosW0);
      a2 = (A + 1) + (A - 1) * cosW0 - t;
    } else {
      const t = 2 * Math.sqrt(A) * (sinW0 / 2) * Math.SQRT2;
      b0 = A * ((A + 1) + (A - 1) * cosW0 + t);
      b1 = -2 * A * ((A - 1) + (A + 1) * cosW0);
      b2 = A * ((A + 1) + (A - 1) * cosW0 - t);
      a0 = (A + 1) - (A - 1) * cosW0 + t;
      a1 = 2 * ((A - 1) - (A + 1) * cosW0);
      a2 = (A + 1) - (A - 1) * cosW0 - t;
    }

    const w = (2 * Math.PI * freq) / sampleRate;
    const cw = Math.cos(w), c2w = Math.cos(2 * w), sw = Math.sin(w), s2w = Math.sin(2 * w);
    const numRe = b0 + b1 * cw + b2 * c2w;
    const numIm = -(b1 * sw + b2 * s2w);
    const denRe = a0 + a1 * cw + a2 * c2w;
    const denIm = -(a1 * sw + a2 * s2w);
    const magSq = (numRe * numRe + numIm * numIm) / Math.max(1e-18, denRe * denRe + denIm * denIm);
    return 10 * Math.log10(Math.max(1e-12, magSq));
  }

  public async setOscMode(mode: 'off' | 'sine1k' | 'pink', state?: ConsoleState): Promise<void> {
    if (mode !== 'off') {
      await this.ensureInitialized(state);
    }
    if (this.oscNode) {
      try {
        if ('stop' in this.oscNode && typeof (this.oscNode as OscillatorNode).stop === 'function') {
          (this.oscNode as OscillatorNode).stop();
        }
        this.oscNode.disconnect();
      } catch {
        // ignore
      }
      this.oscNode = null;
    }
    if (this.oscGain) {
      try {
        this.oscGain.disconnect();
      } catch {
        // ignore
      }
      this.oscGain = null;
    }
    this.oscMode = mode;
    if (mode === 'off' || !this.ctx || !this.masterNodes) return;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.16; // comfortable -16 dBFS test level
    gain.connect(this.masterNodes.sum);
    this.oscGain = gain;

    if (mode === 'sine1k') {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 1000;
      osc.connect(gain);
      osc.start();
      this.oscNode = osc;
    } else {
      // Pink noise buffer (2 seconds seamless)
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = buf.getChannelData(ch);
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < len; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
          b6 = white * 0.115926;
        }
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(gain);
      src.start();
      this.oscNode = src;
    }
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  public getLoopEnabled(): boolean {
    return this.loopEnabled;
  }

  public getTotalDuration(): number {
    return this.totalDuration;
  }

  public getCurrentTime(): number {
    if (!this.isPlaying || !this.ctx) {
      return this.offsetSeconds;
    }
    const elapsed = this.ctx.currentTime - this.startCtxTime;
    if (this.totalDuration <= 0) return 0;
    if (this.loopEnabled) {
      return (this.offsetSeconds + elapsed) % this.totalDuration;
    }
    return Math.min(this.totalDuration, this.offsetSeconds + elapsed);
  }

  public async ensureInitialized(initialState?: ConsoleState): Promise<void> {
    if (initialState) {
      this.latestState = initialState;
    }
    if (this.isReady && this.ctx) {
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      return;
    }
    if (this.initPromise) {
      await this.initPromise;
      if (this.ctx && this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      return;
    }

    this.initPromise = this.buildAudioGraph();
    await this.initPromise;
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  private async buildAudioGraph(): Promise<void> {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx({ latencyHint: 'interactive' });
    this.ctx = ctx;

    // Register AudioWorklet from Blob URL
    const blob = new Blob([DYNAMICS_WORKLET_SOURCE], { type: 'application/javascript' });
    const workletUrl = URL.createObjectURL(blob);
    try {
      await ctx.audioWorklet.addModule(workletUrl);
    } finally {
      URL.revokeObjectURL(workletUrl);
    }

    // Shared Control Room & Solo Bus
    this.monitorGain = ctx.createGain();
    this.monitorGain.gain.value = 0.85;
    this.monitorGain.connect(ctx.destination);

    this.soloBusSum = ctx.createGain();
    this.soloBusSum.gain.value = 1;
    this.soloToControlRoom = ctx.createGain();
    this.soloToControlRoom.gain.value = 0;
    this.soloBusSum.connect(this.soloToControlRoom);
    this.soloToControlRoom.connect(this.monitorGain);

    this.soloSplitter = ctx.createChannelSplitter(2);
    this.soloAnalyserL = this.createMeterAnalyser(ctx);
    this.soloAnalyserR = this.createMeterAnalyser(ctx);
    this.soloBusSum.connect(this.soloSplitter);
    this.soloSplitter.connect(this.soloAnalyserL, 0);
    this.soloSplitter.connect(this.soloAnalyserR, 1);

    // Shared RTA Analyser
    this.rtaAnalyser = ctx.createAnalyser();
    this.rtaAnalyser.fftSize = 2048;
    this.rtaAnalyser.smoothingTimeConstant = 0.78;
    this.rtaAnalyser.minDecibels = -95;
    this.rtaAnalyser.maxDecibels = 0;

    // 1. Build Master LR Bus
    this.masterNodes = this.buildMasterBus(ctx);

    // 2. Build 4 Subgroups -> Master
    this.subgroupNodes = Array.from({ length: 4 }, (_, i) => this.buildSubgroupBus(ctx, i));

    // 3. Build 4 Aux / Monitor Buses
    this.auxNodes = Array.from({ length: 4 }, (_, i) => this.buildAuxBus(ctx, i));

    // 4. Build 2 FX Buses (Reverb & Delay) -> Master
    this.reverbFx = this.buildReverbFx(ctx);
    this.delayFx = this.buildDelayFx(ctx);

    // 5. Build 16 Input Channels
    this.channelNodes = Array.from({ length: 16 }, (_, i) => this.buildInputChannel(ctx, i));

    this.isReady = true;

    if (this.latestState) {
      this.syncState(this.latestState);
    }
    this.attachRtaTarget(this.rtaTarget);
  }

  private createMeterAnalyser(ctx: AudioContext): AnalyserNode {
    const a = ctx.createAnalyser();
    a.fftSize = 256;
    a.smoothingTimeConstant = 0.4;
    return a;
  }

  private createParametricEqChain(ctx: AudioContext): BiquadFilterNode[] {
    const types: BiquadFilterType[] = ['lowshelf', 'peaking', 'peaking', 'highshelf'];
    const freqs = [100, 400, 2500, 8000];
    const filters = types.map((type, idx) => {
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freqs[idx];
      f.Q.value = idx === 0 || idx === 3 ? 0.7 : 1.4;
      f.gain.value = 0;
      return f;
    });
    for (let i = 0; i < filters.length - 1; i++) {
      filters[i].connect(filters[i + 1]);
    }
    return filters;
  }

  private createGraphicEqChain(ctx: AudioContext): BiquadFilterNode[] {
    const filters = GEQ_FREQUENCIES.map((freq) => {
      const f = ctx.createBiquadFilter();
      f.type = 'peaking';
      f.frequency.value = freq;
      f.Q.value = 2.2;
      f.gain.value = 0;
      return f;
    });
    for (let i = 0; i < filters.length - 1; i++) {
      filters[i].connect(filters[i + 1]);
    }
    return filters;
  }

  private createDynamicsNode(ctx: AudioContext): AudioWorkletNode {
    return new AudioWorkletNode(ctx, 'channel-dynamics-processor', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
    });
  }

  private buildMasterBus(ctx: AudioContext): MasterNodes {
    const sum = ctx.createGain();
    const eqFilters = this.createParametricEqChain(ctx);
    const geqFilters = this.createGraphicEqChain(ctx);
    const dynamics = this.createDynamicsNode(ctx);
    const fader = ctx.createGain();
    const mainToControlRoom = ctx.createGain();

    sum.connect(eqFilters[0]);
    eqFilters[eqFilters.length - 1].connect(geqFilters[0]);
    geqFilters[geqFilters.length - 1].connect(dynamics);
    dynamics.connect(fader);
    fader.connect(mainToControlRoom);
    mainToControlRoom.connect(this.monitorGain!);

    const splitter = ctx.createChannelSplitter(2);
    const analyserL = this.createMeterAnalyser(ctx);
    const analyserR = this.createMeterAnalyser(ctx);
    fader.connect(splitter);
    splitter.connect(analyserL, 0);
    splitter.connect(analyserR, 1);

    dynamics.port.onmessage = (ev) => {
      this.meters.master.compGrDb = ev.data.compGrDb ?? 0;
    };

    return { sum, eqFilters, geqFilters, dynamics, fader, mainToControlRoom, splitter, analyserL, analyserR };
  }

  private buildSubgroupBus(ctx: AudioContext, index: number): SubgroupNodes {
    const sum = ctx.createGain();
    const dynamics = this.createDynamicsNode(ctx);
    const eqFilters = this.createParametricEqChain(ctx);
    const postEqTap = ctx.createGain();
    const fader = ctx.createGain();
    const panner = ctx.createStereoPanner();
    const lrRoute = ctx.createGain();
    const soloTap = ctx.createGain();
    soloTap.gain.value = 0;

    sum.connect(dynamics);
    dynamics.connect(eqFilters[0]);
    eqFilters[eqFilters.length - 1].connect(postEqTap);
    postEqTap.connect(fader);
    fader.connect(panner);
    panner.connect(lrRoute);
    lrRoute.connect(this.masterNodes!.sum);
    panner.connect(soloTap);
    soloTap.connect(this.soloBusSum!);

    const splitter = ctx.createChannelSplitter(2);
    const analyserL = this.createMeterAnalyser(ctx);
    const analyserR = this.createMeterAnalyser(ctx);
    panner.connect(splitter);
    splitter.connect(analyserL, 0);
    splitter.connect(analyserR, 1);

    dynamics.port.onmessage = (ev) => {
      this.meters.subgroups[index].compGrDb = ev.data.compGrDb ?? 0;
    };

    return { sum, dynamics, eqFilters, postEqTap, fader, panner, lrRoute, soloTap, splitter, analyserL, analyserR };
  }

  private buildAuxBus(ctx: AudioContext, index: number): AuxNodes {
    const sum = ctx.createGain();
    const eqFilters = this.createParametricEqChain(ctx);
    const geqFilters = this.createGraphicEqChain(ctx);
    const dynamics = this.createDynamicsNode(ctx);
    const postProcTap = ctx.createGain();
    const fader = ctx.createGain();
    const soloTap = ctx.createGain();
    soloTap.gain.value = 0;

    sum.connect(eqFilters[0]);
    eqFilters[eqFilters.length - 1].connect(geqFilters[0]);
    geqFilters[geqFilters.length - 1].connect(dynamics);
    dynamics.connect(postProcTap);
    postProcTap.connect(fader);
    fader.connect(soloTap);
    soloTap.connect(this.soloBusSum!);

    const splitter = ctx.createChannelSplitter(2);
    const analyserL = this.createMeterAnalyser(ctx);
    const analyserR = this.createMeterAnalyser(ctx);
    fader.connect(splitter);
    splitter.connect(analyserL, 0);
    splitter.connect(analyserR, 1);

    dynamics.port.onmessage = (ev) => {
      this.meters.auxes[index].compGrDb = ev.data.compGrDb ?? 0;
    };

    return { sum, eqFilters, geqFilters, dynamics, postProcTap, fader, soloTap, splitter, analyserL, analyserR };
  }

  private buildReverbFx(ctx: AudioContext): ReverbFxNodes {
    const sum = ctx.createGain();
    const preDelay = ctx.createDelay(0.5);
    preDelay.delayTime.value = 0.025;
    const convolver = ctx.createConvolver();
    convolver.buffer = generateReverbIR(ctx, 'hall', 2.2, 5500);
    const eqFilters = this.createParametricEqChain(ctx);
    const postProcTap = ctx.createGain();
    const fader = ctx.createGain();
    const lrRoute = ctx.createGain();
    const soloTap = ctx.createGain();
    soloTap.gain.value = 0;

    sum.connect(preDelay);
    preDelay.connect(convolver);
    convolver.connect(eqFilters[0]);
    eqFilters[eqFilters.length - 1].connect(postProcTap);
    postProcTap.connect(fader);
    fader.connect(lrRoute);
    lrRoute.connect(this.masterNodes!.sum);
    fader.connect(soloTap);
    soloTap.connect(this.soloBusSum!);

    const splitter = ctx.createChannelSplitter(2);
    const analyserL = this.createMeterAnalyser(ctx);
    const analyserR = this.createMeterAnalyser(ctx);
    fader.connect(splitter);
    splitter.connect(analyserL, 0);
    splitter.connect(analyserR, 1);

    return {
      sum,
      preDelay,
      convolver,
      eqFilters,
      postProcTap,
      fader,
      lrRoute,
      soloTap,
      splitter,
      analyserL,
      analyserR,
      lastKey: 'hall-2.2-5500',
    };
  }

  private buildDelayFx(ctx: AudioContext): DelayFxNodes {
    const sum = ctx.createGain();
    const lowCut = ctx.createBiquadFilter();
    lowCut.type = 'highpass';
    lowCut.frequency.value = 250;
    const highCut = ctx.createBiquadFilter();
    highCut.type = 'lowpass';
    highCut.frequency.value = 4200;

    const delayL = ctx.createDelay(2.0);
    const delayR = ctx.createDelay(2.0);
    delayL.delayTime.value = 0.268;
    delayR.delayTime.value = 0.268;

    const inGainL = ctx.createGain();
    const inGainR = ctx.createGain();
    inGainL.gain.value = 1;
    inGainR.gain.value = 0.2;

    const fbSelfL = ctx.createGain();
    const fbSelfR = ctx.createGain();
    const fbCrossLR = ctx.createGain();
    const fbCrossRL = ctx.createGain();
    fbSelfL.gain.value = 0;
    fbSelfR.gain.value = 0;
    fbCrossLR.gain.value = 0.36;
    fbCrossRL.gain.value = 0.36;

    const merger = ctx.createChannelMerger(2);
    const eqFilters = this.createParametricEqChain(ctx);
    const postProcTap = ctx.createGain();
    const fader = ctx.createGain();
    const lrRoute = ctx.createGain();
    const soloTap = ctx.createGain();
    soloTap.gain.value = 0;

    sum.connect(lowCut);
    lowCut.connect(highCut);
    highCut.connect(inGainL);
    highCut.connect(inGainR);
    inGainL.connect(delayL);
    inGainR.connect(delayR);

    // Feedback loops (stereo or ping-pong controlled via gains)
    delayL.connect(fbSelfL);
    fbSelfL.connect(delayL);
    delayR.connect(fbSelfR);
    fbSelfR.connect(delayR);

    delayL.connect(fbCrossLR);
    fbCrossLR.connect(delayR);
    delayR.connect(fbCrossRL);
    fbCrossRL.connect(delayL);

    delayL.connect(merger, 0, 0);
    delayR.connect(merger, 0, 1);

    merger.connect(eqFilters[0]);
    eqFilters[eqFilters.length - 1].connect(postProcTap);
    postProcTap.connect(fader);
    fader.connect(lrRoute);
    lrRoute.connect(this.masterNodes!.sum);
    fader.connect(soloTap);
    soloTap.connect(this.soloBusSum!);

    const splitter = ctx.createChannelSplitter(2);
    const analyserL = this.createMeterAnalyser(ctx);
    const analyserR = this.createMeterAnalyser(ctx);
    fader.connect(splitter);
    splitter.connect(analyserL, 0);
    splitter.connect(analyserR, 1);

    return {
      sum,
      lowCut,
      highCut,
      delayL,
      delayR,
      inGainL,
      inGainR,
      fbSelfL,
      fbSelfR,
      fbCrossLR,
      fbCrossRL,
      merger,
      eqFilters,
      postProcTap,
      fader,
      lrRoute,
      soloTap,
      splitter,
      analyserL,
      analyserR,
    };
  }

  private buildInputChannel(ctx: AudioContext, index: number): ChannelNodes {
    const inputSum = ctx.createGain();
    const preamp = ctx.createGain();
    const dynamics = this.createDynamicsNode(ctx);
    const eqFilters = this.createParametricEqChain(ctx);
    const postEqTap = ctx.createGain();
    const pflTap = ctx.createGain();
    pflTap.gain.value = 0;

    const preAuxSends = this.auxNodes.map((aux) => {
      const g = ctx.createGain();
      g.gain.value = 0;
      postEqTap.connect(g);
      g.connect(aux.sum);
      return g;
    });

    const preFxSends = [this.reverbFx!.sum, this.delayFx!.sum].map((fxSum) => {
      const g = ctx.createGain();
      g.gain.value = 0;
      postEqTap.connect(g);
      g.connect(fxSum);
      return g;
    });

    const fader = ctx.createGain();
    const panner = ctx.createStereoPanner();
    const postFaderTap = ctx.createGain();
    const aflTap = ctx.createGain();
    aflTap.gain.value = 0;

    const postAuxSends = this.auxNodes.map((aux) => {
      const g = ctx.createGain();
      g.gain.value = 0;
      postFaderTap.connect(g);
      g.connect(aux.sum);
      return g;
    });

    const postFxSends = [this.reverbFx!.sum, this.delayFx!.sum].map((fxSum) => {
      const g = ctx.createGain();
      g.gain.value = 0;
      postFaderTap.connect(g);
      g.connect(fxSum);
      return g;
    });

    const lrRoute = ctx.createGain();
    lrRoute.gain.value = 1;
    postFaderTap.connect(lrRoute);
    lrRoute.connect(this.masterNodes!.sum);

    const subRoutes = this.subgroupNodes.map((sub) => {
      const g = ctx.createGain();
      g.gain.value = 0;
      postFaderTap.connect(g);
      g.connect(sub.sum);
      return g;
    });

    inputSum.connect(preamp);
    preamp.connect(dynamics);
    dynamics.connect(eqFilters[0]);
    eqFilters[eqFilters.length - 1].connect(postEqTap);
    postEqTap.connect(pflTap);
    pflTap.connect(this.soloBusSum!);

    postEqTap.connect(fader);
    fader.connect(panner);
    panner.connect(postFaderTap);
    postFaderTap.connect(aflTap);
    aflTap.connect(this.soloBusSum!);

    dynamics.port.onmessage = (ev) => {
      const d = ev.data;
      const m = this.meters.channels[index];
      m.prePeakDb = gainToDb(d.peakPre ?? 0);
      m.postGateDb = gainToDb(d.peakPostGate ?? 0);
      m.postCompDb = gainToDb(d.peakPostComp ?? 0);
      m.gateGrDb = d.gateGrDb ?? 0;
      m.compGrDb = d.compGrDb ?? 0;
      m.gateState = d.gateState === 2 ? 'closed' : d.gateState === 1 ? 'hold' : 'open';

      const chState = this.latestState?.channels[index];
      if (!chState || chState.mute) {
        m.postFaderDb = MIN_DB;
      } else {
        const fDb = faderPosToDb(chState.fader);
        m.postFaderDb = Number.isFinite(fDb) ? Math.max(MIN_DB, m.postCompDb + fDb) : MIN_DB;
      }
    };

    return {
      inputSum,
      preamp,
      dynamics,
      eqFilters,
      postEqTap,
      pflTap,
      preAuxSends,
      preFxSends,
      fader,
      panner,
      postFaderTap,
      aflTap,
      postAuxSends,
      postFxSends,
      lrRoute,
      subRoutes,
    };
  }

  public attachRtaTarget(target: SelectedTarget): void {
    this.rtaTarget = target;
    if (!this.isReady || !this.rtaAnalyser) return;

    if (this.rtaSourceNode) {
      try {
        this.rtaSourceNode.disconnect(this.rtaAnalyser);
      } catch {
        // ignore if already disconnected
      }
      this.rtaSourceNode = null;
    }

    let source: AudioNode | null = null;
    if (target.kind === 'channel') {
      source = this.channelNodes[target.index]?.postEqTap ?? null;
    } else if (target.kind === 'subgroup') {
      source = this.subgroupNodes[target.index]?.postEqTap ?? null;
    } else if (target.kind === 'aux') {
      source = this.auxNodes[target.index]?.postProcTap ?? null;
    } else if (target.kind === 'fx') {
      source = target.index === 0 ? this.reverbFx?.postProcTap ?? null : this.delayFx?.postProcTap ?? null;
    } else if (target.kind === 'master') {
      source = this.masterNodes?.fader ?? null;
    }

    if (source) {
      source.connect(this.rtaAnalyser);
      this.rtaSourceNode = source;
    }
  }

  private setParam(param: AudioParam | undefined, value: number): void {
    if (!param || !this.ctx) return;
    param.setTargetAtTime(value, this.ctx.currentTime, 0.012);
  }

  private applyParametricEq(filters: BiquadFilterNode[], eq: ParametricEqState): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    eq.bands.forEach((band, i) => {
      const f = filters[i];
      if (!f) return;
      if (f.type !== band.type) {
        f.type = band.type;
      }
      f.frequency.setTargetAtTime(band.frequency, now, 0.015);
      f.Q.setTargetAtTime(band.q, now, 0.015);
      const effectiveGain = eq.enabled && band.enabled ? band.gain : 0;
      f.gain.setTargetAtTime(effectiveGain, now, 0.015);
    });
  }

  private applyGraphicEq(filters: BiquadFilterNode[], geq: GraphicEqState): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    filters.forEach((f, i) => {
      const g = geq.enabled ? (geq.gains[i] ?? 0) : 0;
      f.gain.setTargetAtTime(g, now, 0.015);
    });
  }

  private applyDynamics(
    node: AudioWorkletNode,
    hpfEnabled: boolean,
    hpfFreq: number,
    gate: GateState | null,
    comp: CompressorState
  ): void {
    const p = node.parameters;
    this.setParam(p.get('hpfEnabled'), hpfEnabled ? 1 : 0);
    this.setParam(p.get('hpfFreq'), hpfFreq);

    if (gate) {
      this.setParam(p.get('gateEnabled'), gate.enabled ? 1 : 0);
      this.setParam(p.get('gateThreshold'), gate.threshold);
      this.setParam(p.get('gateRange'), gate.range);
      this.setParam(p.get('gateAttackMs'), gate.attack);
      this.setParam(p.get('gateHoldMs'), gate.hold);
      this.setParam(p.get('gateReleaseMs'), gate.release);
    } else {
      this.setParam(p.get('gateEnabled'), 0);
    }

    this.setParam(p.get('compEnabled'), comp.enabled ? 1 : 0);
    this.setParam(p.get('compThreshold'), comp.threshold);
    this.setParam(p.get('compRatio'), comp.ratio);
    this.setParam(p.get('compAttackMs'), comp.attack);
    this.setParam(p.get('compReleaseMs'), comp.release);
    this.setParam(p.get('compKnee'), comp.knee);
    this.setParam(p.get('compMakeupDb'), comp.makeup);
  }

  public syncState(state: ConsoleState): void {
    this.latestState = state;
    if (!this.isReady || !this.ctx) return;

    const anySolo =
      state.channels.some((c) => c.solo) ||
      state.subgroups.some((s) => s.solo) ||
      state.auxes.some((a) => a.solo) ||
      state.fxBuses.some((f) => f.solo);

    // Channels
    state.channels.forEach((ch, idx) => this.syncChannel(ch, idx, state.master.soloMode));

    // Subgroups
    state.subgroups.forEach((sub, idx) => this.syncSubgroup(sub, idx));

    // Auxes
    state.auxes.forEach((aux, idx) => this.syncAux(aux, idx));

    // FX
    this.syncFx(state.fxBuses[0], 0);
    this.syncFx(state.fxBuses[1], 1);

    // Master & Control Room Solo switching
    this.syncMaster(state.master, anySolo);

    // Update simulated stage monitor feedback loop gains dynamically from AUX EQ/GEQ
    this.updateFeedbackLoopGains(state);
  }

  private syncChannel(ch: InputChannelState, idx: number, soloMode: 'PFL' | 'AFL'): void {
    const n = this.channelNodes[idx];
    if (!n) return;

    const trimLinear = dbToGain(ch.gain) * (ch.phaseInvert ? -1 : 1);
    this.setParam(n.preamp.gain, trimLinear);

    this.applyDynamics(n.dynamics, ch.hpfEnabled, ch.hpfFreq, ch.gate, ch.compressor);
    this.applyParametricEq(n.eqFilters, ch.eq);

    const faderLin = ch.mute ? 0 : faderPosToGain(ch.fader);
    this.setParam(n.fader.gain, faderLin);
    this.setParam(n.panner.pan, ch.pan);

    // PFL / AFL Solo
    this.setParam(n.pflTap.gain, ch.solo && soloMode === 'PFL' ? 1 : 0);
    this.setParam(n.aflTap.gain, ch.solo && soloMode === 'AFL' ? 1 : 0);

    // Aux Sends (in live consoles, channel MUTE cuts both pre and post sends)
    ch.auxSends.forEach((send, aIdx) => {
      const sendLin = !ch.mute && send.enabled ? faderPosToGain(send.level) : 0;
      this.setParam(n.preAuxSends[aIdx].gain, send.preFader ? sendLin : 0);
      this.setParam(n.postAuxSends[aIdx].gain, !send.preFader ? sendLin : 0);
    });

    // FX Sends
    ch.fxSends.forEach((send, fIdx) => {
      const sendLin = !ch.mute && send.enabled ? faderPosToGain(send.level) : 0;
      this.setParam(n.preFxSends[fIdx].gain, send.preFader ? sendLin : 0);
      this.setParam(n.postFxSends[fIdx].gain, !send.preFader ? sendLin : 0);
    });

    // LR & Subgroup routing
    this.setParam(n.lrRoute.gain, ch.routing.lr ? 1 : 0);
    ch.routing.subgroups.forEach((assigned, sIdx) => {
      this.setParam(n.subRoutes[sIdx].gain, assigned ? 1 : 0);
    });
  }

  private syncSubgroup(sub: SubgroupState, idx: number): void {
    const n = this.subgroupNodes[idx];
    if (!n) return;
    this.applyDynamics(n.dynamics, false, 20, null, sub.compressor);
    this.applyParametricEq(n.eqFilters, sub.eq);
    this.setParam(n.fader.gain, sub.mute ? 0 : faderPosToGain(sub.fader));
    this.setParam(n.panner.pan, sub.pan);
    this.setParam(n.lrRoute.gain, sub.routingLr ? 1 : 0);
    this.setParam(n.soloTap.gain, sub.solo ? 1 : 0);
  }

  private syncAux(aux: AuxBusState, idx: number): void {
    const n = this.auxNodes[idx];
    if (!n) return;
    this.applyParametricEq(n.eqFilters, aux.eq);
    this.applyGraphicEq(n.geqFilters, aux.geq);
    this.applyDynamics(n.dynamics, false, 20, null, aux.compressor);
    this.setParam(n.fader.gain, aux.mute ? 0 : faderPosToGain(aux.fader));
    this.setParam(n.soloTap.gain, aux.solo ? 1 : 0);
  }

  private syncFx(fx: FxBusState, idx: number): void {
    if (!this.ctx) return;
    if (idx === 0 && this.reverbFx && fx.reverb) {
      const n = this.reverbFx;
      this.setParam(n.preDelay.delayTime, fx.reverb.preDelay / 1000);
      const irKey = `${fx.reverb.preset}-${fx.reverb.decay.toFixed(2)}-${Math.round(fx.reverb.damping)}`;
      if (irKey !== n.lastKey) {
        n.lastKey = irKey;
        n.convolver.buffer = generateReverbIR(this.ctx, fx.reverb.preset, fx.reverb.decay, fx.reverb.damping);
      }
      this.applyParametricEq(n.eqFilters, fx.eq);
      this.setParam(n.fader.gain, fx.mute ? 0 : faderPosToGain(fx.fader));
      this.setParam(n.lrRoute.gain, fx.routingLr ? 1 : 0);
      this.setParam(n.soloTap.gain, fx.solo ? 1 : 0);
    } else if (idx === 1 && this.delayFx && fx.delay) {
      const n = this.delayFx;
      const dSec = Math.max(0.03, Math.min(1.5, fx.delay.timeMs / 1000));
      const fb = Math.max(0, Math.min(0.88, fx.delay.feedback));
      this.setParam(n.delayL.delayTime, dSec);
      this.setParam(n.delayR.delayTime, fx.delay.pingPong ? dSec : dSec * 1.015);
      this.setParam(n.lowCut.frequency, fx.delay.lowCut);
      this.setParam(n.highCut.frequency, fx.delay.highCut);

      if (fx.delay.pingPong) {
        this.setParam(n.inGainL.gain, 1.0);
        this.setParam(n.inGainR.gain, 0.0);
        this.setParam(n.fbSelfL.gain, 0.0);
        this.setParam(n.fbSelfR.gain, 0.0);
        this.setParam(n.fbCrossLR.gain, fb);
        this.setParam(n.fbCrossRL.gain, fb);
      } else {
        this.setParam(n.inGainL.gain, 0.85);
        this.setParam(n.inGainR.gain, 0.85);
        this.setParam(n.fbSelfL.gain, fb);
        this.setParam(n.fbSelfR.gain, fb);
        this.setParam(n.fbCrossLR.gain, 0.0);
        this.setParam(n.fbCrossRL.gain, 0.0);
      }

      this.applyParametricEq(n.eqFilters, fx.eq);
      this.setParam(n.fader.gain, fx.mute ? 0 : faderPosToGain(fx.fader));
      this.setParam(n.lrRoute.gain, fx.routingLr ? 1 : 0);
      this.setParam(n.soloTap.gain, fx.solo ? 1 : 0);
    }
  }

  private syncMaster(master: MasterState, anySolo: boolean): void {
    if (!this.masterNodes || !this.soloToControlRoom || !this.monitorGain) return;
    const n = this.masterNodes;
    this.applyParametricEq(n.eqFilters, master.eq);
    this.applyGraphicEq(n.geqFilters, master.geq);
    this.applyDynamics(n.dynamics, false, 20, null, master.compressor);
    this.setParam(n.fader.gain, master.mute ? 0 : faderPosToGain(master.fader));

    // Control Room monitors Solo Bus if any Solo is active, otherwise Main LR
    this.setParam(n.mainToControlRoom.gain, anySolo ? 0 : 1);
    this.setParam(this.soloToControlRoom.gain, anySolo ? 1 : 0);
    this.setParam(this.monitorGain.gain, master.monitorLevel);
  }

  // ==================== MULTITRACK LOADING & TRANSPORT ====================

  public async loadAudioFile(channelIndex: number, file: File): Promise<{ duration: number; name: string }> {
    await this.ensureInitialized();
    const arrayBuffer = await file.arrayBuffer();
    const decoded = await this.ctx!.decodeAudioData(arrayBuffer);
    this.setChannelBuffer(channelIndex, decoded);
    return { duration: decoded.duration, name: file.name };
  }

  public setChannelBuffer(channelIndex: number, buffer: AudioBuffer | null): void {
    this.buffers[channelIndex] = buffer;
    this.recomputeTotalDuration();

    if (this.isPlaying && this.ctx) {
      // Stop existing source on this channel and seamlessly start the new buffer at current offset
      this.stopSingleSource(channelIndex);
      if (buffer) {
        const pos = this.getCurrentTime();
        this.startSingleSource(channelIndex, buffer, pos);
      }
    }
  }

  public clearAllBuffers(): void {
    this.stop();
    this.buffers.fill(null);
    this.totalDuration = 0;
  }

  private recomputeTotalDuration(): void {
    let maxDur = 0;
    for (const b of this.buffers) {
      if (b && b.duration > maxDur) maxDur = b.duration;
    }
    this.totalDuration = maxDur;
    if (this.offsetSeconds > maxDur) {
      this.offsetSeconds = 0;
    }
  }

  private startSingleSource(chIdx: number, buffer: AudioBuffer, offsetSec: number): void {
    if (!this.ctx || !this.channelNodes[chIdx]) return;
    if (offsetSec >= buffer.duration) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.channelNodes[chIdx].inputSum);
    src.start(this.ctx.currentTime + 0.02, offsetSec);
    this.activeSources[chIdx] = src;
  }

  private stopSingleSource(chIdx: number): void {
    const src = this.activeSources[chIdx];
    if (src) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // already stopped
      }
      this.activeSources[chIdx] = null;
    }
  }

  private stopAllSources(): void {
    for (let i = 0; i < 16; i++) {
      this.stopSingleSource(i);
    }
    if (this.loopCheckTimer !== null) {
      window.clearInterval(this.loopCheckTimer);
      this.loopCheckTimer = null;
    }
  }

  public async play(state?: ConsoleState): Promise<void> {
    await this.ensureInitialized(state);
    if (!this.ctx || this.totalDuration <= 0) return;

    this.stopAllSources();
    if (this.offsetSeconds >= this.totalDuration - 0.05) {
      this.offsetSeconds = 0;
    }

    const startTime = this.ctx.currentTime + 0.025;
    this.startCtxTime = startTime;
    this.isPlaying = true;

    for (let i = 0; i < 16; i++) {
      const buf = this.buffers[i];
      if (buf && this.offsetSeconds < buf.duration) {
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.connect(this.channelNodes[i].inputSum);
        src.start(startTime, this.offsetSeconds);
        this.activeSources[i] = src;
      }
    }

    this.loopCheckTimer = window.setInterval(() => {
      if (!this.isPlaying || !this.ctx || this.totalDuration <= 0) return;
      const elapsed = this.ctx.currentTime - this.startCtxTime;
      const current = this.offsetSeconds + elapsed;
      if (current >= this.totalDuration - 0.03) {
        if (this.loopEnabled) {
          this.offsetSeconds = 0;
          void this.play();
        } else {
          this.stop();
        }
      }
    }, 30);
  }

  public pause(): void {
    if (!this.isPlaying) return;
    this.offsetSeconds = this.getCurrentTime();
    this.isPlaying = false;
    this.stopAllSources();
  }

  public stop(): void {
    this.isPlaying = false;
    this.offsetSeconds = 0;
    this.stopAllSources();
    // Reset meters cleanly
    this.meters.channels.forEach((m) => {
      m.prePeakDb = MIN_DB;
      m.postGateDb = MIN_DB;
      m.postCompDb = MIN_DB;
      m.postFaderDb = MIN_DB;
      m.gateGrDb = 0;
      m.compGrDb = 0;
    });
  }

  public seek(seconds: number): void {
    const clamped = Math.max(0, Math.min(this.totalDuration, seconds));
    this.offsetSeconds = clamped;
    if (this.isPlaying) {
      void this.play();
    }
  }

  public setLoop(enabled: boolean): void {
    this.loopEnabled = enabled;
  }

  // ==================== METERING POLLING ====================

  private readPeakDb(analyser: AnalyserNode): number {
    analyser.getFloatTimeDomainData(this.tempTimeData);
    let max = 0;
    for (let i = 0; i < this.tempTimeData.length; i++) {
      const a = Math.abs(this.tempTimeData[i]);
      if (a > max) max = a;
    }
    return gainToDb(max);
  }

  public updateBusMetersAndRta(): ConsoleMetersSnapshot {
    if (!this.isReady) return this.meters;

    for (let i = 0; i < this.subgroupNodes.length; i++) {
      const n = this.subgroupNodes[i];
      this.meters.subgroups[i].leftDb = this.readPeakDb(n.analyserL);
      this.meters.subgroups[i].rightDb = this.readPeakDb(n.analyserR);
    }

    for (let i = 0; i < this.auxNodes.length; i++) {
      const n = this.auxNodes[i];
      this.meters.auxes[i].leftDb = this.readPeakDb(n.analyserL);
      this.meters.auxes[i].rightDb = this.readPeakDb(n.analyserR);
    }

    if (this.reverbFx) {
      this.meters.fx[0].leftDb = this.readPeakDb(this.reverbFx.analyserL);
      this.meters.fx[0].rightDb = this.readPeakDb(this.reverbFx.analyserR);
    }
    if (this.delayFx) {
      this.meters.fx[1].leftDb = this.readPeakDb(this.delayFx.analyserL);
      this.meters.fx[1].rightDb = this.readPeakDb(this.delayFx.analyserR);
    }

    if (this.masterNodes) {
      this.meters.master.leftDb = this.readPeakDb(this.masterNodes.analyserL);
      this.meters.master.rightDb = this.readPeakDb(this.masterNodes.analyserR);
    }

    if (this.soloAnalyserL && this.soloAnalyserR) {
      this.meters.soloBus.leftDb = this.readPeakDb(this.soloAnalyserL);
      this.meters.soloBus.rightDb = this.readPeakDb(this.soloAnalyserR);
    }

    if (this.rtaAnalyser) {
      this.rtaAnalyser.getFloatFrequencyData(this.meters.rtaBins);
    }

    return this.meters;
  }
}

export const consoleAudioEngine = new ConsoleAudioEngine();
