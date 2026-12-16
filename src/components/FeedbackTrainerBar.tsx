import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Headphones,
  Play,
  Square,
  X,
  Zap,
} from 'lucide-react';
import { ConsoleState, GEQ_FREQUENCIES } from '../types/console';
import { computeTotalEqResponseDb, formatFreq } from '../audio/dspMath';
import { consoleAudioEngine } from '../audio/ConsoleAudioEngine';

export type FeedbackDifficulty = 'easy' | 'normal' | 'hard';

export interface FeedbackSessionStats {
  roundsSolved: number;
  lastSolveTimeSec: number | null;
  lastPrecisionPct: number | null;
}

interface FeedbackTrainerBarProps {
  state: ConsoleState;
  examModeActive: boolean;
  onPrepareAuxForRingOut: (auxIndex: number, resetEq: boolean) => void;
  onFeedbackSolved?: (stats: FeedbackSessionStats) => void;
  onClose: () => void;
}

const EASY_FREQS = [400, 1000, 2500, 4000];
const NORMAL_FREQS = [250, 400, 630, 1000, 1600, 2500, 4000, 6300];
const HARD_LOW_FREQS = [250, 400, 630];
const HARD_HIGH_FREQS = [1600, 2500, 4000, 6300];
const CUT_THRESHOLD_DB = -4.5;

export const FeedbackTrainerBar: React.FC<FeedbackTrainerBarProps> = ({
  state,
  examModeActive,
  onPrepareAuxForRingOut,
  onFeedbackSolved,
  onClose,
}) => {
  const [auxIndex, setAuxIndex] = useState(0);
  const [difficulty, setDifficulty] = useState<FeedbackDifficulty>('normal');
  const [active, setActive] = useState(false);
  const [targetFreqs, setTargetFreqs] = useState<number[]>([]);
  const [revealHint, setRevealHint] = useState(false);
  const [startTimeMs, setStartTimeMs] = useState<number | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [solvedNow, setSolvedNow] = useState(false);
  const [stats, setStats] = useState<FeedbackSessionStats>({
    roundsSolved: 0,
    lastSolveTimeSec: null,
    lastPrecisionPct: null,
  });

  // Clean up simulated feedback sound when closing trainer
  useEffect(() => {
    return () => {
      consoleAudioEngine.stopFeedbackSimulation();
    };
  }, []);

  // Live timer while ringing
  useEffect(() => {
    if (!active || solvedNow || startTimeMs === null) return;
    const id = window.setInterval(() => {
      setElapsedSec((performance.now() - startTimeMs) / 1000);
    }, 100);
    return () => window.clearInterval(id);
  }, [active, solvedNow, startTimeMs]);

  const aux = state.auxes[auxIndex];

  // Evaluate current attenuation at each feedback frequency
  const voiceStatuses = useMemo(() => {
    if (!active || targetFreqs.length === 0) return [];
    return targetFreqs.map((freq) => {
      const respDb = computeTotalEqResponseDb(aux.eq, freq, false, 20, aux.geq, 48000);
      const tamed = !aux.mute && respDb <= CUT_THRESHOLD_DB;
      return { freq, respDb, tamed };
    });
  }, [active, targetFreqs, aux]);

  const allTamed = active && voiceStatuses.length > 0 && voiceStatuses.every((v) => v.tamed);

  // Register completion once all acoples are eliminated
  useEffect(() => {
    if (allTamed && !solvedNow) {
      setSolvedNow(true);
      const solveTime = startTimeMs ? (performance.now() - startTimeMs) / 1000 : elapsedSec;

      // Measure precision: how many NON-target GEQ bands were cut by more than -3 dB?
      const targetBandIndices = new Set(
        targetFreqs.map((f) => GEQ_FREQUENCIES.findIndex((gf) => gf === f))
      );
      let collateralCuts = 0;
      aux.geq.gains.forEach((g, idx) => {
        if (g <= -3 && !targetBandIndices.has(idx)) {
          collateralCuts++;
        }
      });
      const precision = Math.max(30, 100 - collateralCuts * 15);
      const nextStats: FeedbackSessionStats = {
        roundsSolved: stats.roundsSolved + 1,
        lastSolveTimeSec: solveTime,
        lastPrecisionPct: precision,
      };
      setStats(nextStats);
      onFeedbackSolved?.(nextStats);
    }
  }, [allTamed, solvedNow, startTimeMs, elapsedSec, targetFreqs, aux.geq.gains, stats.roundsSolved, onFeedbackSolved]);

  const pickFrequencies = (diff: FeedbackDifficulty): number[] => {
    const pickOne = (arr: number[]) => arr[Math.floor(Math.random() * arr.length)];
    if (diff === 'easy') return [pickOne(EASY_FREQS)];
    if (diff === 'normal') return [pickOne(NORMAL_FREQS)];
    return [pickOne(HARD_LOW_FREQS), pickOne(HARD_HIGH_FREQS)];
  };

  const handleStartRound = async () => {
    const freqs = pickFrequencies(difficulty);
    setTargetFreqs(freqs);
    setRevealHint(false);
    setSolvedNow(false);
    setElapsedSec(0);
    setStartTimeMs(performance.now());
    setActive(true);

    // Focus AUX bus, reset its GEQ to flat, enable GEQ & AFL listen so student hears & sees feedback immediately
    onPrepareAuxForRingOut(auxIndex, true);
    await consoleAudioEngine.startFeedbackSimulation(auxIndex, freqs, state, CUT_THRESHOLD_DB);
  };

  const handleStop = () => {
    consoleAudioEngine.stopFeedbackSimulation();
    setActive(false);
    setSolvedNow(false);
    setTargetFreqs([]);
  };

  return (
    <div className="px-3 py-2 bg-gradient-to-r from-[#231214] via-[#1c1412] to-[#17121c] border-b border-rose-500/40 flex flex-wrap items-center justify-between gap-2 shrink-0 select-none">
      {/* Left: Title & Controls */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-rose-300">
          <AlertTriangle className="w-4 h-4 text-rose-400" />
          <span>SIMULADOR DE ACOPLES (RING-OUT)</span>
        </div>

        {/* Aux Target */}
        <select
          value={auxIndex}
          disabled={active && !solvedNow}
          onChange={(e) => setAuxIndex(Number(e.target.value))}
          className="bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-[11px] font-semibold text-amber-300 outline-none cursor-pointer disabled:opacity-50"
        >
          {state.auxes.map((a, i) => (
            <option key={a.id} value={i}>
              {a.name}
            </option>
          ))}
        </select>

        {/* Difficulty */}
        <select
          value={difficulty}
          disabled={active && !solvedNow}
          onChange={(e) => setDifficulty(e.target.value as FeedbackDifficulty)}
          className="bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-[11px] font-semibold text-zinc-200 outline-none cursor-pointer disabled:opacity-50"
        >
          <option value="easy">Fácil (1 acople típico)</option>
          <option value="normal">Normal (1 acople 250Hz–6.3kHz)</option>
          <option value="hard">Directo Difícil (2 acoples)</option>
        </select>

        {!active || solvedNow ? (
          <button
            onClick={() => void handleStartRound()}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-rose-500 hover:bg-rose-400 text-white text-[11px] font-bold shadow cursor-pointer"
          >
            <Play className="w-3 h-3" />
            {solvedNow ? 'Siguiente Acople' : 'Lanzar Acople'}
          </button>
        ) : (
          <button
            onClick={handleStop}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-rose-300 border border-rose-500/40 text-[11px] font-bold cursor-pointer"
          >
            <Square className="w-3 h-3" /> Silenciar
          </button>
        )}

        {active && !aux.solo && (
          <button
            onClick={() => onPrepareAuxForRingOut(auxIndex, false)}
            className="flex items-center gap-1 px-2 py-1 rounded bg-yellow-400/20 text-yellow-300 border border-yellow-400/40 text-[10px] font-bold cursor-pointer"
          >
            <Headphones className="w-3 h-3" /> Activar AFL
          </button>
        )}
      </div>

      {/* Center / Right: Live Ring-Out Feedback Status */}
      <div className="flex flex-wrap items-center gap-2">
        {active && !solvedNow && (
          <>
            <span className="text-[11px] font-mono tabular-nums text-rose-200 bg-zinc-950/70 px-2 py-0.5 rounded border border-rose-500/30">
              ⏱ {elapsedSec.toFixed(1)}s
            </span>
            {voiceStatuses.map((vs, idx) => (
              <span
                key={vs.freq}
                className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold border ${
                  vs.tamed
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-rose-500/20 text-rose-200 border-rose-500/50 animate-pulse'
                }`}
              >
                {vs.tamed ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {formatFreq(vs.freq)} OK ({vs.respDb.toFixed(1)} dB)
                  </>
                ) : (
                  <>
                    <Zap className="w-3 h-3" />
                    Acople #{idx + 1}
                    {revealHint ? ` (${formatFreq(vs.freq)})` : ' — Corta en GEQ/PEQ'}
                  </>
                )}
              </span>
            ))}

            {!examModeActive && !revealHint && (
              <button
                onClick={() => setRevealHint(true)}
                className="flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-900 hover:bg-zinc-800 text-amber-300 border border-zinc-700 text-[10px] font-semibold cursor-pointer"
                title="Mostrar la frecuencia exacta del acople"
              >
                <Eye className="w-3 h-3" /> Pista Hz
              </button>
            )}
          </>
        )}

        {solvedNow && (
          <div className="flex items-center gap-2 px-2.5 py-1 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 text-[11px] font-bold">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>
              ¡Acople eliminado ({targetFreqs.map(formatFreq).join(' + ')}) en{' '}
              {stats.lastSolveTimeSec?.toFixed(1)}s · Precisión: {stats.lastPrecisionPct}%!
            </span>
          </div>
        )}

        {!active && stats.roundsSolved > 0 && (
          <span className="text-[11px] text-emerald-300 font-semibold">
            Acoples resueltos: {stats.roundsSolved}
          </span>
        )}

        <button
          onClick={() => {
            handleStop();
            onClose();
          }}
          className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100 cursor-pointer"
          title="Cerrar Simulador de Acoples"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
