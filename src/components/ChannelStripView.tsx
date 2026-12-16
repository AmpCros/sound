import React, { useRef, useState } from 'react';
import {
  RotateCcw,
  Upload,
  Headphones,
  SlidersHorizontal,
  Sparkles,
  Waves,
  ArrowRight,
} from 'lucide-react';
import {
  AuxBusState,
  CompressorState,
  ConsoleState,
  EqBand,
  FxBusState,
  InputChannelState,
  ParametricEqState,
  SelectedTarget,
  SendsOnFadersTarget,
  SubgroupState,
} from '../types/console';
import { consoleAudioEngine } from '../audio/ConsoleAudioEngine';
import { createDefaultEq } from '../audio/defaults';
import { faderPosToDb, formatDb, formatFreq } from '../audio/dspMath';
import { Knob } from './Knob';
import { MeterBar } from './MeterBar';
import { InteractiveEqCanvas } from './InteractiveEqCanvas';
import { GraphicEqPanel } from './GraphicEqPanel';

interface ChannelStripViewProps {
  state: ConsoleState;
  selectedTarget: SelectedTarget;
  onUpdateChannel: (index: number, updater: (ch: InputChannelState) => InputChannelState) => void;
  onUpdateSubgroup: (index: number, updater: (s: SubgroupState) => SubgroupState) => void;
  onUpdateAux: (index: number, updater: (a: AuxBusState) => AuxBusState) => void;
  onUpdateFx: (index: number, updater: (f: FxBusState) => FxBusState) => void;
  onUpdateMaster: (updater: (m: ConsoleState['master']) => ConsoleState['master']) => void;
  onUploadFileToChannel: (index: number, file: File) => void;
  onSetSofTarget: (target: SendsOnFadersTarget) => void;
}

const BAND_COLORS = ['#ef4444', '#f59e0b', '#22c55e', '#38bdf8'];

/** Mini visual compressor transfer curve SVG so students understand Threshold, Ratio & Knee */
const CompTransferCurve: React.FC<{ comp: CompressorState }> = ({ comp }) => {
  const pts: string[] = [];
  const w = 78;
  const h = 64;
  for (let i = 0; i <= 30; i++) {
    const inDb = -60 + (i / 30) * 60;
    let outDb = inDb;
    if (comp.enabled) {
      const halfK = comp.knee / 2;
      const over = inDb - comp.threshold;
      if (comp.knee > 0 && over > -halfK && over < halfK) {
        const x = over + halfK;
        outDb = inDb + ((1 / comp.ratio - 1) * x * x) / (2 * comp.knee);
      } else if (over >= halfK) {
        outDb = comp.threshold + over / comp.ratio;
      }
      outDb = Math.min(0, outDb + comp.makeup * 0.5);
    }
    const x = ((inDb + 60) / 60) * w;
    const y = h - ((outDb + 60) / 60) * h;
    pts.push(`${x.toFixed(1)},${Math.max(2, Math.min(h - 2, y)).toFixed(1)}`);
  }

  const thX = ((comp.threshold + 60) / 60) * w;
  return (
    <svg width={w} height={h} className="rounded bg-[#090d14] border border-zinc-800 shrink-0">
      <line x1={0} y1={h} x2={w} y2={0} stroke="#232c3d" strokeDasharray="2 2" />
      <line x1={thX} y1={0} x2={thX} y2={h} stroke="#f59e0b44" strokeDasharray="2 2" />
      <polyline
        fill="none"
        stroke={comp.enabled ? '#f59e0b' : '#475569'}
        strokeWidth={2}
        points={pts.join(' ')}
      />
    </svg>
  );
};

export const ChannelStripView: React.FC<ChannelStripViewProps> = ({
  state,
  selectedTarget,
  onUpdateChannel,
  onUpdateSubgroup,
  onUpdateAux,
  onUpdateFx,
  onUpdateMaster,
  onUploadFileToChannel,
  onSetSofTarget,
}) => {
  const [selectedEqBand, setSelectedEqBand] = useState(1);
  const [busEqTab, setBusEqTab] = useState<'peq' | 'geq'>('geq');
  const tapTimesRef = useRef<number[]>([]);

  const renderParametricEqControls = (
    eq: ParametricEqState,
    onChangeEq: (next: ParametricEqState) => void,
    accent: string,
    hpfEnabled?: boolean,
    hpfFreq?: number,
    geq?: ConsoleState['master']['geq']
  ) => {
    const activeBand = eq.bands[selectedEqBand] ?? eq.bands[0];
    const updateBand = (idx: number, patch: Partial<EqBand>) => {
      const bands = [...eq.bands] as ParametricEqState['bands'];
      bands[idx] = { ...bands[idx], ...patch };
      onChangeEq({ ...eq, bands });
    };

    return (
      <div className="flex flex-col h-full gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => onChangeEq({ ...eq, enabled: !eq.enabled })}
              className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wider cursor-pointer ${
                eq.enabled
                  ? 'bg-sky-500 text-zinc-950 shadow-[0_0_8px_rgba(56,189,248,0.4)]'
                  : 'bg-zinc-800 text-zinc-400'
              }`}
            >
              {eq.enabled ? 'EQ ON' : 'EQ OFF'}
            </button>
            <div className="flex items-center gap-1">
              {eq.bands.map((b, i) => (
                <button
                  key={b.id}
                  onClick={() => setSelectedEqBand(i)}
                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold transition-colors cursor-pointer border ${
                    selectedEqBand === i
                      ? 'text-zinc-950 border-transparent'
                      : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200'
                  }`}
                  style={selectedEqBand === i ? { backgroundColor: BAND_COLORS[i] } : undefined}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={() => onChangeEq(createDefaultEq())}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] text-zinc-300 cursor-pointer"
            title="Resetear EQ a plano (0 dB)"
          >
            <RotateCcw className="w-3 h-3" /> Flat
          </button>
        </div>

        {/* Interactive Graph + Live RTA */}
        <div className="flex-1 min-h-[155px]">
          <InteractiveEqCanvas
            eq={eq}
            hpfEnabled={hpfEnabled}
            hpfFreq={hpfFreq}
            geq={geq}
            accentColor={accent}
            selectedBandIndex={selectedEqBand}
            onSelectBand={setSelectedEqBand}
            onChangeBand={updateBand}
          />
        </div>

        {/* Selected Band Precision Knobs */}
        <div className="flex items-center justify-between gap-2 bg-[#0d1118] border border-zinc-800/90 rounded-md px-2.5 py-1.5">
          <div className="flex flex-col gap-1 min-w-[74px]">
            <div className="flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: BAND_COLORS[selectedEqBand] }}
              />
              <span className="text-[10px] font-bold text-zinc-200">{activeBand.label}</span>
            </div>
            {(selectedEqBand === 0 || selectedEqBand === 3) && (
              <button
                onClick={() =>
                  updateBand(selectedEqBand, {
                    type:
                      activeBand.type === 'peaking'
                        ? selectedEqBand === 0
                          ? 'lowshelf'
                          : 'highshelf'
                        : 'peaking',
                  })
                }
                className="px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[9px] font-mono text-zinc-300 cursor-pointer"
              >
                {activeBand.type === 'peaking' ? 'BELL' : 'SHELF'}
              </button>
            )}
            <button
              onClick={() => updateBand(selectedEqBand, { enabled: !activeBand.enabled })}
              className={`px-1.5 py-0.5 rounded text-[9px] font-bold cursor-pointer ${
                activeBand.enabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-zinc-800 text-zinc-500'
              }`}
            >
              {activeBand.enabled ? 'ACTIVA' : 'BYPASS'}
            </button>
          </div>

          <div className="flex items-center gap-3">
            <Knob
              label="FREQ"
              value={activeBand.frequency}
              min={25}
              max={18000}
              logarithmic
              defaultValue={[100, 400, 2500, 8000][selectedEqBand]}
              color={BAND_COLORS[selectedEqBand]}
              size={38}
              formatValue={formatFreq}
              onChange={(v) => updateBand(selectedEqBand, { frequency: v })}
            />
            <Knob
              label="GAIN"
              value={activeBand.gain}
              min={-15}
              max={15}
              bipolar
              defaultValue={0}
              color={BAND_COLORS[selectedEqBand]}
              size={38}
              formatValue={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`}
              onChange={(v) => updateBand(selectedEqBand, { gain: v })}
            />
            <Knob
              label="Q"
              value={activeBand.q}
              min={0.4}
              max={10}
              logarithmic
              defaultValue={selectedEqBand === 0 || selectedEqBand === 3 ? 0.7 : 1.4}
              color={BAND_COLORS[selectedEqBand]}
              size={38}
              formatValue={(v) => v.toFixed(2)}
              onChange={(v) => updateBand(selectedEqBand, { q: v })}
              disabled={activeBand.type !== 'peaking'}
            />
          </div>
        </div>
      </div>
    );
  };

  const renderCompressorCard = (
    title: string,
    comp: CompressorState,
    onChangeComp: (next: CompressorState) => void,
    getGrDb: () => number
  ) => (
    <div className="console-panel rounded-lg p-2.5 flex flex-col justify-between gap-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold tracking-wider text-zinc-200 uppercase">{title}</span>
        <button
          onClick={() => onChangeComp({ ...comp, enabled: !comp.enabled })}
          className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer transition-colors ${
            comp.enabled
              ? 'bg-amber-500 text-zinc-950 shadow-[0_0_8px_rgba(245,158,11,0.45)]'
              : 'bg-zinc-800 text-zinc-400'
          }`}
        >
          {comp.enabled ? 'ON' : 'OFF'}
        </button>
      </div>

      <div className="flex items-center justify-between gap-2">
        <CompTransferCurve comp={comp} />
        <div className="flex flex-col items-center gap-0.5">
          <span className="text-[8px] font-mono text-amber-400">GR</span>
          <MeterBar width={10} height={60} mode="gr" maxGrDb={24} getLevelDb={getGrDb} />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-x-1 gap-y-2 pt-1">
        <Knob
          label="THRESH"
          value={comp.threshold}
          min={-60}
          max={0}
          defaultValue={-18}
          color="#f59e0b"
          size={36}
          formatValue={(v) => `${v.toFixed(0)} dB`}
          onChange={(v) => onChangeComp({ ...comp, threshold: v })}
        />
        <Knob
          label="RATIO"
          value={comp.ratio}
          min={1}
          max={20}
          logarithmic
          defaultValue={3.5}
          color="#f59e0b"
          size={36}
          formatValue={(v) => (v >= 18 ? 'LIM' : `${v.toFixed(1)}:1`)}
          onChange={(v) => onChangeComp({ ...comp, ratio: v })}
        />
        <Knob
          label="MAKEUP"
          value={comp.makeup}
          min={0}
          max={24}
          defaultValue={0}
          color="#fbbf24"
          size={36}
          formatValue={(v) => `+${v.toFixed(1)}`}
          onChange={(v) => onChangeComp({ ...comp, makeup: v })}
        />
        <Knob
          label="ATTACK"
          value={comp.attack}
          min={0.2}
          max={100}
          logarithmic
          defaultValue={10}
          color="#fb923c"
          size={36}
          formatValue={(v) => `${v < 10 ? v.toFixed(1) : Math.round(v)}ms`}
          onChange={(v) => onChangeComp({ ...comp, attack: v })}
        />
        <Knob
          label="RELEASE"
          value={comp.release}
          min={15}
          max={1000}
          logarithmic
          defaultValue={120}
          color="#fb923c"
          size={36}
          formatValue={(v) => `${Math.round(v)}ms`}
          onChange={(v) => onChangeComp({ ...comp, release: v })}
        />
        <Knob
          label="KNEE"
          value={comp.knee}
          min={0}
          max={24}
          defaultValue={6}
          color="#f59e0b"
          size={36}
          formatValue={(v) => `${Math.round(v)} dB`}
          onChange={(v) => onChangeComp({ ...comp, knee: v })}
        />
      </div>
    </div>
  );

  // ==================== 1. INPUT CHANNEL STRIP ====================
  if (selectedTarget.kind === 'channel') {
    const chIdx = selectedTarget.index;
    const ch = state.channels[chIdx];

    return (
      <div className="flex-1 flex flex-col p-2.5 gap-2 overflow-y-auto min-h-0">
        {/* Selected Channel Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#141923] border border-zinc-800">
          <div className="flex items-center gap-2.5">
            <span
              className="px-2 py-0.5 rounded text-xs font-bold font-mono text-zinc-950"
              style={{ backgroundColor: ch.color }}
            >
              CH {String(chIdx + 1).padStart(2, '0')}
            </span>
            <input
              value={ch.name}
              onChange={(e) => onUpdateChannel(chIdx, (c) => ({ ...c, name: e.target.value }))}
              className="bg-transparent text-sm font-bold text-zinc-100 border-b border-transparent hover:border-zinc-700 focus:border-sky-400 outline-none w-32"
            />
            <label className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-[11px] text-zinc-300 cursor-pointer">
              <Upload className="w-3 h-3 text-emerald-400" />
              <span className="max-w-[180px] truncate">
                {ch.trackName ?? 'Cargar pista de audio...'}
              </span>
              <input
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    onUploadFileToChannel(chIdx, f);
                    e.target.value = '';
                  }
                }}
              />
            </label>
          </div>

          {/* Bus Routing Assignment Bar */}
          <div className="flex items-center gap-1">
            <span className="text-[10px] uppercase tracking-wider text-zinc-500 mr-1 font-semibold">
              Asignar a:
            </span>
            <button
              onClick={() =>
                onUpdateChannel(chIdx, (c) => ({
                  ...c,
                  routing: { ...c.routing, lr: !c.routing.lr },
                }))
              }
              className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer transition-colors ${
                ch.routing.lr
                  ? 'bg-red-500/25 text-red-200 border border-red-500/50'
                  : 'bg-zinc-900 text-zinc-500 border border-zinc-800'
              }`}
            >
              MAIN LR
            </button>
            {state.subgroups.map((sub, sIdx) => {
              const active = ch.routing.subgroups[sIdx];
              return (
                <button
                  key={sub.id}
                  onClick={() =>
                    onUpdateChannel(chIdx, (c) => {
                      const subgroups = [...c.routing.subgroups] as [boolean, boolean, boolean, boolean];
                      subgroups[sIdx] = !subgroups[sIdx];
                      return { ...c, routing: { ...c.routing, subgroups } };
                    })
                  }
                  className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer transition-colors ${
                    active
                      ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-500/50'
                      : 'bg-zinc-900 text-zinc-500 border border-zinc-800 hover:text-zinc-300'
                  }`}
                  title={`Rutear ${ch.name} hacia ${sub.name}`}
                >
                  SUB {sIdx + 1}
                </button>
              );
            })}
          </div>
        </div>

        {/* Main 4-Column Channel Processing Grid */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-2 min-h-0">
          {/* COL 1: Preamp + HPF + Noise Gate (3 cols) */}
          <div className="lg:col-span-3 flex flex-col gap-2">
            {/* Preamp + HPF */}
            <div className="console-panel rounded-lg p-2.5 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold tracking-wider text-zinc-200 uppercase">
                  Preamp & HPF
                </span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() =>
                      onUpdateChannel(chIdx, (c) => ({ ...c, phaseInvert: !c.phaseInvert }))
                    }
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                      ch.phaseInvert
                        ? 'bg-rose-500 text-white'
                        : 'bg-zinc-800 text-zinc-400 hover:text-zinc-200'
                    }`}
                    title="Invertir polaridad (180° Ø)"
                  >
                    Ø
                  </button>
                  <button
                    onClick={() =>
                      onUpdateChannel(chIdx, (c) => ({ ...c, hpfEnabled: !c.hpfEnabled }))
                    }
                    className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                      ch.hpfEnabled
                        ? 'bg-sky-500 text-zinc-950'
                        : 'bg-zinc-800 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    HPF
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-around">
                <Knob
                  label="GAIN"
                  value={ch.gain}
                  min={-12}
                  max={36}
                  bipolar
                  defaultValue={0}
                  color="#ef4444"
                  size={40}
                  formatValue={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`}
                  onChange={(v) => onUpdateChannel(chIdx, (c) => ({ ...c, gain: v }))}
                />
                <Knob
                  label="HPF FREQ"
                  value={ch.hpfFreq}
                  min={20}
                  max={400}
                  logarithmic
                  defaultValue={80}
                  color="#38bdf8"
                  size={40}
                  formatValue={(v) => `${Math.round(v)} Hz`}
                  onChange={(v) => onUpdateChannel(chIdx, (c) => ({ ...c, hpfFreq: v }))}
                  disabled={!ch.hpfEnabled}
                />
                <div className="flex flex-col items-center gap-0.5">
                  <span className="text-[8px] font-mono text-zinc-400">IN</span>
                  <MeterBar
                    width={9}
                    height={52}
                    getLevelDb={() => consoleAudioEngine.meters.channels[chIdx].prePeakDb}
                  />
                </div>
              </div>
            </div>

            {/* Noise Gate */}
            <div className="console-panel rounded-lg p-2.5 flex-1 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold tracking-wider text-zinc-200 uppercase">
                  Noise Gate
                </span>
                <button
                  onClick={() =>
                    onUpdateChannel(chIdx, (c) => ({
                      ...c,
                      gate: { ...c.gate, enabled: !c.gate.enabled },
                    }))
                  }
                  className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                    ch.gate.enabled
                      ? 'bg-emerald-500 text-zinc-950 shadow-[0_0_8px_rgba(34,197,94,0.4)]'
                      : 'bg-zinc-800 text-zinc-400'
                  }`}
                >
                  {ch.gate.enabled ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <div className="grid grid-cols-3 gap-x-1 gap-y-2 flex-1">
                  <Knob
                    label="THRESH"
                    value={ch.gate.threshold}
                    min={-80}
                    max={0}
                    defaultValue={-45}
                    color="#22c55e"
                    size={34}
                    formatValue={(v) => `${Math.round(v)} dB`}
                    onChange={(v) =>
                      onUpdateChannel(chIdx, (c) => ({ ...c, gate: { ...c.gate, threshold: v } }))
                    }
                  />
                  <Knob
                    label="RANGE"
                    value={ch.gate.range}
                    min={-80}
                    max={0}
                    defaultValue={-40}
                    color="#10b981"
                    size={34}
                    formatValue={(v) => `${Math.round(v)} dB`}
                    onChange={(v) =>
                      onUpdateChannel(chIdx, (c) => ({ ...c, gate: { ...c.gate, range: v } }))
                    }
                  />
                  <Knob
                    label="ATTACK"
                    value={ch.gate.attack}
                    min={0.1}
                    max={50}
                    logarithmic
                    defaultValue={1.5}
                    color="#34d399"
                    size={34}
                    formatValue={(v) => `${v < 10 ? v.toFixed(1) : Math.round(v)}ms`}
                    onChange={(v) =>
                      onUpdateChannel(chIdx, (c) => ({ ...c, gate: { ...c.gate, attack: v } }))
                    }
                  />
                  <Knob
                    label="HOLD"
                    value={ch.gate.hold}
                    min={0}
                    max={500}
                    defaultValue={45}
                    color="#34d399"
                    size={34}
                    formatValue={(v) => `${Math.round(v)}ms`}
                    onChange={(v) =>
                      onUpdateChannel(chIdx, (c) => ({ ...c, gate: { ...c.gate, hold: v } }))
                    }
                  />
                  <Knob
                    label="RELEASE"
                    value={ch.gate.release}
                    min={10}
                    max={1000}
                    logarithmic
                    defaultValue={140}
                    color="#34d399"
                    size={34}
                    formatValue={(v) => `${Math.round(v)}ms`}
                    onChange={(v) =>
                      onUpdateChannel(chIdx, (c) => ({ ...c, gate: { ...c.gate, release: v } }))
                    }
                  />
                </div>
                <div className="flex flex-col items-center gap-0.5">
                  <span className="text-[8px] font-mono text-emerald-400">GR</span>
                  <MeterBar
                    width={9}
                    height={92}
                    mode="gr"
                    maxGrDb={40}
                    getLevelDb={() => consoleAudioEngine.meters.channels[chIdx].gateGrDb}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* COL 2: Compressor (2.5 -> 2 cols) */}
          <div className="lg:col-span-2 flex flex-col">
            {renderCompressorCard(
              'Compresor',
              ch.compressor,
              (comp) => onUpdateChannel(chIdx, (c) => ({ ...c, compressor: comp })),
              () => consoleAudioEngine.meters.channels[chIdx].compGrDb
            )}
          </div>

          {/* COL 3: 4-Band Parametric EQ + RTA (4 cols) */}
          <div className="lg:col-span-4 console-panel rounded-lg p-2.5 flex flex-col">
            {renderParametricEqControls(
              ch.eq,
              (eq) => onUpdateChannel(chIdx, (c) => ({ ...c, eq })),
              '#38bdf8',
              ch.hpfEnabled,
              ch.hpfFreq
            )}
          </div>

          {/* COL 4: Aux Sends & FX Sends (3 cols) */}
          <div className="lg:col-span-3 console-panel rounded-lg p-2.5 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold tracking-wider text-zinc-200 uppercase">
                Envíos (Aux & FX)
              </span>
              <span className="text-[9px] text-zinc-500 font-mono">PRE / POST</span>
            </div>

            <div className="flex-1 flex flex-col justify-between gap-1.5">
              {/* 4 Aux Monitor Sends */}
              {state.auxes.map((aux, aIdx) => {
                const send = ch.auxSends[aIdx];
                return (
                  <div
                    key={aux.id}
                    className="bg-[#0d1118] border border-zinc-800/80 rounded px-2 py-1 flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <button
                        onClick={() => onSetSofTarget({ kind: 'aux', index: aIdx })}
                        className="text-[10px] font-bold text-amber-400 hover:underline cursor-pointer truncate"
                        title="Abrir Sends on Faders para este envío"
                      >
                        {aux.name}
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() =>
                            onUpdateChannel(chIdx, (c) => {
                              const auxSends = [...c.auxSends] as typeof c.auxSends;
                              auxSends[aIdx] = { ...auxSends[aIdx], preFader: !auxSends[aIdx].preFader };
                              return { ...c, auxSends };
                            })
                          }
                          className={`px-1.5 py-0.5 rounded text-[8px] font-bold cursor-pointer ${
                            send.preFader
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                              : 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                          }`}
                        >
                          {send.preFader ? 'PRE' : 'POST'}
                        </button>
                        <button
                          onClick={() =>
                            onUpdateChannel(chIdx, (c) => {
                              const auxSends = [...c.auxSends] as typeof c.auxSends;
                              auxSends[aIdx] = { ...auxSends[aIdx], enabled: !auxSends[aIdx].enabled };
                              return { ...c, auxSends };
                            })
                          }
                          className={`px-1.5 py-0.5 rounded text-[8px] font-bold cursor-pointer ${
                            send.enabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-zinc-800 text-zinc-500'
                          }`}
                        >
                          ON
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={send.level}
                        onDoubleClick={() =>
                          onUpdateChannel(chIdx, (c) => {
                            const auxSends = [...c.auxSends] as typeof c.auxSends;
                            auxSends[aIdx] = { ...auxSends[aIdx], level: 0 };
                            return { ...c, auxSends };
                          })
                        }
                        onChange={(e) => {
                          const lvl = parseFloat(e.target.value);
                          onUpdateChannel(chIdx, (c) => {
                            const auxSends = [...c.auxSends] as typeof c.auxSends;
                            auxSends[aIdx] = { ...auxSends[aIdx], level: lvl };
                            return { ...c, auxSends };
                          });
                        }}
                        className="flex-1 h-1.5 accent-amber-500 bg-zinc-800 rounded cursor-pointer"
                      />
                      <span className="text-[9px] font-mono tabular-nums text-zinc-300 w-9 text-right">
                        {formatDb(faderPosToDb(send.level))}
                      </span>
                    </div>
                  </div>
                );
              })}

              {/* 2 FX Sends */}
              {state.fxBuses.map((fx, fIdx) => {
                const send = ch.fxSends[fIdx];
                return (
                  <div
                    key={fx.id}
                    className="bg-[#120e1a] border border-purple-900/50 rounded px-2 py-1 flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <button
                        onClick={() => onSetSofTarget({ kind: 'fx', index: fIdx })}
                        className="text-[10px] font-bold text-purple-300 hover:underline cursor-pointer truncate"
                      >
                        {fx.name}
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() =>
                            onUpdateChannel(chIdx, (c) => {
                              const fxSends = [...c.fxSends] as typeof c.fxSends;
                              fxSends[fIdx] = { ...fxSends[fIdx], preFader: !fxSends[fIdx].preFader };
                              return { ...c, fxSends };
                            })
                          }
                          className={`px-1.5 py-0.5 rounded text-[8px] font-bold cursor-pointer ${
                            send.preFader
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-purple-500/25 text-purple-200'
                          }`}
                        >
                          {send.preFader ? 'PRE' : 'POST'}
                        </button>
                        <button
                          onClick={() =>
                            onUpdateChannel(chIdx, (c) => {
                              const fxSends = [...c.fxSends] as typeof c.fxSends;
                              fxSends[fIdx] = { ...fxSends[fIdx], enabled: !fxSends[fIdx].enabled };
                              return { ...c, fxSends };
                            })
                          }
                          className={`px-1.5 py-0.5 rounded text-[8px] font-bold cursor-pointer ${
                            send.enabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-zinc-800 text-zinc-500'
                          }`}
                        >
                          ON
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={send.level}
                        onDoubleClick={() =>
                          onUpdateChannel(chIdx, (c) => {
                            const fxSends = [...c.fxSends] as typeof c.fxSends;
                            fxSends[fIdx] = { ...fxSends[fIdx], level: 0 };
                            return { ...c, fxSends };
                          })
                        }
                        onChange={(e) => {
                          const lvl = parseFloat(e.target.value);
                          onUpdateChannel(chIdx, (c) => {
                            const fxSends = [...c.fxSends] as typeof c.fxSends;
                            fxSends[fIdx] = { ...fxSends[fIdx], level: lvl };
                            return { ...c, fxSends };
                          });
                        }}
                        className="flex-1 h-1.5 rounded cursor-pointer"
                        style={{ accentColor: '#a855f7' }}
                      />
                      <span className="text-[9px] font-mono tabular-nums text-zinc-300 w-9 text-right">
                        {formatDb(faderPosToDb(send.level))}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== 2. AUX / MONITOR BUS STRIP (WITH PEQ + 15-BAND GEQ!) ====================
  if (selectedTarget.kind === 'aux') {
    const idx = selectedTarget.index;
    const aux = state.auxes[idx];

    return (
      <div className="flex-1 flex flex-col p-2.5 gap-2 overflow-y-auto min-h-0">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#1d1710] border border-amber-500/35">
          <div className="flex items-center gap-2.5">
            <span className="px-2 py-0.5 rounded text-xs font-bold font-mono bg-amber-500 text-zinc-950">
              AUX {idx + 1}
            </span>
            <input
              value={aux.name}
              onChange={(e) => onUpdateAux(idx, (a) => ({ ...a, name: e.target.value }))}
              className="bg-transparent text-sm font-bold text-amber-100 border-b border-transparent hover:border-amber-500/50 focus:border-amber-400 outline-none w-36"
            />
            <span className="text-[11px] text-amber-300/75 hidden md:inline">
              Bus de Envío / Monitor de Escenario — Ecualización de Envío (PEQ + GEQ 15 Bandas)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => onSetSofTarget({ kind: 'aux', index: idx })}
              className="flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Sends on Faders
            </button>
            <button
              onClick={() => onUpdateAux(idx, (a) => ({ ...a, solo: !a.solo }))}
              className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                aux.solo
                  ? 'bg-yellow-400 text-zinc-950 shadow-[0_0_10px_rgba(250,204,21,0.5)]'
                  : 'bg-zinc-900 text-yellow-300 border border-yellow-500/40 hover:bg-yellow-500/15'
              }`}
            >
              <Headphones className="w-3.5 h-3.5" />
              {aux.solo ? 'Escuchando Monitor (AFL)' : 'Escuchar Envío (AFL)'}
            </button>
          </div>
        </div>

        <div className="flex-1 grid grid-cols-1 md:grid-cols-12 gap-2 min-h-0">
          <div className="md:col-span-4 lg:col-span-3 flex flex-col">
            {renderCompressorCard(
              'Limitador / Compresor Aux',
              aux.compressor,
              (compressor) => onUpdateAux(idx, (a) => ({ ...a, compressor })),
              () => consoleAudioEngine.meters.auxes[idx].compGrDb
            )}
          </div>

          <div className="md:col-span-8 lg:col-span-9 console-panel rounded-lg p-2.5 flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setBusEqTab('geq')}
                className={`px-3 py-1 rounded text-xs font-bold cursor-pointer ${
                  busEqTab === 'geq'
                    ? 'bg-amber-500 text-zinc-950'
                    : 'bg-zinc-800 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                EQ Gráfico 15 Bandas (GEQ Monitor)
              </button>
              <button
                onClick={() => setBusEqTab('peq')}
                className={`px-3 py-1 rounded text-xs font-bold cursor-pointer ${
                  busEqTab === 'peq'
                    ? 'bg-amber-500 text-zinc-950'
                    : 'bg-zinc-800 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                EQ Paramétrica 4 Bandas + RTA
              </button>
            </div>

            <div className="flex-1 min-h-0">
              {busEqTab === 'geq' ? (
                <GraphicEqPanel
                  title={`EQ Gráfico de Salida — ${aux.name}`}
                  geq={aux.geq}
                  accentColor="#f59e0b"
                  onChange={(geq) => onUpdateAux(idx, (a) => ({ ...a, geq }))}
                />
              ) : (
                renderParametricEqControls(
                  aux.eq,
                  (eq) => onUpdateAux(idx, (a) => ({ ...a, eq })),
                  '#f59e0b',
                  false,
                  20,
                  aux.geq
                )
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== 3. SUBGROUP STRIP ====================
  if (selectedTarget.kind === 'subgroup') {
    const idx = selectedTarget.index;
    const sub = state.subgroups[idx];
    const assignedChannels = state.channels.filter((c) => c.routing.subgroups[idx]);

    return (
      <div className="flex-1 flex flex-col p-2.5 gap-2 overflow-y-auto min-h-0">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#101c24] border border-cyan-500/35">
          <div className="flex items-center gap-2.5">
            <span className="px-2 py-0.5 rounded text-xs font-bold font-mono bg-cyan-400 text-zinc-950">
              SUB {idx + 1}
            </span>
            <input
              value={sub.name}
              onChange={(e) => onUpdateSubgroup(idx, (s) => ({ ...s, name: e.target.value }))}
              className="bg-transparent text-sm font-bold text-cyan-100 border-b border-transparent hover:border-cyan-500/50 focus:border-cyan-400 outline-none w-36"
            />
            <div className="flex items-center gap-1 flex-wrap">
              <span className="text-[10px] text-zinc-400">Canales recibidos:</span>
              {assignedChannels.length === 0 ? (
                <span className="text-[10px] italic text-zinc-500">Ninguno asignado aún</span>
              ) : (
                assignedChannels.map((c) => (
                  <span
                    key={c.id}
                    className="px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-[10px] font-mono text-cyan-200"
                  >
                    CH{c.id + 1} {c.name}
                  </span>
                ))
              )}
            </div>
          </div>

          <button
            onClick={() => onUpdateSubgroup(idx, (s) => ({ ...s, routingLr: !s.routingLr }))}
            className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
              sub.routingLr
                ? 'bg-red-500/25 text-red-200 border border-red-500/50'
                : 'bg-zinc-800 text-zinc-500'
            }`}
          >
            <ArrowRight className="w-3.5 h-3.5" />
            {sub.routingLr ? 'Asignado a MAIN LR' : 'Desconectado de MAIN LR'}
          </button>
        </div>

        <div className="flex-1 grid grid-cols-1 md:grid-cols-12 gap-2 min-h-0">
          <div className="md:col-span-4 flex flex-col">
            {renderCompressorCard(
              `Compresor de Subgrupo (${sub.name})`,
              sub.compressor,
              (compressor) => onUpdateSubgroup(idx, (s) => ({ ...s, compressor })),
              () => consoleAudioEngine.meters.subgroups[idx].compGrDb
            )}
          </div>
          <div className="md:col-span-8 console-panel rounded-lg p-2.5 flex flex-col">
            {renderParametricEqControls(
              sub.eq,
              (eq) => onUpdateSubgroup(idx, (s) => ({ ...s, eq })),
              '#06b6d4'
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==================== 4. FX BUS STRIP (REVERB & DELAY) ====================
  if (selectedTarget.kind === 'fx') {
    const idx = selectedTarget.index;
    const fx = state.fxBuses[idx];

    const handleTapTempo = () => {
      const now = performance.now();
      const prev = tapTimesRef.current.filter((t) => now - t < 2000);
      prev.push(now);
      tapTimesRef.current = prev.slice(-4);
      if (prev.length >= 2) {
        const diffs = prev.slice(1).map((t, i) => t - prev[i]);
        const avg = diffs.reduce((a, b) => a + b, 0) / diffs.length;
        const clamped = Math.max(40, Math.min(1000, Math.round(avg)));
        onUpdateFx(idx, (f) => ({
          ...f,
          delay: f.delay ? { ...f.delay, timeMs: clamped } : undefined,
        }));
      }
    };

    return (
      <div className="flex-1 flex flex-col p-2.5 gap-2 overflow-y-auto min-h-0">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#1a1124] border border-purple-500/35">
          <div className="flex items-center gap-2.5">
            <span className="px-2 py-0.5 rounded text-xs font-bold font-mono bg-purple-500 text-white">
              FX {idx + 1}
            </span>
            <span className="text-sm font-bold text-purple-100">{fx.name}</span>
            <span className="text-[11px] text-purple-300/75">
              {fx.type === 'reverb'
                ? 'Motor de Convolución Estéreo + EQ de Retorno'
                : 'Delay Estéreo / Ping-Pong + Filtros + EQ de Retorno'}
            </span>
          </div>
          <button
            onClick={() => onSetSofTarget({ kind: 'fx', index: idx })}
            className="flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold bg-purple-500/20 hover:bg-purple-500/30 text-purple-200 border border-purple-500/40 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Sends on Faders (FX {idx + 1})
          </button>
        </div>

        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-2 min-h-0">
          {/* FX Engine Parameters */}
          <div className="lg:col-span-4 console-panel rounded-lg p-3 flex flex-col justify-between gap-3">
            {fx.type === 'reverb' && fx.reverb ? (
              <>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-purple-200 uppercase">
                    <Sparkles className="w-4 h-4 text-purple-400" /> Parámetros Reverb
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['hall', 'plate', 'room'] as const).map((preset) => (
                    <button
                      key={preset}
                      onClick={() =>
                        onUpdateFx(idx, (f) => ({
                          ...f,
                          reverb: f.reverb ? { ...f.reverb, preset } : undefined,
                        }))
                      }
                      className={`py-1.5 rounded text-xs font-bold uppercase cursor-pointer border ${
                        fx.reverb?.preset === preset
                          ? 'bg-purple-500 text-white border-purple-400'
                          : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-around py-2">
                  <Knob
                    label="DECAY"
                    value={fx.reverb.decay}
                    min={0.4}
                    max={6.0}
                    defaultValue={2.2}
                    color="#a855f7"
                    size={48}
                    formatValue={(v) => `${v.toFixed(1)} s`}
                    onChange={(v) =>
                      onUpdateFx(idx, (f) => ({
                        ...f,
                        reverb: f.reverb ? { ...f.reverb, decay: v } : undefined,
                      }))
                    }
                  />
                  <Knob
                    label="PRE-DLY"
                    value={fx.reverb.preDelay}
                    min={0}
                    max={120}
                    defaultValue={25}
                    color="#c084fc"
                    size={48}
                    formatValue={(v) => `${Math.round(v)} ms`}
                    onChange={(v) =>
                      onUpdateFx(idx, (f) => ({
                        ...f,
                        reverb: f.reverb ? { ...f.reverb, preDelay: v } : undefined,
                      }))
                    }
                  />
                  <Knob
                    label="DAMPING"
                    value={fx.reverb.damping}
                    min={1000}
                    max={16000}
                    logarithmic
                    defaultValue={5500}
                    color="#a855f7"
                    size={48}
                    formatValue={formatFreq}
                    onChange={(v) =>
                      onUpdateFx(idx, (f) => ({
                        ...f,
                        reverb: f.reverb ? { ...f.reverb, damping: v } : undefined,
                      }))
                    }
                  />
                </div>
                <p className="text-[10px] text-zinc-400 bg-zinc-900/80 p-2 rounded border border-zinc-800">
                  Tip de directo: aplica un recorte de graves en el EQ de retorno (abajo a la derecha) para evitar que la cola de reverb ensucie el bombo y el bajo.
                </p>
              </>
            ) : fx.delay ? (
              <>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-purple-200 uppercase">
                    <Waves className="w-4 h-4 text-purple-400" /> Parámetros Delay
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={handleTapTempo}
                      className="px-2.5 py-1 rounded bg-purple-500/25 hover:bg-purple-500/40 text-purple-200 border border-purple-500/40 text-[10px] font-bold cursor-pointer active:scale-95"
                    >
                      TAP TEMPO
                    </button>
                    <button
                      onClick={() =>
                        onUpdateFx(idx, (f) => ({
                          ...f,
                          delay: f.delay ? { ...f.delay, pingPong: !f.delay.pingPong } : undefined,
                        }))
                      }
                      className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer ${
                        fx.delay.pingPong
                          ? 'bg-purple-500 text-white'
                          : 'bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      {fx.delay.pingPong ? 'PING-PONG' : 'STEREO'}
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 place-items-center py-2">
                  <Knob
                    label="TIME"
                    value={fx.delay.timeMs}
                    min={40}
                    max={1000}
                    defaultValue={268}
                    color="#c084fc"
                    size={46}
                    formatValue={(v) => `${Math.round(v)} ms`}
                    onChange={(v) =>
                      onUpdateFx(idx, (f) => ({
                        ...f,
                        delay: f.delay ? { ...f.delay, timeMs: v } : undefined,
                      }))
                    }
                  />
                  <Knob
                    label="FEEDBACK"
                    value={fx.delay.feedback}
                    min={0}
                    max={0.85}
                    defaultValue={0.36}
                    color="#a855f7"
                    size={46}
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    onChange={(v) =>
                      onUpdateFx(idx, (f) => ({
                        ...f,
                        delay: f.delay ? { ...f.delay, feedback: v } : undefined,
                      }))
                    }
                  />
                  <Knob
                    label="LOW CUT"
                    value={fx.delay.lowCut}
                    min={20}
                    max={1000}
                    logarithmic
                    defaultValue={250}
                    color="#a855f7"
                    size={42}
                    formatValue={formatFreq}
                    onChange={(v) =>
                      onUpdateFx(idx, (f) => ({
                        ...f,
                        delay: f.delay ? { ...f.delay, lowCut: v } : undefined,
                      }))
                    }
                  />
                  <Knob
                    label="HIGH CUT"
                    value={fx.delay.highCut}
                    min={800}
                    max={16000}
                    logarithmic
                    defaultValue={4200}
                    color="#a855f7"
                    size={42}
                    formatValue={formatFreq}
                    onChange={(v) =>
                      onUpdateFx(idx, (f) => ({
                        ...f,
                        delay: f.delay ? { ...f.delay, highCut: v } : undefined,
                      }))
                    }
                  />
                </div>
              </>
            ) : null}
          </div>

          <div className="lg:col-span-8 console-panel rounded-lg p-2.5 flex flex-col">
            {renderParametricEqControls(
              fx.eq,
              (eq) => onUpdateFx(idx, (f) => ({ ...f, eq })),
              '#a855f7'
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==================== 5. MASTER LR STRIP ====================
  return (
    <div className="flex-1 flex flex-col p-2.5 gap-2 overflow-y-auto min-h-0">
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#201216] border border-red-500/35">
        <div className="flex items-center gap-2.5">
          <span className="px-2 py-0.5 rounded text-xs font-bold font-mono bg-red-500 text-white">
            MAIN LR
          </span>
          <span className="text-sm font-bold text-red-100">Bus Master de PA</span>
          <span className="text-[11px] text-red-300/75 hidden md:inline">
            Ecualización de Sistema (PEQ + GEQ 15 Bandas) y Compresor/Limitador Master
          </span>
        </div>
      </div>

      <div className="flex-1 grid grid-cols-1 md:grid-cols-12 gap-2 min-h-0">
        <div className="md:col-span-4 lg:col-span-3 flex flex-col">
          {renderCompressorCard(
            'Master Bus Comp / Lim',
            state.master.compressor,
            (compressor) => onUpdateMaster((m) => ({ ...m, compressor })),
            () => consoleAudioEngine.meters.master.compGrDb
          )}
        </div>

        <div className="md:col-span-8 lg:col-span-9 console-panel rounded-lg p-2.5 flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setBusEqTab('peq')}
              className={`px-3 py-1 rounded text-xs font-bold cursor-pointer ${
                busEqTab === 'peq'
                  ? 'bg-red-500 text-white'
                  : 'bg-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Master EQ Paramétrica + RTA
            </button>
            <button
              onClick={() => setBusEqTab('geq')}
              className={`px-3 py-1 rounded text-xs font-bold cursor-pointer ${
                busEqTab === 'geq'
                  ? 'bg-red-500 text-white'
                  : 'bg-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Master EQ Gráfico 15 Bandas (PA)
            </button>
          </div>
          <div className="flex-1 min-h-0">
            {busEqTab === 'peq' ? (
              renderParametricEqControls(
                state.master.eq,
                (eq) => onUpdateMaster((m) => ({ ...m, eq })),
                '#ef4444',
                false,
                20,
                state.master.geq
              )
            ) : (
              <GraphicEqPanel
                title="EQ Gráfico de PA — MAIN LR"
                geq={state.master.geq}
                accentColor="#ef4444"
                onChange={(geq) => onUpdateMaster((m) => ({ ...m, geq }))}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
