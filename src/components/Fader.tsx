import React, { useRef, useState } from 'react';
import { dbToFaderPos, faderPosToDb, formatDb } from '../audio/dspMath';

interface FaderProps {
  value: number; // 0..1 normalized
  onChange: (val: number) => void;
  height?: number;
  theme?: 'default' | 'amber' | 'purple' | 'cyan' | 'red';
  doubleClickResetTo?: number; // default unity 0dB
  showScale?: boolean;
  disabled?: boolean;
}

const SCALE_MARKS = [
  { db: 10, label: '+10' },
  { db: 5, label: '+5' },
  { db: 0, label: '0' },
  { db: -5, label: '-5' },
  { db: -10, label: '-10' },
  { db: -20, label: '-20' },
  { db: -40, label: '-40' },
];

export const Fader: React.FC<FaderProps> = ({
  value,
  onChange,
  height = 175,
  theme = 'default',
  doubleClickResetTo = dbToFaderPos(0),
  showScale = true,
  disabled = false,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  const capHeight = 28;
  const usableHeight = Math.max(40, height - capHeight);
  const clamped = Math.max(0, Math.min(1, value));
  const capTop = (1 - clamped) * usableHeight;

  const updateFromClientY = (clientY: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relY = clientY - rect.top - capHeight / 2;
    const next = 1 - Math.max(0, Math.min(usableHeight, relY)) / usableHeight;
    onChange(next);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateFromClientY(e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || disabled) return;
    updateFromClientY(e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      setDragging(false);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.preventDefault();
    const step = e.shiftKey ? 0.008 : 0.025;
    onChange(Math.max(0, Math.min(1, clamped + (e.deltaY < 0 ? step : -step))));
  };

  const capClass =
    theme === 'amber'
      ? 'fader-cap-amber'
      : theme === 'purple'
      ? 'fader-cap-purple'
      : theme === 'cyan'
      ? 'fader-cap-cyan'
      : theme === 'red'
      ? 'fader-cap-red'
      : 'fader-cap';

  const fillGlow =
    theme === 'amber'
      ? 'bg-amber-500/60'
      : theme === 'purple'
      ? 'bg-purple-500/60'
      : theme === 'cyan'
      ? 'bg-cyan-500/60'
      : theme === 'red'
      ? 'bg-red-500/60'
      : 'bg-sky-500/40';

  const db = faderPosToDb(clamped);

  return (
    <div className={`flex flex-col items-center select-none ${disabled ? 'opacity-40 pointer-events-none' : ''}`}>
      <div className="relative flex items-center" style={{ height }}>
        {/* dB Scale ticks */}
        {showScale && (
          <div className="relative w-5 mr-1 text-[8px] font-mono text-zinc-500" style={{ height }}>
            {SCALE_MARKS.map((m) => {
              const pos = dbToFaderPos(m.db);
              const topPx = (1 - pos) * usableHeight + capHeight / 2;
              return (
                <div
                  key={m.db}
                  className={`absolute right-0 -translate-y-1/2 flex items-center gap-0.5 ${
                    m.db === 0 ? 'text-amber-400 font-bold' : ''
                  }`}
                  style={{ top: topPx }}
                >
                  <span>{m.label}</span>
                  <span className={`block h-[1px] ${m.db === 0 ? 'w-1.5 bg-amber-400' : 'w-1 bg-zinc-600'}`} />
                </div>
              );
            })}
          </div>
        )}

        {/* Track */}
        <div
          ref={trackRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onWheel={handleWheel}
          onDoubleClick={() => onChange(doubleClickResetTo)}
          className="relative w-7 flex justify-center cursor-ns-resize touch-none"
          style={{ height }}
          title="Arrastra el fader (doble clic = 0 dB)"
        >
          {/* Unity 0 dB guide line */}
          <div
            className="absolute left-0 right-0 h-[1px] bg-amber-500/35 pointer-events-none"
            style={{ top: (1 - dbToFaderPos(0)) * usableHeight + capHeight / 2 }}
          />
          {/* Slot groove */}
          <div className="relative w-1.5 h-full rounded-full bg-[#080a0e] border border-zinc-800 overflow-hidden shadow-inner">
            {/* Active level bar */}
            <div
              className={`absolute bottom-0 left-0 right-0 ${fillGlow}`}
              style={{ height: `${clamped * 100}%` }}
            />
          </div>

          {/* Fader Cap */}
          <div
            className={`absolute left-1/2 -translate-x-1/2 w-6 rounded-[3px] border border-black/80 flex items-center justify-center ${capClass}`}
            style={{ top: capTop, height: capHeight }}
          >
            <div className="w-full h-[2px] bg-zinc-950/90 shadow-[0_0_2px_rgba(255,255,255,0.6)]" />
          </div>
        </div>
      </div>

      {/* Numeric dB readout */}
      <div className="mt-1 px-1 py-0.5 rounded bg-[#0a0d12] border border-zinc-800/80 text-[10px] font-mono tabular-nums text-zinc-300 min-w-[40px] text-center">
        {formatDb(db)}
      </div>
    </div>
  );
};
