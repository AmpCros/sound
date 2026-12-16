import React, { useEffect, useRef, useState } from 'react';
import { EqBand, GraphicEqState, ParametricEqState } from '../types/console';
import { computeTotalEqResponseDb, formatFreq } from '../audio/dspMath';
import { consoleAudioEngine } from '../audio/ConsoleAudioEngine';

interface InteractiveEqCanvasProps {
  eq: ParametricEqState;
  hpfEnabled?: boolean;
  hpfFreq?: number;
  geq?: GraphicEqState;
  accentColor?: string;
  selectedBandIndex: number;
  onSelectBand: (idx: number) => void;
  onChangeBand: (idx: number, patch: Partial<EqBand>) => void;
}

const BAND_COLORS = ['#ef4444', '#f59e0b', '#22c55e', '#38bdf8'];
const GRID_FREQS = [30, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 16000];
const GRID_GAINS = [-12, -6, 0, 6, 12];

const MIN_FREQ = 20;
const MAX_FREQ = 20000;
const MAX_DB_VIEW = 18;

export const InteractiveEqCanvas: React.FC<InteractiveEqCanvasProps> = ({
  eq,
  hpfEnabled = false,
  hpfFreq = 80,
  geq,
  accentColor = '#38bdf8',
  selectedBandIndex,
  onSelectBand,
  onChangeBand,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 460, height: 180 });
  const draggingBandRef = useRef<number | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{ freq: number; db: number } | null>(null);

  // Latest props in ref so animation loop stays clean without re-subscribing
  const propsRef = useRef({ eq, hpfEnabled, hpfFreq, geq, accentColor, selectedBandIndex });
  propsRef.current = { eq, hpfEnabled, hpfFreq, geq, accentColor, selectedBandIndex };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 50 && rect.height > 50) {
        setSize({ width: Math.floor(rect.width), height: Math.floor(rect.height) });
      }
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const freqToX = (f: number, w: number) => {
    const clamped = Math.max(MIN_FREQ, Math.min(MAX_FREQ, f));
    return (Math.log10(clamped / MIN_FREQ) / Math.log10(MAX_FREQ / MIN_FREQ)) * w;
  };

  const xToFreq = (x: number, w: number) => {
    const norm = Math.max(0, Math.min(1, x / w));
    return MIN_FREQ * Math.pow(MAX_FREQ / MIN_FREQ, norm);
  };

  const dbToY = (db: number, h: number) => {
    const clamped = Math.max(-MAX_DB_VIEW, Math.min(MAX_DB_VIEW, db));
    return h * 0.5 - (clamped / MAX_DB_VIEW) * (h * 0.45);
  };

  const yToDb = (y: number, h: number) => {
    const raw = ((h * 0.5 - y) / (h * 0.45)) * MAX_DB_VIEW;
    return Math.max(-15, Math.min(15, raw));
  };

  useEffect(() => {
    let rafId = 0;

    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = window.devicePixelRatio || 1;
        const w = size.width;
        const h = size.height;
        if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
          canvas.width = Math.floor(w * dpr);
          canvas.height = Math.floor(h * dpr);
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);

          const { eq: curEq, hpfEnabled: curHpfOn, hpfFreq: curHpfFreq, geq: curGeq, accentColor: curAccent, selectedBandIndex: selIdx } = propsRef.current;

          // Background LCD
          ctx.fillStyle = '#090d14';
          ctx.fillRect(0, 0, w, h);

          // Frequency Grid
          ctx.font = '9px monospace';
          ctx.textAlign = 'center';
          for (const f of GRID_FREQS) {
            const x = freqToX(f, w);
            ctx.strokeStyle = f === 100 || f === 1000 || f === 10000 ? '#1e2736' : '#141a24';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, h);
            ctx.stroke();

            ctx.fillStyle = '#526075';
            const label = f >= 1000 ? `${f / 1000}k` : `${f}`;
            ctx.fillText(label, Math.max(14, Math.min(w - 14, x)), h - 4);
          }

          // Gain Grid
          ctx.textAlign = 'left';
          for (const g of GRID_GAINS) {
            const y = dbToY(g, h);
            ctx.strokeStyle = g === 0 ? '#2b3648' : '#141a24';
            ctx.lineWidth = g === 0 ? 1.2 : 1;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();

            ctx.fillStyle = g === 0 ? '#7888a0' : '#475569';
            ctx.fillText(`${g > 0 ? '+' : ''}${g}`, 4, y - 2);
          }

          // Live FFT RTA Spectrum behind EQ curve
          const bins = consoleAudioEngine.meters.rtaBins;
          const sampleRate = consoleAudioEngine.getContext()?.sampleRate ?? 48000;
          const binHz = sampleRate / (bins.length * 2);

          ctx.beginPath();
          ctx.moveTo(0, h);
          const rtaSteps = 96;
          for (let i = 0; i <= rtaSteps; i++) {
            const x = (i / rtaSteps) * w;
            const f = xToFreq(x, w);
            const binIdx = Math.max(1, Math.min(bins.length - 1, Math.round(f / binHz)));
            const dbVal = bins[binIdx];
            const norm = Math.max(0, Math.min(1, (dbVal + 92) / 86));
            const y = h - norm * (h * 0.9);
            ctx.lineTo(x, y);
          }
          ctx.lineTo(w, h);
          ctx.closePath();

          const rtaGrad = ctx.createLinearGradient(0, 0, 0, h);
          rtaGrad.addColorStop(0, `${curAccent}45`);
          rtaGrad.addColorStop(1, `${curAccent}05`);
          ctx.fillStyle = rtaGrad;
          ctx.fill();

          ctx.strokeStyle = `${curAccent}55`;
          ctx.lineWidth = 1;
          ctx.stroke();

          // HPF Marker Line
          if (curHpfOn) {
            const hx = freqToX(curHpfFreq, w);
            ctx.save();
            ctx.setLineDash([4, 3]);
            ctx.strokeStyle = '#38bdf888';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(hx, 0);
            ctx.lineTo(hx, h);
            ctx.stroke();
            ctx.restore();
            ctx.fillStyle = '#38bdf8';
            ctx.font = 'bold 9px monospace';
            ctx.fillText(`HPF ${Math.round(curHpfFreq)}Hz`, hx + 4, 12);
          }

          // Combined EQ Response Curve
          const curvePts = 140;
          ctx.beginPath();
          for (let i = 0; i <= curvePts; i++) {
            const x = (i / curvePts) * w;
            const f = xToFreq(x, w);
            const db = computeTotalEqResponseDb(curEq, f, curHpfOn, curHpfFreq, curGeq, sampleRate);
            const y = dbToY(db, h);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }

          // Fill curve relative to 0 dB line
          const zeroY = dbToY(0, h);
          ctx.strokeStyle = curEq.enabled || (curGeq?.enabled ?? false) ? curAccent : '#475569';
          ctx.lineWidth = 2.2;
          ctx.shadowColor = curAccent;
          ctx.shadowBlur = curEq.enabled ? 6 : 0;
          ctx.stroke();
          ctx.shadowBlur = 0;

          ctx.lineTo(w, zeroY);
          ctx.lineTo(0, zeroY);
          ctx.closePath();
          ctx.fillStyle = curEq.enabled ? `${curAccent}1f` : '#ffffff08';
          ctx.fill();

          // Draggable Parametric Band Nodes
          curEq.bands.forEach((band, idx) => {
            const bx = freqToX(band.frequency, w);
            const by = dbToY(band.enabled && curEq.enabled ? band.gain : 0, h);
            const col = BAND_COLORS[idx];
            const isSel = idx === selIdx;

            // Vertical stem
            ctx.strokeStyle = `${col}55`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(bx, zeroY);
            ctx.lineTo(bx, by);
            ctx.stroke();

            // Outer glow ring if selected
            if (isSel) {
              ctx.beginPath();
              ctx.arc(bx, by, 10, 0, Math.PI * 2);
              ctx.fillStyle = `${col}33`;
              ctx.fill();
            }

            ctx.beginPath();
            ctx.arc(bx, by, isSel ? 7 : 5.5, 0, Math.PI * 2);
            ctx.fillStyle = band.enabled && curEq.enabled ? col : '#334155';
            ctx.fill();
            ctx.strokeStyle = '#090d14';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            ctx.fillStyle = '#090d14';
            ctx.font = 'bold 8px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(String(idx + 1), bx, by + 3);
          });

          ctx.restore();
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [size]);

  const getLocalCoords = (e: React.PointerEvent<HTMLCanvasElement> | React.WheelEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const findNearestBand = (x: number, y: number): number | null => {
    let bestIdx: number | null = null;
    let bestDist = 22;
    eq.bands.forEach((band, idx) => {
      const bx = freqToX(band.frequency, size.width);
      const by = dbToY(band.gain, size.height);
      const d = Math.hypot(x - bx, y - by);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = idx;
      }
    });
    return bestIdx;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = getLocalCoords(e);
    const hit = findNearestBand(x, y);
    if (hit !== null) {
      e.currentTarget.setPointerCapture(e.pointerId);
      draggingBandRef.current = hit;
      onSelectBand(hit);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = getLocalCoords(e);
    const freq = xToFreq(x, size.width);
    const db = yToDb(y, size.height);
    setHoverInfo({ freq, db });

    const idx = draggingBandRef.current;
    if (idx !== null) {
      const clampedFreq = Math.max(25, Math.min(18000, freq));
      const clampedGain = Math.max(-15, Math.min(15, Math.round(db * 10) / 10));
      onChangeBand(idx, { frequency: clampedFreq, gain: clampedGain, enabled: true });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (draggingBandRef.current !== null) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      draggingBandRef.current = null;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const { x, y } = getLocalCoords(e);
    const targetIdx = findNearestBand(x, y) ?? selectedBandIndex;
    const band = eq.bands[targetIdx];
    if (!band) return;
    const nextQ = Math.max(0.4, Math.min(10, band.q * (e.deltaY < 0 ? 1.12 : 0.89)));
    onSelectBand(targetIdx);
    onChangeBand(targetIdx, { q: Math.round(nextQ * 100) / 100 });
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full min-h-[155px] rounded-md overflow-hidden border border-zinc-800 console-lcd select-none"
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => setHoverInfo(null)}
        onWheel={handleWheel}
        className="w-full h-full block cursor-crosshair touch-none"
      />
      <div className="absolute top-1.5 right-2 flex items-center gap-2 pointer-events-none">
        {hoverInfo && (
          <span className="px-1.5 py-0.5 rounded bg-zinc-950/80 text-[9px] font-mono text-zinc-300 border border-zinc-800">
            {formatFreq(hoverInfo.freq)} · {hoverInfo.db > 0 ? '+' : ''}
            {hoverInfo.db.toFixed(1)} dB
          </span>
        )}
        <span className="px-1.5 py-0.5 rounded bg-zinc-950/80 text-[9px] font-mono text-sky-400 border border-zinc-800">
          RTA LIVE
        </span>
      </div>
    </div>
  );
};
