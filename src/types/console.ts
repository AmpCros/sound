export type EqBandType = 'lowshelf' | 'peaking' | 'highshelf';

export interface EqBand {
  id: 'low' | 'lowMid' | 'highMid' | 'high';
  label: string;
  enabled: boolean;
  type: EqBandType;
  frequency: number; // Hz
  gain: number; // -15 to +15 dB
  q: number; // 0.4 to 10
}

export interface ParametricEqState {
  enabled: boolean;
  bands: [EqBand, EqBand, EqBand, EqBand];
}

export interface GraphicEqState {
  enabled: boolean;
  gains: number[]; // 15 bands (-15 to +15 dB)
}

export interface GateState {
  enabled: boolean;
  threshold: number; // -80 to 0 dB
  range: number; // -80 to 0 dB (max attenuation)
  attack: number; // 0.1 to 50 ms
  hold: number; // 0 to 500 ms
  release: number; // 10 to 1000 ms
}

export interface CompressorState {
  enabled: boolean;
  threshold: number; // -60 to 0 dB
  ratio: number; // 1 to 20
  attack: number; // 0.1 to 100 ms
  release: number; // 10 to 1000 ms
  knee: number; // 0 to 30 dB
  makeup: number; // 0 to 24 dB
}

export interface SendState {
  level: number; // 0..1 fader normalized (0 = -inf, 0.75 = 0dB, 1 = +10dB)
  enabled: boolean;
  preFader: boolean;
}

export interface ChannelRouting {
  lr: boolean;
  subgroups: [boolean, boolean, boolean, boolean];
}

export interface InputChannelState {
  id: number; // 0..15
  name: string;
  color: string;
  trackName: string | null;
  hasAudio: boolean;
  duration: number;
  // Preamp
  gain: number; // -12 to +36 dB
  phaseInvert: boolean;
  hpfEnabled: boolean;
  hpfFreq: number; // 20 to 400 Hz
  // Processing
  gate: GateState;
  compressor: CompressorState;
  eq: ParametricEqState;
  // Sends
  auxSends: [SendState, SendState, SendState, SendState];
  fxSends: [SendState, SendState];
  // Mix & Routing
  routing: ChannelRouting;
  pan: number; // -1 to +1
  fader: number; // 0..1 normalized fader position
  mute: boolean;
  solo: boolean;
}

export interface SubgroupState {
  id: number; // 0..3
  name: string;
  color: string;
  compressor: CompressorState;
  eq: ParametricEqState;
  routingLr: boolean;
  pan: number;
  fader: number;
  mute: boolean;
  solo: boolean;
}

export interface AuxBusState {
  id: number; // 0..3
  name: string;
  color: string;
  defaultPreFader: boolean;
  eq: ParametricEqState;
  geq: GraphicEqState;
  compressor: CompressorState;
  fader: number;
  mute: boolean;
  solo: boolean; // AFL Listen
}

export interface FxReverbParams {
  preset: 'hall' | 'plate' | 'room';
  decay: number; // 0.4 to 6.0 s
  preDelay: number; // 0 to 120 ms
  damping: number; // 1000 to 16000 Hz
}

export interface FxDelayParams {
  timeMs: number; // 40 to 1000 ms
  feedback: number; // 0 to 0.85
  pingPong: boolean;
  highCut: number; // 800 to 16000 Hz
  lowCut: number; // 20 to 1000 Hz
}

export interface FxBusState {
  id: number; // 0 = Reverb, 1 = Delay
  type: 'reverb' | 'delay';
  name: string;
  color: string;
  reverb?: FxReverbParams;
  delay?: FxDelayParams;
  eq: ParametricEqState;
  routingLr: boolean;
  fader: number;
  mute: boolean;
  solo: boolean;
}

export interface MasterState {
  eq: ParametricEqState;
  geq: GraphicEqState;
  compressor: CompressorState;
  fader: number;
  mute: boolean;
  soloMode: 'PFL' | 'AFL';
  monitorLevel: number; // 0..1
}

export type SelectedTarget =
  | { kind: 'channel'; index: number }
  | { kind: 'subgroup'; index: number }
  | { kind: 'aux'; index: number }
  | { kind: 'fx'; index: number }
  | { kind: 'master' };

export type SendsOnFadersTarget =
  | null
  | { kind: 'aux'; index: number }
  | { kind: 'fx'; index: number };

export interface ConsoleState {
  channels: InputChannelState[];
  subgroups: SubgroupState[];
  auxes: AuxBusState[];
  fxBuses: [FxBusState, FxBusState];
  master: MasterState;
}

export interface ConsoleScene {
  id: string;
  name: string;
  description: string;
  timestamp: number;
  state: ConsoleState;
}

export interface ChannelMeterData {
  prePeakDb: number;
  postGateDb: number;
  postCompDb: number;
  postFaderDb: number;
  gateGrDb: number; // <= 0
  compGrDb: number; // <= 0
  gateState: 'open' | 'hold' | 'closed';
}

export interface BusMeterData {
  leftDb: number;
  rightDb: number;
  compGrDb: number;
}

export interface ConsoleMetersSnapshot {
  channels: ChannelMeterData[];
  subgroups: BusMeterData[];
  auxes: BusMeterData[];
  fx: BusMeterData[];
  master: BusMeterData;
  soloBus: BusMeterData;
  rtaBins: Float32Array;
}

export const GEQ_FREQUENCIES = [
  25, 40, 63, 100, 160, 250, 400, 630, 1000, 1600, 2500, 4000, 6300, 10000, 16000,
] as const;

export const GEQ_LABELS = [
  '25', '40', '63', '100', '160', '250', '400', '630', '1k', '1.6k', '2.5k', '4k', '6.3k', '10k', '16k',
] as const;
