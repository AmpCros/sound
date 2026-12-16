import React, { useState } from 'react';
import { Upload, Headphones, Volume2, X } from 'lucide-react';
import {
  ConsoleState,
  SelectedTarget,
  SendsOnFadersTarget,
} from '../types/console';
import { consoleAudioEngine } from '../audio/ConsoleAudioEngine';
import { dbToFaderPos } from '../audio/dspMath';
import { Fader } from './Fader';
import { MeterBar } from './MeterBar';

export type FaderBankLayer = 'ch1-8' | 'ch9-16' | 'ch1-16' | 'buses';

interface FaderBankProps {
  state: ConsoleState;
  selectedTarget: SelectedTarget;
  sofTarget: SendsOnFadersTarget;
  activeLayer: FaderBankLayer;
  onChangeLayer: (layer: FaderBankLayer) => void;
  onSelectTarget: (target: SelectedTarget) => void;
  onSetSofTarget: (target: SendsOnFadersTarget) => void;
  onUpdateChannel: (index: number, updater: (ch: ConsoleState['channels'][number]) => ConsoleState['channels'][number]) => void;
  onUpdateSubgroup: (index: number, updater: (s: ConsoleState['subgroups'][number]) => ConsoleState['subgroups'][number]) => void;
  onUpdateAux: (index: number, updater: (a: ConsoleState['auxes'][number]) => ConsoleState['auxes'][number]) => void;
  onUpdateFx: (index: number, updater: (f: ConsoleState['fxBuses'][number]) => ConsoleState['fxBuses'][number]) => void;
  onUpdateMaster: (updater: (m: ConsoleState['master']) => ConsoleState['master']) => void;
  onUploadFileToChannel: (channelIndex: number, file: File) => void;
}

export const FaderBank: React.FC<FaderBankProps> = ({
  state,
  selectedTarget,
  sofTarget,
  activeLayer,
  onChangeLayer,
  onSelectTarget,
  onSetSofTarget,
  onUpdateChannel,
  onUpdateSubgroup,
  onUpdateAux,
  onUpdateFx,
  onUpdateMaster,
  onUploadFileToChannel,
}) => {
  const [dragOverCh, setDragOverCh] = useState<number | null>(null);
  const [editingChName, setEditingChName] = useState<number | null>(null);

  const visibleChannelIndices =
    activeLayer === 'ch1-8'
      ? [0, 1, 2, 3, 4, 5, 6, 7]
      : activeLayer === 'ch9-16'
      ? [8, 9, 10, 11, 12, 13, 14, 15]
      : activeLayer === 'ch1-16'
      ? Array.from({ length: 16 }, (_, i) => i)
      : [];

  const isSelected = (t: SelectedTarget) => {
    if (selectedTarget.kind !== t.kind) return false;
    if (t.kind === 'master') return true;
    return 'index' in selectedTarget && 'index' in t && selectedTarget.index === t.index;
  };

  const sofLabel =
    sofTarget?.kind === 'aux'
      ? `${state.auxes[sofTarget.index].name} (Envío Monitor)`
      : sofTarget?.kind === 'fx'
      ? `${state.fxBuses[sofTarget.index].name} (Envío FX)`
      : null;

  return (
    <section className="flex flex-col bg-[#0e1117] border-t border-zinc-800/90 shrink-0 select-none">
      {/* Bank Selector + Sends on Faders Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-[#131720] border-b border-zinc-800">
        {/* Layer Tabs */}
        <div className="flex items-center gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mr-1">
            Banco:
          </span>
          {(
            [
              ['ch1-8', 'CH 1–8'],
              ['ch9-16', 'CH 9–16'],
              ['ch1-16', 'CH 1–16'],
              ['buses', 'SUB / AUX / FX'],
            ] as [FaderBankLayer, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => {
                onChangeLayer(id);
                if (id === 'buses' && sofTarget) onSetSofTarget(null);
              }}
              className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-all cursor-pointer ${
                activeLayer === id
                  ? id === 'buses'
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                    : 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                  : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200 border border-zinc-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Sends on Faders (SOF) Quick Strip */}
        <div className="flex items-center gap-1 flex-wrap">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mr-1">
            Sends on Faders:
          </span>
          <button
            onClick={() => onSetSofTarget(null)}
            className={`px-2 py-1 rounded text-[10px] font-bold transition-colors cursor-pointer ${
              sofTarget === null
                ? 'bg-zinc-200 text-zinc-950'
                : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200 border border-zinc-800'
            }`}
          >
            MAIN LR
          </button>

          {state.auxes.map((aux, idx) => {
            const active = sofTarget?.kind === 'aux' && sofTarget.index === idx;
            return (
              <button
                key={aux.id}
                onClick={() => {
                  if (active) {
                    onSetSofTarget(null);
                  } else {
                    if (activeLayer === 'buses') onChangeLayer('ch1-16');
                    onSetSofTarget({ kind: 'aux', index: idx });
                    onSelectTarget({ kind: 'aux', index: idx });
                  }
                }}
                className={`px-2 py-1 rounded text-[10px] font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-zinc-950 shadow-[0_0_10px_rgba(245,158,11,0.5)]'
                    : 'bg-zinc-900 text-amber-400/80 hover:bg-amber-500/15 border border-zinc-800'
                }`}
                title={`Controlar envíos a ${aux.name} directamente con los faders`}
              >
                AUX {idx + 1}
              </button>
            );
          })}

          {state.fxBuses.map((fx, idx) => {
            const active = sofTarget?.kind === 'fx' && sofTarget.index === idx;
            return (
              <button
                key={fx.id}
                onClick={() => {
                  if (active) {
                    onSetSofTarget(null);
                  } else {
                    if (activeLayer === 'buses') onChangeLayer('ch1-16');
                    onSetSofTarget({ kind: 'fx', index: idx });
                    onSelectTarget({ kind: 'fx', index: idx });
                  }
                }}
                className={`px-2 py-1 rounded text-[10px] font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-purple-500 text-white shadow-[0_0_10px_rgba(168,85,247,0.5)]'
                    : 'bg-zinc-900 text-purple-400/85 hover:bg-purple-500/15 border border-zinc-800'
                }`}
                title={`Controlar envíos a ${fx.name} directamente con los faders`}
              >
                FX {idx + 1}
              </button>
            );
          })}
        </div>
      </div>

      {/* SOF Active Banner */}
      {sofTarget && (
        <div
          className={`flex items-center justify-between px-4 py-1 text-[11px] font-semibold border-b ${
            sofTarget.kind === 'aux'
              ? 'bg-amber-500/15 border-amber-500/35 text-amber-200'
              : 'bg-purple-500/15 border-purple-500/35 text-purple-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-current opacity-60" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-current" />
            </span>
            <span className="truncate">
              MODO SENDS ON FADERS ACTIVO — Ajustando envíos hacia <strong>{sofLabel}</strong>
            </span>
            {sofTarget.kind === 'aux' && (
              <button
                onClick={() => {
                  const idx = sofTarget.index;
                  onUpdateAux(idx, (a) => ({ ...a, solo: !a.solo }));
                }}
                className={`ml-2 flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                  state.auxes[sofTarget.index].solo
                    ? 'bg-yellow-400 text-zinc-950'
                    : 'bg-zinc-900/80 text-amber-300 border border-amber-500/40 hover:bg-amber-500/20'
                }`}
                title="Escuchar este envío de monitor en tus auriculares (AFL Solo)"
              >
                <Headphones className="w-3 h-3" />
                {state.auxes[sofTarget.index].solo ? 'ESCUCHANDO MONITOR (AFL)' : 'ESCUCHAR ESTE AUX (AFL)'}
              </button>
            )}
          </div>
          <button
            onClick={() => onSetSofTarget(null)}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-950/60 hover:bg-zinc-950 text-zinc-200 text-[10px] cursor-pointer"
          >
            <X className="w-3 h-3" /> Salir (Esc)
          </button>
        </div>
      )}

      {/* Strips + Pinned Master */}
      <div className="flex items-stretch overflow-hidden min-w-0">
        {/* Scrollable Channel / Bus Strips */}
        <div className="flex-1 min-w-0 flex items-stretch overflow-x-auto divide-x divide-zinc-800/80 px-1 py-1.5">
          {activeLayer !== 'buses'
            ? visibleChannelIndices.map((chIdx) => {
                const ch = state.channels[chIdx];
                const selected = isSelected({ kind: 'channel', index: chIdx });
                const isDragOver = dragOverCh === chIdx;

                // Determine fader binding (Normal LR vs Sends on Faders)
                let faderVal = ch.fader;
                let faderTheme: 'default' | 'amber' | 'purple' = 'default';
                let faderResetTo = dbToFaderPos(0);
                let sofSendState = null;

                if (sofTarget?.kind === 'aux') {
                  sofSendState = ch.auxSends[sofTarget.index];
                  faderVal = sofSendState.level;
                  faderTheme = 'amber';
                  faderResetTo = 0;
                } else if (sofTarget?.kind === 'fx') {
                  sofSendState = ch.fxSends[sofTarget.index];
                  faderVal = sofSendState.level;
                  faderTheme = 'purple';
                  faderResetTo = 0;
                }

                const activeSubs = ch.routing.subgroups
                  .map((on, i) => (on ? `S${i + 1}` : null))
                  .filter(Boolean)
                  .join(' ');

                return (
                  <div
                    key={ch.id}
                    onClick={() => onSelectTarget({ kind: 'channel', index: chIdx })}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverCh(chIdx);
                    }}
                    onDragLeave={() => setDragOverCh(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverCh(null);
                      const file = e.dataTransfer.files?.[0];
                      if (file) onUploadFileToChannel(chIdx, file);
                    }}
                    className={`w-[92px] shrink-0 flex flex-col items-center px-1.5 py-1.5 rounded-sm transition-colors ${
                      isDragOver
                        ? 'bg-amber-500/20 ring-1 ring-amber-400'
                        : selected
                        ? 'bg-[#1a202d] ring-1 ring-inset ring-sky-500/60'
                        : 'bg-[#11151d] hover:bg-[#151a24]'
                    }`}
                  >
                    {/* Top Row: SEL + Audio Upload */}
                    <div className="w-full flex items-center justify-between gap-1 mb-1">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectTarget({ kind: 'channel', index: chIdx });
                        }}
                        className={`flex-1 py-0.5 rounded text-[9px] font-bold tracking-wider transition-colors cursor-pointer ${
                          selected
                            ? 'bg-sky-500 text-zinc-950 shadow-[0_0_8px_rgba(56,189,248,0.5)]'
                            : 'bg-zinc-800 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        SEL
                      </button>

                      <label
                        onClick={(e) => e.stopPropagation()}
                        className={`p-1 rounded cursor-pointer transition-colors ${
                          ch.hasAudio
                            ? 'bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/30'
                            : 'bg-zinc-800 text-zinc-400 hover:text-zinc-200'
                        }`}
                        title={
                          ch.trackName
                            ? `Pista: ${ch.trackName} (clic o arrastra audio para cambiar)`
                            : 'Cargar pista de audio (WAV/MP3/FLAC) o arrastra aquí'
                        }
                      >
                        <Upload className="w-3 h-3" />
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

                    {/* Mini DSP & Routing status LEDs */}
                    <div className="w-full flex items-center justify-center gap-0.5 mb-1">
                      <span
                        className={`px-1 rounded text-[8px] font-mono ${
                          ch.hpfEnabled ? 'bg-sky-500/25 text-sky-300' : 'bg-zinc-900 text-zinc-600'
                        }`}
                      >
                        HP
                      </span>
                      <span
                        className={`px-1 rounded text-[8px] font-mono ${
                          ch.gate.enabled ? 'bg-emerald-500/25 text-emerald-300' : 'bg-zinc-900 text-zinc-600'
                        }`}
                      >
                        G
                      </span>
                      <span
                        className={`px-1 rounded text-[8px] font-mono ${
                          ch.compressor.enabled ? 'bg-amber-500/25 text-amber-300' : 'bg-zinc-900 text-zinc-600'
                        }`}
                      >
                        C
                      </span>
                      <span
                        className={`px-1 rounded text-[8px] font-mono ${
                          ch.eq.enabled && ch.eq.bands.some((b) => Math.abs(b.gain) > 0.1)
                            ? 'bg-purple-500/25 text-purple-300'
                            : 'bg-zinc-900 text-zinc-600'
                        }`}
                      >
                        EQ
                      </span>
                    </div>

                    {/* Pan OR Pre/Post Send toggle in SOF mode */}
                    {sofTarget && sofSendState ? (
                      <div className="w-full flex items-center justify-between gap-1 mb-1.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() =>
                            onUpdateChannel(chIdx, (c) => {
                              if (sofTarget.kind === 'aux') {
                                const auxSends = [...c.auxSends] as typeof c.auxSends;
                                auxSends[sofTarget.index] = {
                                  ...auxSends[sofTarget.index],
                                  preFader: !auxSends[sofTarget.index].preFader,
                                };
                                return { ...c, auxSends };
                              } else {
                                const fxSends = [...c.fxSends] as typeof c.fxSends;
                                fxSends[sofTarget.index] = {
                                  ...fxSends[sofTarget.index],
                                  preFader: !fxSends[sofTarget.index].preFader,
                                };
                                return { ...c, fxSends };
                              }
                            })
                          }
                          className={`flex-1 py-0.5 rounded text-[9px] font-bold cursor-pointer ${
                            sofSendState.preFader
                              ? 'bg-amber-500/25 text-amber-300 border border-amber-500/40'
                              : 'bg-purple-500/25 text-purple-300 border border-purple-500/40'
                          }`}
                          title="Alternar envío PRE-Fader / POST-Fader"
                        >
                          {sofSendState.preFader ? 'PRE' : 'POST'}
                        </button>
                        <button
                          onClick={() =>
                            onUpdateChannel(chIdx, (c) => {
                              if (sofTarget.kind === 'aux') {
                                const auxSends = [...c.auxSends] as typeof c.auxSends;
                                auxSends[sofTarget.index] = {
                                  ...auxSends[sofTarget.index],
                                  enabled: !auxSends[sofTarget.index].enabled,
                                };
                                return { ...c, auxSends };
                              } else {
                                const fxSends = [...c.fxSends] as typeof c.fxSends;
                                fxSends[sofTarget.index] = {
                                  ...fxSends[sofTarget.index],
                                  enabled: !fxSends[sofTarget.index].enabled,
                                };
                                return { ...c, fxSends };
                              }
                            })
                          }
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold cursor-pointer ${
                            sofSendState.enabled
                              ? 'bg-emerald-500/25 text-emerald-300'
                              : 'bg-zinc-800 text-zinc-500'
                          }`}
                        >
                          ON
                        </button>
                      </div>
                    ) : (
                      <div className="w-full mb-1 px-0.5" onClick={(e) => e.stopPropagation()}>
                        <div className="flex justify-between text-[8px] font-mono text-zinc-500 leading-none mb-0.5">
                          <span>L</span>
                          <span className="text-zinc-300">
                            {Math.abs(ch.pan) < 0.03
                              ? 'C'
                              : ch.pan < 0
                              ? `L${Math.round(-ch.pan * 100)}`
                              : `R${Math.round(ch.pan * 100)}`}
                          </span>
                          <span>R</span>
                        </div>
                        <input
                          type="range"
                          min={-1}
                          max={1}
                          step={0.02}
                          value={ch.pan}
                          onDoubleClick={() => onUpdateChannel(chIdx, (c) => ({ ...c, pan: 0 }))}
                          onChange={(e) =>
                            onUpdateChannel(chIdx, (c) => ({ ...c, pan: parseFloat(e.target.value) }))
                          }
                          className="w-full h-1 accent-sky-400 bg-zinc-800 rounded cursor-pointer"
                        />
                      </div>
                    )}

                    {/* SOLO & MUTE */}
                    <div className="w-full grid grid-cols-2 gap-1 mb-1.5" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => onUpdateChannel(chIdx, (c) => ({ ...c, solo: !c.solo }))}
                        className={`py-1 rounded text-[9px] font-bold tracking-wide transition-all cursor-pointer ${
                          ch.solo
                            ? 'bg-yellow-400 text-zinc-950 shadow-[0_0_8px_rgba(250,204,21,0.55)]'
                            : 'bg-zinc-800/90 text-zinc-400 hover:text-yellow-300'
                        }`}
                      >
                        SOLO
                      </button>
                      <button
                        onClick={() => onUpdateChannel(chIdx, (c) => ({ ...c, mute: !c.mute }))}
                        className={`py-1 rounded text-[9px] font-bold tracking-wide transition-all cursor-pointer ${
                          ch.mute
                            ? 'bg-red-600 text-white shadow-[0_0_8px_rgba(239,68,68,0.55)]'
                            : 'bg-zinc-800/90 text-zinc-400 hover:text-red-300'
                        }`}
                      >
                        MUTE
                      </button>
                    </div>

                    {/* Fader + Live LED Meter */}
                    <div className="flex items-start gap-1" onClick={(e) => e.stopPropagation()}>
                      <Fader
                        value={faderVal}
                        theme={faderTheme}
                        height={150}
                        doubleClickResetTo={faderResetTo}
                        showScale={true}
                        onChange={(v) =>
                          onUpdateChannel(chIdx, (c) => {
                            if (sofTarget?.kind === 'aux') {
                              const auxSends = [...c.auxSends] as typeof c.auxSends;
                              auxSends[sofTarget.index] = { ...auxSends[sofTarget.index], level: v };
                              return { ...c, auxSends };
                            }
                            if (sofTarget?.kind === 'fx') {
                              const fxSends = [...c.fxSends] as typeof c.fxSends;
                              fxSends[sofTarget.index] = { ...fxSends[sofTarget.index], level: v };
                              return { ...c, fxSends };
                            }
                            return { ...c, fader: v };
                          })
                        }
                      />
                      <div className="flex gap-0.5 pt-0.5">
                        <MeterBar
                          width={7}
                          height={146}
                          getLevelDb={() => consoleAudioEngine.meters.channels[chIdx].postFaderDb}
                        />
                        <MeterBar
                          width={4}
                          height={146}
                          mode="gr"
                          maxGrDb={24}
                          getLevelDb={() =>
                            Math.min(
                              consoleAudioEngine.meters.channels[chIdx].compGrDb,
                              consoleAudioEngine.meters.channels[chIdx].gateGrDb
                            )
                          }
                        />
                      </div>
                    </div>

                    {/* Routing summary badge */}
                    <div className="w-full flex items-center justify-center gap-1 mt-1 text-[8px] font-mono">
                      <span className={ch.routing.lr ? 'text-sky-400' : 'text-zinc-600'}>LR</span>
                      {activeSubs && <span className="text-cyan-400">{activeSubs}</span>}
                    </div>

                    {/* Colored LCD Scribble Strip */}
                    <div
                      className="w-full mt-1 rounded px-1 py-1 text-center border border-black/50 overflow-hidden"
                      style={{
                        backgroundColor: `${ch.color}22`,
                        borderTop: `2px solid ${ch.color}`,
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setEditingChName(chIdx);
                      }}
                      title="Doble clic para renombrar canal"
                    >
                      <div className="text-[8px] font-mono text-zinc-400 leading-none">
                        CH {String(chIdx + 1).padStart(2, '0')}
                        {ch.hasAudio ? ' ●' : ''}
                      </div>
                      {editingChName === chIdx ? (
                        <input
                          autoFocus
                          defaultValue={ch.name}
                          onClick={(e) => e.stopPropagation()}
                          onBlur={(e) => {
                            const next = e.target.value.trim();
                            if (next) onUpdateChannel(chIdx, (c) => ({ ...c, name: next }));
                            setEditingChName(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                            if (e.key === 'Escape') setEditingChName(null);
                          }}
                          className="w-full bg-zinc-950 text-[10px] font-semibold text-white text-center rounded outline-none px-0.5 mt-0.5"
                        />
                      ) : (
                        <div className="text-[10px] font-semibold text-zinc-100 truncate leading-tight mt-0.5">
                          {ch.name}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            : /* ==================== BUSES LAYER (4 SUBS + 4 AUXES + 2 FX) ==================== */
              <>
                {state.subgroups.map((sub, idx) => {
                  const selected = isSelected({ kind: 'subgroup', index: idx });
                  return (
                    <div
                      key={`sub-${sub.id}`}
                      onClick={() => onSelectTarget({ kind: 'subgroup', index: idx })}
                      className={`w-[100px] shrink-0 flex flex-col items-center px-1.5 py-1.5 rounded-sm transition-colors ${
                        selected
                          ? 'bg-[#13222d] ring-1 ring-inset ring-cyan-400/70'
                          : 'bg-[#10161e] hover:bg-[#141d28]'
                      }`}
                    >
                      <button
                        className={`w-full py-0.5 rounded text-[9px] font-bold mb-1 cursor-pointer ${
                          selected ? 'bg-cyan-400 text-zinc-950' : 'bg-zinc-800 text-cyan-300'
                        }`}
                      >
                        SEL SUB {idx + 1}
                      </button>
                      <div className="w-full flex justify-center gap-1 mb-1">
                        <span className={`px-1 rounded text-[8px] font-mono ${sub.compressor.enabled ? 'bg-amber-500/25 text-amber-300' : 'bg-zinc-900 text-zinc-600'}`}>
                          COMP
                        </span>
                        <span className={`px-1 rounded text-[8px] font-mono ${sub.routingLr ? 'bg-sky-500/25 text-sky-300' : 'bg-zinc-900 text-zinc-600'}`}>
                          →LR
                        </span>
                      </div>
                      <div className="w-full grid grid-cols-2 gap-1 mb-1.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => onUpdateSubgroup(idx, (s) => ({ ...s, solo: !s.solo }))}
                          className={`py-1 rounded text-[9px] font-bold cursor-pointer ${
                            sub.solo ? 'bg-yellow-400 text-zinc-950' : 'bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          SOLO
                        </button>
                        <button
                          onClick={() => onUpdateSubgroup(idx, (s) => ({ ...s, mute: !s.mute }))}
                          className={`py-1 rounded text-[9px] font-bold cursor-pointer ${
                            sub.mute ? 'bg-red-600 text-white' : 'bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          MUTE
                        </button>
                      </div>
                      <div className="flex items-start gap-1" onClick={(e) => e.stopPropagation()}>
                        <Fader
                          value={sub.fader}
                          theme="cyan"
                          height={155}
                          onChange={(v) => onUpdateSubgroup(idx, (s) => ({ ...s, fader: v }))}
                        />
                        <MeterBar
                          width={10}
                          height={151}
                          getLevelDb={() => consoleAudioEngine.meters.subgroups[idx].leftDb}
                          getRightLevelDb={() => consoleAudioEngine.meters.subgroups[idx].rightDb}
                        />
                      </div>
                      <div
                        className="w-full mt-2 rounded px-1 py-1 text-center"
                        style={{ backgroundColor: `${sub.color}22`, borderTop: `2px solid ${sub.color}` }}
                      >
                        <div className="text-[8px] font-mono text-cyan-300">SUBGROUP</div>
                        <div className="text-[10px] font-semibold text-zinc-100 truncate">{sub.name}</div>
                      </div>
                    </div>
                  );
                })}

                {state.auxes.map((aux, idx) => {
                  const selected = isSelected({ kind: 'aux', index: idx });
                  return (
                    <div
                      key={`aux-${aux.id}`}
                      onClick={() => onSelectTarget({ kind: 'aux', index: idx })}
                      className={`w-[100px] shrink-0 flex flex-col items-center px-1.5 py-1.5 rounded-sm transition-colors ${
                        selected
                          ? 'bg-[#261e12] ring-1 ring-inset ring-amber-400/70'
                          : 'bg-[#161410] hover:bg-[#1e1a13]'
                      }`}
                    >
                      <button
                        className={`w-full py-0.5 rounded text-[9px] font-bold mb-1 cursor-pointer ${
                          selected ? 'bg-amber-400 text-zinc-950' : 'bg-zinc-800 text-amber-300'
                        }`}
                      >
                        SEL AUX {idx + 1}
                      </button>
                      <div className="w-full flex justify-center gap-1 mb-1">
                        <span className={`px-1 rounded text-[8px] font-mono ${aux.geq.enabled ? 'bg-amber-500/30 text-amber-200' : 'bg-zinc-900 text-zinc-600'}`}>
                          GEQ
                        </span>
                        <span className={`px-1 rounded text-[8px] font-mono ${aux.compressor.enabled ? 'bg-orange-500/30 text-orange-200' : 'bg-zinc-900 text-zinc-600'}`}>
                          LIM
                        </span>
                      </div>
                      <div className="w-full grid grid-cols-2 gap-1 mb-1.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => onUpdateAux(idx, (a) => ({ ...a, solo: !a.solo }))}
                          className={`py-1 rounded text-[9px] font-bold cursor-pointer ${
                            aux.solo ? 'bg-yellow-400 text-zinc-950' : 'bg-zinc-800 text-amber-300/80'
                          }`}
                          title="Escuchar este envío de monitor en auriculares (AFL)"
                        >
                          AFL
                        </button>
                        <button
                          onClick={() => onUpdateAux(idx, (a) => ({ ...a, mute: !a.mute }))}
                          className={`py-1 rounded text-[9px] font-bold cursor-pointer ${
                            aux.mute ? 'bg-red-600 text-white' : 'bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          MUTE
                        </button>
                      </div>
                      <div className="flex items-start gap-1" onClick={(e) => e.stopPropagation()}>
                        <Fader
                          value={aux.fader}
                          theme="amber"
                          height={155}
                          onChange={(v) => onUpdateAux(idx, (a) => ({ ...a, fader: v }))}
                        />
                        <MeterBar
                          width={10}
                          height={151}
                          getLevelDb={() => consoleAudioEngine.meters.auxes[idx].leftDb}
                          getRightLevelDb={() => consoleAudioEngine.meters.auxes[idx].rightDb}
                        />
                      </div>
                      <div
                        className="w-full mt-2 rounded px-1 py-1 text-center"
                        style={{ backgroundColor: `${aux.color}22`, borderTop: `2px solid ${aux.color}` }}
                      >
                        <div className="text-[8px] font-mono text-amber-300">MONITOR OUT</div>
                        <div className="text-[10px] font-semibold text-zinc-100 truncate">{aux.name}</div>
                      </div>
                    </div>
                  );
                })}

                {state.fxBuses.map((fx, idx) => {
                  const selected = isSelected({ kind: 'fx', index: idx });
                  return (
                    <div
                      key={`fx-${fx.id}`}
                      onClick={() => onSelectTarget({ kind: 'fx', index: idx })}
                      className={`w-[100px] shrink-0 flex flex-col items-center px-1.5 py-1.5 rounded-sm transition-colors ${
                        selected
                          ? 'bg-[#21142c] ring-1 ring-inset ring-purple-400/70'
                          : 'bg-[#15111b] hover:bg-[#1c1525]'
                      }`}
                    >
                      <button
                        className={`w-full py-0.5 rounded text-[9px] font-bold mb-1 cursor-pointer ${
                          selected ? 'bg-purple-400 text-zinc-950' : 'bg-zinc-800 text-purple-300'
                        }`}
                      >
                        SEL FX {idx + 1}
                      </button>
                      <div className="w-full flex justify-center gap-1 mb-1">
                        <span className="px-1 rounded text-[8px] font-mono bg-purple-500/25 text-purple-200 uppercase">
                          {fx.type}
                        </span>
                      </div>
                      <div className="w-full grid grid-cols-2 gap-1 mb-1.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => onUpdateFx(idx, (f) => ({ ...f, solo: !f.solo }))}
                          className={`py-1 rounded text-[9px] font-bold cursor-pointer ${
                            fx.solo ? 'bg-yellow-400 text-zinc-950' : 'bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          SOLO
                        </button>
                        <button
                          onClick={() => onUpdateFx(idx, (f) => ({ ...f, mute: !f.mute }))}
                          className={`py-1 rounded text-[9px] font-bold cursor-pointer ${
                            fx.mute ? 'bg-red-600 text-white' : 'bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          MUTE
                        </button>
                      </div>
                      <div className="flex items-start gap-1" onClick={(e) => e.stopPropagation()}>
                        <Fader
                          value={fx.fader}
                          theme="purple"
                          height={155}
                          onChange={(v) => onUpdateFx(idx, (f) => ({ ...f, fader: v }))}
                        />
                        <MeterBar
                          width={10}
                          height={151}
                          getLevelDb={() => consoleAudioEngine.meters.fx[idx].leftDb}
                          getRightLevelDb={() => consoleAudioEngine.meters.fx[idx].rightDb}
                        />
                      </div>
                      <div
                        className="w-full mt-2 rounded px-1 py-1 text-center"
                        style={{ backgroundColor: `${fx.color}22`, borderTop: `2px solid ${fx.color}` }}
                      >
                        <div className="text-[8px] font-mono text-purple-300">FX RETURN</div>
                        <div className="text-[10px] font-semibold text-zinc-100 truncate">{fx.name}</div>
                      </div>
                    </div>
                  );
                })}
              </>
          }
        </div>

        {/* ==================== PINNED MASTER LR + CONTROL ROOM ==================== */}
        <div
          onClick={() => onSelectTarget({ kind: 'master' })}
          className={`w-[138px] shrink-0 border-l-2 border-zinc-700/90 flex flex-col items-center px-2 py-1.5 transition-colors ${
            selectedTarget.kind === 'master' ? 'bg-[#201417] ring-1 ring-inset ring-red-500/60' : 'bg-[#141216]'
          }`}
        >
          <button
            className={`w-full py-0.5 rounded text-[9px] font-bold tracking-wider mb-1 cursor-pointer ${
              selectedTarget.kind === 'master'
                ? 'bg-red-500 text-white shadow-[0_0_8px_rgba(239,68,68,0.5)]'
                : 'bg-zinc-800 text-red-300'
            }`}
          >
            SEL MAIN LR
          </button>

          {/* Control Room Solo Mode + Monitor Level */}
          <div className="w-full flex items-center justify-between gap-1 mb-1" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() =>
                onUpdateMaster((m) => ({ ...m, soloMode: m.soloMode === 'PFL' ? 'AFL' : 'PFL' }))
              }
              className="px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[9px] font-mono text-yellow-300 border border-zinc-700 cursor-pointer"
              title="Modo de escucha Solo: PFL (Pre-Fader Listen) o AFL (After-Fader Listen)"
            >
              {state.master.soloMode}
            </button>

            <button
              onClick={() => onUpdateMaster((m) => ({ ...m, mute: !m.mute }))}
              className={`flex-1 py-0.5 rounded text-[9px] font-bold cursor-pointer ${
                state.master.mute ? 'bg-red-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:text-red-300'
              }`}
            >
              MUTE LR
            </button>
          </div>

          <div className="flex items-start gap-1.5 mt-0.5" onClick={(e) => e.stopPropagation()}>
            <Fader
              value={state.master.fader}
              theme="red"
              height={152}
              onChange={(v) => onUpdateMaster((m) => ({ ...m, fader: v }))}
            />
            <div className="flex gap-1 pt-0.5">
              <MeterBar
                width={14}
                height={148}
                getLevelDb={() => consoleAudioEngine.meters.master.leftDb}
                getRightLevelDb={() => consoleAudioEngine.meters.master.rightDb}
              />
              <MeterBar
                width={5}
                height={148}
                mode="gr"
                maxGrDb={18}
                getLevelDb={() => consoleAudioEngine.meters.master.compGrDb}
              />
            </div>
          </div>

          {/* Control Room Headphone / Speaker Monitor Level */}
          <div
            className="w-full mt-1.5 flex items-center justify-between gap-1 px-1.5 py-1 rounded bg-[#0c0e13] border border-zinc-800"
            onClick={(e) => e.stopPropagation()}
          >
            <Volume2 className="w-3 h-3 text-zinc-400 shrink-0" />
            <input
              type="range"
              min={0}
              max={1.2}
              step={0.02}
              value={state.master.monitorLevel}
              onChange={(e) =>
                onUpdateMaster((m) => ({ ...m, monitorLevel: parseFloat(e.target.value) }))
              }
              className="w-full h-1 accent-red-400 cursor-pointer"
              title="Nivel de Control Room / Auriculares"
            />
          </div>

          <div className="w-full mt-1 rounded px-1 py-0.5 text-center bg-red-500/20 border-t-2 border-red-500">
            <div className="text-[10px] font-bold tracking-wider text-red-200">MAIN LR</div>
          </div>
        </div>
      </div>
    </section>
  );
};
