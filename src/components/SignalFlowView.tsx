import React, { useEffect, useState } from 'react';
import { Info, ArrowRight } from 'lucide-react';
import { ConsoleState, SelectedTarget } from '../types/console';
import { consoleAudioEngine } from '../audio/ConsoleAudioEngine';
import { faderPosToDb, formatDb } from '../audio/dspMath';

interface SignalFlowViewProps {
  state: ConsoleState;
  selectedChannelIndex: number;
  onSelectChannelIndex: (idx: number) => void;
  onJumpToTarget: (target: SelectedTarget) => void;
}

export const SignalFlowView: React.FC<SignalFlowViewProps> = ({
  state,
  selectedChannelIndex,
  onSelectChannelIndex,
  onJumpToTarget,
}) => {
  const [, setTick] = useState(0);

  // Refresh live dB readouts in the diagram at ~12 fps
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => (t + 1) % 1000), 85);
    return () => window.clearInterval(id);
  }, []);

  const ch = state.channels[selectedChannelIndex] ?? state.channels[0];
  const m = consoleAudioEngine.meters.channels[selectedChannelIndex];

  const preAuxActive = ch.auxSends
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => s.enabled && s.preFader && s.level > 0.01);
  const postAuxActive = ch.auxSends
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => s.enabled && !s.preFader && s.level > 0.01);
  const preFxActive = ch.fxSends
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => s.enabled && s.preFader && s.level > 0.01);
  const postFxActive = ch.fxSends
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => s.enabled && !s.preFader && s.level > 0.01);

  const activeSubs = ch.routing.subgroups
    .map((on, i) => (on ? state.subgroups[i] : null))
    .filter(Boolean);

  const hasSignal = m.prePeakDb > -55;
  const faderDb = faderPosToDb(ch.fader);

  return (
    <div className="flex-1 flex flex-col p-2.5 gap-2.5 overflow-y-auto min-h-0 bg-[#0c0f15]">
      {/* Channel Selector Strip (all 16 channels, single-row scrollable) */}
      <div className="flex items-center justify-between gap-2 bg-[#141923] border border-zinc-800 rounded-lg px-3 py-1.5 shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="text-[11px] font-bold text-zinc-200 shrink-0">Flujo de Señal:</span>
          <div className="flex items-center gap-1 overflow-x-auto py-0.5 min-w-0">
            {state.channels.map((c, idx) => (
              <button
                key={c.id}
                onClick={() => onSelectChannelIndex(idx)}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer transition-colors shrink-0 ${
                  idx === selectedChannelIndex
                    ? 'text-zinc-950 font-bold'
                    : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200 border border-zinc-800'
                }`}
                style={idx === selectedChannelIndex ? { backgroundColor: c.color } : undefined}
              >
                {idx + 1}. {c.name}
              </button>
            ))}
          </div>
        </div>
        <button
          onClick={() => onJumpToTarget({ kind: 'channel', index: selectedChannelIndex })}
          className="flex items-center gap-1 px-2.5 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-500/40 text-[11px] font-semibold cursor-pointer shrink-0 whitespace-nowrap"
        >
          Editar CH {selectedChannelIndex + 1} <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Interactive Signal Flow Diagram (compact responsive SVG, zero vertical clipping) */}
      <div className="console-panel rounded-xl p-3 shrink-0">
        <svg viewBox="0 0 1120 330" className="w-full h-auto max-h-[300px] select-none block">
          <defs>
            <marker id="arrowGray" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569" />
            </marker>
            <marker id="arrowSky" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8" />
            </marker>
            <marker id="arrowAmber" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#f59e0b" />
            </marker>
            <marker id="arrowPurple" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#a855f7" />
            </marker>
            <marker id="arrowCyan" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#06b6d4" />
            </marker>
          </defs>

          {/* Main horizontal audio path connectors */}
          {[
            [115, 72, 145, 72],
            [245, 72, 275, 72],
            [365, 72, 395, 72],
            [495, 72, 525, 72],
            [625, 72, 655, 72],
            [755, 72, 795, 72],
          ].map(([x1, y1, x2, y2], idx) => (
            <line
              key={idx}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={hasSignal ? '#38bdf8' : '#334155'}
              strokeWidth={hasSignal ? 2.5 : 2}
              markerEnd={hasSignal ? 'url(#arrowSky)' : 'url(#arrowGray)'}
            />
          ))}

          {/* 1. Audio Input */}
          <g onClick={() => onJumpToTarget({ kind: 'channel', index: selectedChannelIndex })} className="cursor-pointer">
            <rect x="15" y="38" width="100" height="68" rx="8" fill="#131926" stroke={ch.hasAudio ? ch.color : '#334155'} strokeWidth="2" />
            <text x="65" y="57" textAnchor="middle" fill="#94a3b8" fontSize="9" fontFamily="monospace">ENTRADA</text>
            <text x="65" y="75" textAnchor="middle" fill="#f8fafc" fontSize="11" fontWeight="bold">{ch.name.slice(0, 11)}</text>
            <text x="65" y="93" textAnchor="middle" fill={hasSignal ? '#4ade80' : '#64748b'} fontSize="10" fontFamily="monospace">
              {formatDb(m.prePeakDb)} dB
            </text>
          </g>

          {/* 2. Preamp & Phase */}
          <g onClick={() => onJumpToTarget({ kind: 'channel', index: selectedChannelIndex })} className="cursor-pointer">
            <rect x="145" y="38" width="100" height="68" rx="8" fill="#131926" stroke={ch.phaseInvert || Math.abs(ch.gain) > 0.2 ? '#ef4444' : '#334155'} strokeWidth="2" />
            <text x="195" y="57" textAnchor="middle" fill="#94a3b8" fontSize="9" fontFamily="monospace">PREAMP / Ø</text>
            <text x="195" y="75" textAnchor="middle" fill="#f8fafc" fontSize="11" fontWeight="bold">
              {ch.gain > 0 ? `+${ch.gain.toFixed(1)}` : ch.gain.toFixed(1)} dB
            </text>
            <text x="195" y="93" textAnchor="middle" fill={ch.phaseInvert ? '#fb7185' : '#64748b'} fontSize="9" fontFamily="monospace">
              {ch.phaseInvert ? 'FASE INV (Ø)' : 'Fase 0°'}
            </text>
          </g>

          {/* 3. HPF */}
          <g onClick={() => onJumpToTarget({ kind: 'channel', index: selectedChannelIndex })} className="cursor-pointer">
            <rect x="275" y="38" width="90" height="68" rx="8" fill="#131926" stroke={ch.hpfEnabled ? '#38bdf8' : '#334155'} strokeWidth="2" />
            <text x="320" y="57" textAnchor="middle" fill="#94a3b8" fontSize="9" fontFamily="monospace">HPF</text>
            <text x="320" y="75" textAnchor="middle" fill={ch.hpfEnabled ? '#38bdf8' : '#64748b'} fontSize="11" fontWeight="bold">
              {ch.hpfEnabled ? `${Math.round(ch.hpfFreq)} Hz` : 'BYPASS'}
            </text>
            <text x="320" y="93" textAnchor="middle" fill="#64748b" fontSize="8" fontFamily="monospace">12 dB/oct</text>
          </g>

          {/* 4. Noise Gate */}
          <g onClick={() => onJumpToTarget({ kind: 'channel', index: selectedChannelIndex })} className="cursor-pointer">
            <rect x="395" y="38" width="100" height="68" rx="8" fill="#131926" stroke={ch.gate.enabled ? '#22c55e' : '#334155'} strokeWidth="2" />
            <text x="445" y="57" textAnchor="middle" fill="#94a3b8" fontSize="9" fontFamily="monospace">NOISE GATE</text>
            <text x="445" y="75" textAnchor="middle" fill={ch.gate.enabled ? '#4ade80' : '#64748b'} fontSize="11" fontWeight="bold">
              {ch.gate.enabled ? m.gateState.toUpperCase() : 'OFF'}
            </text>
            <text x="445" y="93" textAnchor="middle" fill={m.gateGrDb < -1 ? '#f59e0b' : '#64748b'} fontSize="9" fontFamily="monospace">
              GR: {m.gateGrDb.toFixed(1)} dB
            </text>
          </g>

          {/* 5. Compressor */}
          <g onClick={() => onJumpToTarget({ kind: 'channel', index: selectedChannelIndex })} className="cursor-pointer">
            <rect x="525" y="38" width="100" height="68" rx="8" fill="#131926" stroke={ch.compressor.enabled ? '#f59e0b' : '#334155'} strokeWidth="2" />
            <text x="575" y="57" textAnchor="middle" fill="#94a3b8" fontSize="9" fontFamily="monospace">COMPRESOR</text>
            <text x="575" y="75" textAnchor="middle" fill={ch.compressor.enabled ? '#fbbf24' : '#64748b'} fontSize="11" fontWeight="bold">
              {ch.compressor.enabled ? `${ch.compressor.ratio.toFixed(1)}:1` : 'OFF'}
            </text>
            <text x="575" y="93" textAnchor="middle" fill={m.compGrDb < -0.5 ? '#f59e0b' : '#64748b'} fontSize="9" fontFamily="monospace">
              GR: {m.compGrDb.toFixed(1)} dB
            </text>
          </g>

          {/* 6. 4-Band EQ */}
          <g onClick={() => onJumpToTarget({ kind: 'channel', index: selectedChannelIndex })} className="cursor-pointer">
            <rect x="655" y="38" width="100" height="68" rx="8" fill="#131926" stroke={ch.eq.enabled ? '#38bdf8' : '#334155'} strokeWidth="2" />
            <text x="705" y="57" textAnchor="middle" fill="#94a3b8" fontSize="9" fontFamily="monospace">EQ 4 BANDAS</text>
            <text x="705" y="75" textAnchor="middle" fill={ch.eq.enabled ? '#38bdf8' : '#64748b'} fontSize="11" fontWeight="bold">
              {ch.eq.enabled ? 'ACTIVA' : 'BYPASS'}
            </text>
            <text x="705" y="93" textAnchor="middle" fill="#64748b" fontSize="9" fontFamily="monospace">
              {ch.eq.bands.filter((b) => Math.abs(b.gain) > 0.2).length} bandas mov.
            </text>
          </g>

          {/* PRE-FADER TAP POINT */}
          <circle cx="775" cy="72" r="5" fill="#f59e0b" />
          <text x="775" y="25" textAnchor="middle" fill="#f59e0b" fontSize="9" fontWeight="bold" fontFamily="monospace">
            TAP PRE-FADER
          </text>
          <path
            d="M 775 77 L 775 202 L 675 202"
            fill="none"
            stroke={preAuxActive.length > 0 || preFxActive.length > 0 ? '#f59e0b' : '#334155'}
            strokeWidth={preAuxActive.length > 0 ? 2.2 : 1.5}
            strokeDasharray={preAuxActive.length > 0 ? undefined : '4 3'}
            markerEnd={preAuxActive.length > 0 ? 'url(#arrowAmber)' : 'url(#arrowGray)'}
          />
          <text x="768" y="155" textAnchor="end" fill="#fbbf24" fontSize="9" fontFamily="monospace">
            Independiente del Fader
          </text>

          {/* 7. Fader / Mute / Pan */}
          <g onClick={() => onJumpToTarget({ kind: 'channel', index: selectedChannelIndex })} className="cursor-pointer">
            <rect
              x="795"
              y="38"
              width="105"
              height="68"
              rx="8"
              fill={ch.mute ? '#2b1216' : '#131926'}
              stroke={ch.mute ? '#ef4444' : '#e2e8f0'}
              strokeWidth="2"
            />
            <text x="847" y="57" textAnchor="middle" fill="#94a3b8" fontSize="9" fontFamily="monospace">FADER / PAN</text>
            <text x="847" y="75" textAnchor="middle" fill={ch.mute ? '#f87171' : '#ffffff'} fontSize="11" fontWeight="bold">
              {ch.mute ? 'MUTED' : `${formatDb(faderDb)} dB`}
            </text>
            <text x="847" y="93" textAnchor="middle" fill="#94a3b8" fontSize="9" fontFamily="monospace">
              Pan: {Math.abs(ch.pan) < 0.03 ? 'C' : ch.pan < 0 ? `L${Math.round(-ch.pan * 100)}` : `R${Math.round(ch.pan * 100)}`}
            </text>
          </g>

          {/* POST-FADER TAP POINT */}
          <circle cx="922" cy="72" r="5" fill="#a855f7" />
          <text x="922" y="25" textAnchor="middle" fill="#c084fc" fontSize="9" fontWeight="bold" fontFamily="monospace">
            POST-FADER
          </text>
          <line x1="900" y1="72" x2="922" y2="72" stroke={ch.mute ? '#ef4444' : '#38bdf8'} strokeWidth="2.5" />

          {/* Route to Main LR */}
          <path
            d="M 922 72 L 972 72"
            fill="none"
            stroke={!ch.mute && ch.routing.lr ? '#ef4444' : '#334155'}
            strokeWidth={!ch.mute && ch.routing.lr ? 2.5 : 1.5}
            strokeDasharray={ch.routing.lr ? undefined : '4 3'}
            markerEnd={ch.routing.lr ? 'url(#arrowSky)' : 'url(#arrowGray)'}
          />

          {/* Route to Subgroups */}
          <path
            d="M 922 77 L 922 180 L 972 180"
            fill="none"
            stroke={!ch.mute && activeSubs.length > 0 ? '#06b6d4' : '#334155'}
            strokeWidth={!ch.mute && activeSubs.length > 0 ? 2.5 : 1.5}
            strokeDasharray={activeSubs.length > 0 ? undefined : '4 3'}
            markerEnd={activeSubs.length > 0 ? 'url(#arrowCyan)' : 'url(#arrowGray)'}
          />

          {/* Route to Post-Fader FX / Aux */}
          <path
            d="M 922 77 L 922 282 L 860 282"
            fill="none"
            stroke={!ch.mute && (postFxActive.length > 0 || postAuxActive.length > 0) ? '#a855f7' : '#334155'}
            strokeWidth={postFxActive.length > 0 ? 2.2 : 1.5}
            strokeDasharray={postFxActive.length > 0 || postAuxActive.length > 0 ? undefined : '4 3'}
            markerEnd={postFxActive.length > 0 ? 'url(#arrowPurple)' : 'url(#arrowGray)'}
          />

          {/* MAIN LR BUS BOX */}
          <g onClick={() => onJumpToTarget({ kind: 'master' })} className="cursor-pointer">
            <rect x="975" y="34" width="130" height="76" rx="8" fill="#231216" stroke="#ef4444" strokeWidth="2" />
            <text x="1040" y="55" textAnchor="middle" fill="#fca5a5" fontSize="10" fontWeight="bold" fontFamily="monospace">
              MAIN LR (PA)
            </text>
            <text x="1040" y="73" textAnchor="middle" fill="#f8fafc" fontSize="10">
              PEQ + GEQ 15B + Lim
            </text>
            <text x="1040" y="93" textAnchor="middle" fill={ch.routing.lr ? '#4ade80' : '#94a3b8'} fontSize="9" fontFamily="monospace">
              {ch.routing.lr ? '● Directo desde CH' : '○ Vía Subgrupos'}
            </text>
          </g>

          {/* SUBGROUPS BOX */}
          <g
            onClick={() => onJumpToTarget({ kind: 'subgroup', index: activeSubs[0]?.id ?? 0 })}
            className="cursor-pointer"
          >
            <rect
              x="975"
              y="145"
              width="130"
              height="74"
              rx="8"
              fill="#0f1d24"
              stroke={activeSubs.length > 0 ? '#06b6d4' : '#334155'}
              strokeWidth="2"
            />
            <text x="1040" y="166" textAnchor="middle" fill="#67e8f9" fontSize="10" fontWeight="bold" fontFamily="monospace">
              SUBGRUPOS
            </text>
            <text x="1040" y="185" textAnchor="middle" fill="#f8fafc" fontSize="10">
              {activeSubs.length > 0 ? activeSubs.map((s) => `SUB ${s!.id + 1}`).join(', ') : 'Sin asignar'}
            </text>
            <text x="1040" y="204" textAnchor="middle" fill="#67e8f9" fontSize="9" fontFamily="monospace">
              Comp + EQ → LR
            </text>
          </g>
          {/* Subgroup feeds Main LR */}
          <path
            d="M 1040 145 L 1040 113"
            fill="none"
            stroke={activeSubs.length > 0 ? '#06b6d4' : '#334155'}
            strokeWidth="2"
            markerEnd={activeSubs.length > 0 ? 'url(#arrowCyan)' : 'url(#arrowGray)'}
          />

          {/* AUX MONITORS BOX (PRE-FADER) */}
          <g
            onClick={() => onJumpToTarget({ kind: 'aux', index: preAuxActive[0]?.i ?? 0 })}
            className="cursor-pointer"
          >
            <rect
              x="365"
              y="165"
              width="310"
              height="72"
              rx="8"
              fill="#1c160d"
              stroke={preAuxActive.length > 0 ? '#f59e0b' : '#334155'}
              strokeWidth="2"
            />
            <text x="520" y="185" textAnchor="middle" fill="#fbbf24" fontSize="10" fontWeight="bold" fontFamily="monospace">
              ENVÍOS AUX / MONITORES (PRE-FADER)
            </text>
            <text x="520" y="204" textAnchor="middle" fill="#f8fafc" fontSize="10">
              {preAuxActive.length > 0
                ? preAuxActive.map(({ i, s }) => `AUX ${i + 1} (${formatDb(faderPosToDb(s.level))}dB)`).join(' · ')
                : 'Ningún envío PRE activo en este canal'}
            </text>
            <text x="520" y="222" textAnchor="middle" fill="#fcd34d" fontSize="9" fontFamily="monospace">
              EQ Paramétrica + GEQ 15 Bandas + Limitador + Escucha AFL
            </text>
          </g>

          {/* FX BUSES BOX (POST-FADER) */}
          <g
            onClick={() => onJumpToTarget({ kind: 'fx', index: postFxActive[0]?.i ?? 0 })}
            className="cursor-pointer"
          >
            <rect
              x="530"
              y="250"
              width="330"
              height="68"
              rx="8"
              fill="#181022"
              stroke={postFxActive.length > 0 ? '#a855f7' : '#334155'}
              strokeWidth="2"
            />
            <text x="695" y="270" textAnchor="middle" fill="#d8b4fe" fontSize="10" fontWeight="bold" fontFamily="monospace">
              ENVÍOS FX (POST-FADER → RETORNO A MAIN LR)
            </text>
            <text x="695" y="289" textAnchor="middle" fill="#f8fafc" fontSize="10">
              {postFxActive.length > 0
                ? postFxActive
                    .map(({ i, s }) => `${state.fxBuses[i].name} (${formatDb(faderPosToDb(s.level))}dB)`)
                    .join(' · ')
                : 'Ningún envío FX activo en este canal'}
            </text>
            <text x="695" y="306" textAnchor="middle" fill="#c084fc" fontSize="9" fontFamily="monospace">
              Convolución Reverb / Delay Ping-Pong + EQ de Retorno
            </text>
          </g>

          {/* SOLO PFL/AFL Box */}
          <g>
            <rect
              x="15"
              y="185"
              width="305"
              height="92"
              rx="8"
              fill="#141720"
              stroke={ch.solo ? '#facc15' : '#262f3f'}
              strokeWidth={ch.solo ? 2 : 1.5}
            />
            <text x="167" y="206" textAnchor="middle" fill="#fde047" fontSize="10" fontWeight="bold" fontFamily="monospace">
              SISTEMA SOLO / CONTROL ROOM ({state.master.soloMode})
            </text>
            <text x="167" y="226" textAnchor="middle" fill="#cbd5e1" fontSize="9.5">
              • PFL: escucha ANTES del fader (ganancia/EQ)
            </text>
            <text x="167" y="244" textAnchor="middle" fill="#cbd5e1" fontSize="9.5">
              • AFL: escucha DESPUÉS del fader y en buses AUX
            </text>
            <text x="167" y="264" textAnchor="middle" fill={ch.solo ? '#facc15' : '#64748b'} fontSize="9.5" fontFamily="monospace">
              Estado CH {selectedChannelIndex + 1}: {ch.solo ? 'EN ESCUCHA SOLO' : 'Normal (Main LR)'}
            </text>
          </g>
        </svg>
      </div>

      {/* Didactic Quick Reference Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs shrink-0">
        <div className="bg-[#121620] border border-zinc-800 rounded-lg p-2.5">
          <div className="flex items-center gap-1.5 font-bold text-amber-300 mb-1">
            <Info className="w-3.5 h-3.5" /> ¿Por qué Monitores en PRE-Fader?
          </div>
          <p className="text-zinc-400 text-[11px] leading-relaxed">
            Al bajar o subir un canal para el público (Main LR), la mezcla que escucha el músico en su cuña (AUX 1–4) NO debe cambiar. Por eso los envíos de monitores se toman antes del fader principal.
          </p>
        </div>
        <div className="bg-[#121620] border border-zinc-800 rounded-lg p-2.5">
          <div className="flex items-center gap-1.5 font-bold text-purple-300 mb-1">
            <Info className="w-3.5 h-3.5" /> ¿Por qué Efectos (FX) en POST-Fader?
          </div>
          <p className="text-zinc-400 text-[11px] leading-relaxed">
            Si bajas el fader de la Voz Lead al final de una canción, la Reverb y el Delay también deben bajar proporcionalmente. Si estuvieran en Pre-Fader, seguirías oyendo la cola del efecto con el fader abajo.
          </p>
        </div>
        <div className="bg-[#121620] border border-zinc-800 rounded-lg p-2.5">
          <div className="flex items-center gap-1.5 font-bold text-cyan-300 mb-1">
            <Info className="w-3.5 h-3.5" /> Subgrupos: evita la doble suma
          </div>
          <p className="text-zinc-400 text-[11px] leading-relaxed">
            Cuando agrupas la batería en SUB 1 para controlarla con un solo fader y comprimirla en bloque, recuerda desactivar la asignación directa a MAIN LR en esos canales (salvo que busques compresión paralela).
          </p>
        </div>
      </div>
    </div>
  );
};
