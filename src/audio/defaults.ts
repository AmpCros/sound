import {
  AuxBusState,
  CompressorState,
  ConsoleState,
  FxBusState,
  GateState,
  GraphicEqState,
  InputChannelState,
  ParametricEqState,
  SendState,
  SubgroupState,
} from '../types/console';
import { dbToFaderPos } from './dspMath';

export function createDefaultEq(): ParametricEqState {
  return {
    enabled: true,
    bands: [
      { id: 'low', label: 'LOW', enabled: true, type: 'lowshelf', frequency: 100, gain: 0, q: 0.7 },
      { id: 'lowMid', label: 'L-MID', enabled: true, type: 'peaking', frequency: 400, gain: 0, q: 1.4 },
      { id: 'highMid', label: 'H-MID', enabled: true, type: 'peaking', frequency: 2500, gain: 0, q: 1.4 },
      { id: 'high', label: 'HIGH', enabled: true, type: 'highshelf', frequency: 8000, gain: 0, q: 0.7 },
    ],
  };
}

export function createDefaultGeq(): GraphicEqState {
  return {
    enabled: false,
    gains: new Array(15).fill(0),
  };
}

export function createDefaultGate(): GateState {
  return {
    enabled: false,
    threshold: -45,
    range: -40,
    attack: 1.5,
    hold: 45,
    release: 140,
  };
}

export function createDefaultCompressor(isBus = false): CompressorState {
  return {
    enabled: false,
    threshold: isBus ? -14 : -18,
    ratio: isBus ? 2.5 : 3.5,
    attack: isBus ? 15 : 8,
    release: isBus ? 150 : 110,
    knee: 6,
    makeup: 0,
  };
}

export function createDefaultSend(preFader: boolean): SendState {
  return {
    level: 0,
    enabled: true,
    preFader,
  };
}

export const CHANNEL_COLORS = [
  '#f97316', // orange (drums)
  '#f97316',
  '#f59e0b',
  '#f59e0b',
  '#3b82f6', // blue (bass)
  '#22c55e', // green (guitars)
  '#10b981',
  '#a855f7', // purple (keys)
  '#ec4899', // pink (vocals)
  '#f43f5e',
  '#06b6d4',
  '#06b6d4',
  '#64748b',
  '#64748b',
  '#64748b',
  '#64748b',
];

export const DEFAULT_DEMO_CHANNEL_NAMES = [
  'Bombo',
  'Caja',
  'Hi-Hat',
  'Overheads',
  'Bajo',
  'Guit. Rítm',
  'Guit. Lead',
  'Teclado',
  'Voz Lead',
  'Coros',
  'CH 11',
  'CH 12',
  'CH 13',
  'CH 14',
  'CH 15',
  'CH 16',
];

export function createZeroConsoleState(): ConsoleState {
  const channels: InputChannelState[] = Array.from({ length: 16 }, (_, i) => ({
    id: i,
    name: `CH ${String(i + 1).padStart(2, '0')}`,
    color: CHANNEL_COLORS[i],
    trackName: null,
    hasAudio: false,
    duration: 0,
    gain: 0,
    phaseInvert: false,
    hpfEnabled: false,
    hpfFreq: 80,
    gate: createDefaultGate(),
    compressor: createDefaultCompressor(false),
    eq: createDefaultEq(),
    auxSends: [
      createDefaultSend(true),
      createDefaultSend(true),
      createDefaultSend(true),
      createDefaultSend(true),
    ],
    fxSends: [createDefaultSend(false), createDefaultSend(false)],
    routing: {
      lr: true,
      subgroups: [false, false, false, false],
    },
    pan: 0,
    fader: dbToFaderPos(0),
    mute: false,
    solo: false,
  }));

  const subgroups: SubgroupState[] = [
    {
      id: 0,
      name: 'SUB 1 Bat',
      color: '#06b6d4',
      compressor: createDefaultCompressor(true),
      eq: createDefaultEq(),
      routingLr: true,
      pan: 0,
      fader: dbToFaderPos(0),
      mute: false,
      solo: false,
    },
    {
      id: 1,
      name: 'SUB 2 Inst',
      color: '#0ea5e9',
      compressor: createDefaultCompressor(true),
      eq: createDefaultEq(),
      routingLr: true,
      pan: 0,
      fader: dbToFaderPos(0),
      mute: false,
      solo: false,
    },
    {
      id: 2,
      name: 'SUB 3 Voc',
      color: '#38bdf8',
      compressor: createDefaultCompressor(true),
      eq: createDefaultEq(),
      routingLr: true,
      pan: 0,
      fader: dbToFaderPos(0),
      mute: false,
      solo: false,
    },
    {
      id: 3,
      name: 'SUB 4 Aux',
      color: '#0284c7',
      compressor: createDefaultCompressor(true),
      eq: createDefaultEq(),
      routingLr: true,
      pan: 0,
      fader: dbToFaderPos(0),
      mute: false,
      solo: false,
    },
  ];

  const auxes: AuxBusState[] = [
    {
      id: 0,
      name: 'AUX 1 Voz',
      color: '#f59e0b',
      defaultPreFader: true,
      eq: createDefaultEq(),
      geq: createDefaultGeq(),
      compressor: createDefaultCompressor(true),
      fader: dbToFaderPos(0),
      mute: false,
      solo: false,
    },
    {
      id: 1,
      name: 'AUX 2 Bat',
      color: '#f59e0b',
      defaultPreFader: true,
      eq: createDefaultEq(),
      geq: createDefaultGeq(),
      compressor: createDefaultCompressor(true),
      fader: dbToFaderPos(0),
      mute: false,
      solo: false,
    },
    {
      id: 2,
      name: 'AUX 3 Guit',
      color: '#f59e0b',
      defaultPreFader: true,
      eq: createDefaultEq(),
      geq: createDefaultGeq(),
      compressor: createDefaultCompressor(true),
      fader: dbToFaderPos(0),
      mute: false,
      solo: false,
    },
    {
      id: 3,
      name: 'AUX 4 IEM',
      color: '#f59e0b',
      defaultPreFader: true,
      eq: createDefaultEq(),
      geq: createDefaultGeq(),
      compressor: createDefaultCompressor(true),
      fader: dbToFaderPos(0),
      mute: false,
      solo: false,
    },
  ];

  const fxBuses: [FxBusState, FxBusState] = [
    {
      id: 0,
      type: 'reverb',
      name: 'FX 1 Reverb',
      color: '#a855f7',
      reverb: {
        preset: 'hall',
        decay: 2.2,
        preDelay: 25,
        damping: 5500,
      },
      eq: {
        enabled: true,
        bands: [
          { id: 'low', label: 'LOW', enabled: true, type: 'lowshelf', frequency: 180, gain: -6, q: 0.7 },
          { id: 'lowMid', label: 'L-MID', enabled: true, type: 'peaking', frequency: 500, gain: -2, q: 1.2 },
          { id: 'highMid', label: 'H-MID', enabled: true, type: 'peaking', frequency: 3000, gain: 0, q: 1.4 },
          { id: 'high', label: 'HIGH', enabled: true, type: 'highshelf', frequency: 8500, gain: -2, q: 0.7 },
        ],
      },
      routingLr: true,
      fader: dbToFaderPos(-4),
      mute: false,
      solo: false,
    },
    {
      id: 1,
      type: 'delay',
      name: 'FX 2 Delay',
      color: '#c084fc',
      delay: {
        timeMs: 268, // 1/8 note at 112 BPM
        feedback: 0.36,
        pingPong: true,
        highCut: 4200,
        lowCut: 250,
      },
      eq: createDefaultEq(),
      routingLr: true,
      fader: dbToFaderPos(-6),
      mute: false,
      solo: false,
    },
  ];

  return {
    channels,
    subgroups,
    auxes,
    fxBuses,
    master: {
      eq: createDefaultEq(),
      geq: createDefaultGeq(),
      compressor: {
        enabled: true,
        threshold: -8,
        ratio: 2.0,
        attack: 20,
        release: 180,
        knee: 8,
        makeup: 0,
      },
      fader: dbToFaderPos(0),
      mute: false,
      soloMode: 'PFL',
      monitorLevel: 0.85,
    },
  };
}

/**
 * Initial starting scene for the built-in demo band (flat/raw mix ready for students to work on)
 */
export function createDemoStartState(): ConsoleState {
  const state = createZeroConsoleState();
  DEFAULT_DEMO_CHANNEL_NAMES.forEach((name, idx) => {
    state.channels[idx].name = name;
  });

  // Set gentle starting fader balance so playback immediately sounds clean and musical,
  // while leaving HPF, Gate, Comp, EQ, Subgroups, Auxes, and FX ready for student practice.
  const initialFadersDb = [-1, -2, -6, -5, -2, -5, -4, -6, 0, -5];
  const initialPans = [0, 0, -0.35, 0, 0, -0.45, 0.4, 0.25, 0, -0.2];
  for (let i = 0; i < 10; i++) {
    state.channels[i].fader = dbToFaderPos(initialFadersDb[i]);
    state.channels[i].pan = initialPans[i];
  }
  return state;
}

/**
 * Reference "Polished Live Mix" scene showing best-practice live console workflow:
 * - Drums routed to SUB 1 with bus compression
 * - HPF on non-bass sources, Gate on Snare, Comp on Bass & Lead Vocal
 * - Monitor mix on AUX 1 (Pre-fader) with monitor GEQ feedback notches
 * - Post-fader Reverb & Delay on Vocals & Snare
 */
export function createPolishedLiveMixState(): ConsoleState {
  const state = createDemoStartState();

  // 1. Kick (CH 1) -> SUB 1
  const kick = state.channels[0];
  kick.routing = { lr: false, subgroups: [true, false, false, false] };
  kick.gate = { enabled: true, threshold: -36, range: -35, attack: 0.5, hold: 35, release: 90 };
  kick.eq.bands[0] = { ...kick.eq.bands[0], type: 'peaking', frequency: 65, gain: 3.5, q: 1.2 };
  kick.eq.bands[1] = { ...kick.eq.bands[1], frequency: 340, gain: -4.5, q: 1.8 };
  kick.eq.bands[2] = { ...kick.eq.bands[2], frequency: 3500, gain: 3.0, q: 1.5 };
  kick.auxSends[1].level = dbToFaderPos(-2); // Drummer monitor

  // 2. Snare (CH 2) -> SUB 1 + Reverb
  const snare = state.channels[1];
  snare.routing = { lr: false, subgroups: [true, false, false, false] };
  snare.hpfEnabled = true;
  snare.hpfFreq = 95;
  snare.gate = { enabled: true, threshold: -30, range: -32, attack: 0.4, hold: 45, release: 110 };
  snare.compressor = { enabled: true, threshold: -16, ratio: 3.5, attack: 8, release: 90, knee: 4, makeup: 2 };
  snare.eq.bands[0] = { ...snare.eq.bands[0], type: 'peaking', frequency: 200, gain: 2.5, q: 1.5 };
  snare.eq.bands[1] = { ...snare.eq.bands[1], frequency: 650, gain: -3.5, q: 2.2 };
  snare.eq.bands[2] = { ...snare.eq.bands[2], frequency: 4800, gain: 3.0, q: 1.2 };
  snare.fxSends[0].level = dbToFaderPos(-6);

  // 3. Hi-Hat (CH 3) -> SUB 1
  const hh = state.channels[2];
  hh.routing = { lr: false, subgroups: [true, false, false, false] };
  hh.hpfEnabled = true;
  hh.hpfFreq = 300;
  hh.fader = dbToFaderPos(-7);

  // 4. Overheads (CH 4) -> SUB 1
  const oh = state.channels[3];
  oh.routing = { lr: false, subgroups: [true, false, false, false] };
  oh.hpfEnabled = true;
  oh.hpfFreq = 220;
  oh.eq.bands[3] = { ...oh.eq.bands[3], frequency: 9000, gain: 2.5 };

  // SUB 1 Drum Bus Comp + EQ
  state.subgroups[0].compressor = {
    enabled: true,
    threshold: -14,
    ratio: 3.0,
    attack: 12,
    release: 110,
    knee: 6,
    makeup: 2.5,
  };
  state.subgroups[0].eq.bands[0] = { ...state.subgroups[0].eq.bands[0], frequency: 80, gain: 1.5 };

  // 5. Bass (CH 5)
  const bass = state.channels[4];
  bass.hpfEnabled = true;
  bass.hpfFreq = 38;
  bass.compressor = { enabled: true, threshold: -20, ratio: 4.5, attack: 6, release: 100, knee: 6, makeup: 3 };
  bass.eq.bands[1] = { ...bass.eq.bands[1], frequency: 280, gain: -2.5, q: 1.4 };
  bass.eq.bands[2] = { ...bass.eq.bands[2], frequency: 1100, gain: 2.5, q: 1.5 };
  bass.auxSends[0].level = dbToFaderPos(-8);
  bass.auxSends[1].level = dbToFaderPos(-3);

  // 6 & 7. Guitars -> SUB 2
  const gtrR = state.channels[5];
  gtrR.routing = { lr: false, subgroups: [false, true, false, false] };
  gtrR.hpfEnabled = true;
  gtrR.hpfFreq = 110;
  gtrR.eq.bands[1] = { ...gtrR.eq.bands[1], frequency: 350, gain: -3, q: 1.6 };
  gtrR.auxSends[2].level = dbToFaderPos(-2);

  const gtrL = state.channels[6];
  gtrL.routing = { lr: false, subgroups: [false, true, false, false] };
  gtrL.hpfEnabled = true;
  gtrL.hpfFreq = 120;
  gtrL.eq.bands[2] = { ...gtrL.eq.bands[2], frequency: 2800, gain: 2.5, q: 1.4 };
  gtrL.fxSends[1].level = dbToFaderPos(-8);

  // 8. Keys -> SUB 2
  const keys = state.channels[7];
  keys.routing = { lr: false, subgroups: [false, true, false, false] };
  keys.hpfEnabled = true;
  keys.hpfFreq = 100;
  keys.auxSends[0].level = dbToFaderPos(-6);

  // 9. Lead Vocal -> SUB 3 + Reverb + Delay + AUX 1 Monitor
  const vox = state.channels[8];
  vox.routing = { lr: false, subgroups: [false, false, true, false] };
  vox.hpfEnabled = true;
  vox.hpfFreq = 115;
  vox.compressor = { enabled: true, threshold: -22, ratio: 4.0, attack: 5, release: 95, knee: 6, makeup: 4 };
  vox.eq.bands[1] = { ...vox.eq.bands[1], frequency: 320, gain: -4.0, q: 1.8 };
  vox.eq.bands[2] = { ...vox.eq.bands[2], frequency: 3200, gain: 3.0, q: 1.3 };
  vox.eq.bands[3] = { ...vox.eq.bands[3], frequency: 10000, gain: 2.5 };
  vox.fxSends[0].level = dbToFaderPos(-4);
  vox.fxSends[1].level = dbToFaderPos(-9);
  vox.auxSends[0].level = dbToFaderPos(0); // Vocalist wants plenty of own voice in wedge

  // 10. Backing Vocals -> SUB 3
  const bvox = state.channels[9];
  bvox.routing = { lr: false, subgroups: [false, false, true, false] };
  bvox.hpfEnabled = true;
  bvox.hpfFreq = 140;
  bvox.fxSends[0].level = dbToFaderPos(-3);

  // AUX 1 Monitor Wedge EQ (notched for stage feedback control)
  state.auxes[0].geq.enabled = true;
  state.auxes[0].geq.gains[1] = -6;  // 40 Hz sub cleanup
  state.auxes[0].geq.gains[6] = -4;  // 400 Hz wedge mud
  state.auxes[0].geq.gains[10] = -5; // 2.5 kHz feedback ring-out
  state.auxes[0].compressor.enabled = true;
  state.auxes[0].compressor.threshold = -10;
  state.auxes[0].compressor.ratio = 8;

  return state;
}
