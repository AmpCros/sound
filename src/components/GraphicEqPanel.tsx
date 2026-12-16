import React, { useEffect, useRef } from 'react';
import { RotateCcw, ShieldAlert } from 'lucide-react';
import { GEQ_FREQUENCIES, GEQ_LABELS, GraphicEqState } from '../types/console';
import { consoleAudioEngine } from '../audio/ConsoleAudioEngine';

interface GraphicEqPanelProps {
  title: string;
  geq: GraphicEqState;
  accentColor?: string;
  onChange: (next: GraphicEqState) => void;
}

export const GraphicEqPanel: React.FC<GraphicEqPanelProps> = ({
  title,
  geq,
  accentColor = '#f59e0b',
  onChange,
}) => {
  const barRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Live 15-band RTA indicator directly above each GEQ fader (X32 / SQ style)
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const bins = consoleAudioEngine.meters.rtaBins;
      const sr = consoleAudioEngine.getContext()?.sampleRate ?? 48000;
      const binHz = sr / (bins.length * 2);

      for (let i = 0; i < GEQ_FREQUENCIES.length; i++) {
        const el = barRefs.current[i];
        if (!el) continue;
        const center = GEQ_FREQUENCIES[i];
        // Sample narrow window around each 2/3-octave ISO center frequency
        const lowBin = Math.max(1, Math.floor((center * 0.85) / binHz));
        const highBin = Math.min(bins.length - 1, Math.ceil((center * 1.18) / binHz));
        let maxDb = -95;
        for (let b = lowBin; b <= highBin; b++) {
          if (bins[b] > maxDb) maxDb = bins[b];
        }
        const norm = Math.max(0, Math.min(1, (maxDb + 85) / 70));
        el.style.height = `${Math.round(norm * 100)}%`;
        el.style.backgroundColor =
          norm > 0.72 ? '#ef4444' : norm > 0.48 ? '#f59e0b' : '#22c55e';
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const handleBandChange = (idx: number, val: number) => {
    const gains = [...geq.gains];
    gains[idx] = val;
    onChange({ ...geq, enabled: true, gains });
  };

  return (
    <div className="flex flex-col h-full bg-[#0d1118] border border-zinc-800 rounded-md p-2.5">
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2">
          <button
            onClick={() => onChange({ ...geq, enabled: !geq.enabled })}
            className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wider cursor-pointer transition-colors ${
              geq.enabled
                ? 'bg-amber-500 text-zinc-950 shadow-[0_0_8px_rgba(245,158,11,0.4)]'
                : 'bg-zinc-800 text-zinc-400'
            }`}
          >
            {geq.enabled ? 'GEQ ON' : 'GEQ OFF'}
          </button>
          <span className="text-[11px] font-semibold text-zinc-200">{title}</span>
          <span className="hidden lg:inline-flex items-center gap-1 text-[10px] text-amber-400/85 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">
            <ShieldAlert className="w-3 h-3" />
            RTA en vivo por banda — busca el pico rojo para cortar acoples
          </span>
        </div>

        <button
          onClick={() => onChange({ ...geq, gains: new Array(15).fill(0) })}
          className="flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] text-zinc-300 cursor-pointer"
          title="Poner todas las bandas a 0 dB (Flat)"
        >
          <RotateCcw className="w-3 h-3" /> Flat
        </button>
      </div>

      {/* 15 Vertical ISO Sliders with Live Per-Band RTA Bar */}
      <div className="flex-1 grid grid-cols-15 gap-1 items-end min-h-[150px]">
        {GEQ_LABELS.map((label, idx) => {
          const val = geq.gains[idx] ?? 0;
          const isFeedbackZone = idx >= 9 && idx <= 11; // 1.6k, 2.5k, 4k
          return (
            <div key={label} className="flex flex-col items-center h-full justify-between">
              {/* Mini Per-Band RTA Bar */}
              <div className="w-2.5 h-6 rounded-[2px] bg-[#080a0f] border border-zinc-800/80 flex items-end overflow-hidden mb-0.5">
                <div
                  ref={(el) => {
                    barRefs.current[idx] = el;
                  }}
                  className="w-full transition-[height] duration-75"
                  style={{ height: '0%' }}
                />
              </div>

              <span
                className={`text-[9px] font-mono tabular-nums ${
                  Math.abs(val) < 0.2
                    ? 'text-zinc-500'
                    : val > 0
                    ? 'text-emerald-400'
                    : 'text-amber-400'
                }`}
              >
                {val > 0 ? `+${val.toFixed(0)}` : val.toFixed(0)}
              </span>

              <div className="relative flex-1 flex items-center justify-center my-0.5 w-full">
                {/* 0dB center line */}
                <div className="absolute left-0 right-0 top-1/2 h-[1px] bg-zinc-700/70 pointer-events-none" />
                <input
                  type="range"
                  min={-15}
                  max={15}
                  step={0.5}
                  value={val}
                  onDoubleClick={() => handleBandChange(idx, 0)}
                  onChange={(e) => handleBandChange(idx, parseFloat(e.target.value))}
                  style={{
                    writingMode: 'vertical-lr',
                    direction: 'rtl',
                    accentColor,
                  }}
                  className="h-20 w-4 cursor-pointer"
                  title={`${label} Hz: ${val > 0 ? '+' : ''}${val} dB (doble clic = 0 dB)`}
                />
              </div>

              <span
                className={`text-[9px] font-mono px-1 rounded ${
                  isFeedbackZone
                    ? 'text-amber-300 bg-amber-500/10'
                    : 'text-zinc-400'
                }`}
              >
                {label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
