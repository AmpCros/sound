import React, { useEffect, useRef } from 'react';
import { MIN_DB } from '../audio/dspMath';

interface MeterBarProps {
  getLevelDb: () => number;
  getRightLevelDb?: () => number;
  width?: number;
  height?: number;
  mode?: 'level' | 'gr'; // 'level' = bottom-up green/yellow/red; 'gr' = top-down amber/red gain reduction
  maxGrDb?: number; // e.g. 24 or 40
}

export const MeterBar: React.FC<MeterBarProps> = ({
  getLevelDb,
  getRightLevelDb,
  width = 10,
  height = 175,
  mode = 'level',
  maxGrDb = 24,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const peakLRef = useRef(MIN_DB);
  const peakRRef = useRef(MIN_DB);
  const smoothLRef = useRef(MIN_DB);
  const smoothRRef = useRef(MIN_DB);
  const holdLRef = useRef(0);
  const holdRRef = useRef(0);

  useEffect(() => {
    let rafId = 0;
    const isStereo = Boolean(getRightLevelDb);

    const drawBar = (
      ctx: CanvasRenderingContext2D,
      x: number,
      barW: number,
      db: number,
      peakDb: number
    ) => {
      const segments = Math.max(12, Math.floor(height / 5));
      const segH = height / segments;
      const gap = 1;

      if (mode === 'gr') {
        // Gain reduction: db is <= 0 (e.g. -6 dB). Top-down orange/red bars
        const gr = Math.max(0, Math.min(maxGrDb, -db));
        const activeCount = Math.round((gr / maxGrDb) * segments);
        for (let i = 0; i < segments; i++) {
          const y = i * segH;
          const lit = i < activeCount;
          const frac = i / segments;
          if (lit) {
            ctx.fillStyle = frac > 0.65 ? '#ef4444' : '#f59e0b';
          } else {
            ctx.fillStyle = '#1b1f29';
          }
          ctx.fillRect(x, y + gap * 0.5, barW, Math.max(1, segH - gap));
        }
        return;
      }

      // Level meter: -60 dB to +6 dB
      const norm = Math.max(0, Math.min(1, (db + 60) / 66));
      const peakNorm = Math.max(0, Math.min(1, (peakDb + 60) / 66));
      const activeSegs = Math.round(norm * segments);
      const peakSeg = Math.round(peakNorm * segments) - 1;

      for (let i = 0; i < segments; i++) {
        const y = height - (i + 1) * segH;
        const segDb = -60 + (i / segments) * 66;
        const lit = i < activeSegs || (i === peakSeg && peakDb > -58);

        if (lit) {
          if (segDb >= 0) ctx.fillStyle = '#ef4444';
          else if (segDb >= -10) ctx.fillStyle = '#facc15';
          else ctx.fillStyle = '#22c55e';
        } else {
          if (segDb >= 0) ctx.fillStyle = '#2b1519';
          else if (segDb >= -10) ctx.fillStyle = '#272315';
          else ctx.fillStyle = '#13221a';
        }
        ctx.fillRect(x, y + gap * 0.5, barW, Math.max(1, segH - gap));
      }
    };

    const tick = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, width, height);
          const rawL = getLevelDb();

          if (mode === 'gr') {
            // Smooth GR slightly
            smoothLRef.current = rawL < smoothLRef.current ? rawL : smoothLRef.current * 0.8 + rawL * 0.2;
            drawBar(ctx, 0, width, smoothLRef.current, 0);
          } else {
            // Fast attack, smooth ballistics decay
            smoothLRef.current =
              rawL > smoothLRef.current ? rawL : Math.max(MIN_DB, smoothLRef.current - 1.4);
            if (rawL >= peakLRef.current) {
              peakLRef.current = rawL;
              holdLRef.current = 35;
            } else if (holdLRef.current > 0) {
              holdLRef.current--;
            } else {
              peakLRef.current = Math.max(MIN_DB, peakLRef.current - 0.9);
            }

            if (isStereo && getRightLevelDb) {
              const rawR = getRightLevelDb();
              smoothRRef.current =
                rawR > smoothRRef.current ? rawR : Math.max(MIN_DB, smoothRRef.current - 1.4);
              if (rawR >= peakRRef.current) {
                peakRRef.current = rawR;
                holdRRef.current = 35;
              } else if (holdRRef.current > 0) {
                holdRRef.current--;
              } else {
                peakRRef.current = Math.max(MIN_DB, peakRRef.current - 0.9);
              }
              const half = Math.floor((width - 2) / 2);
              drawBar(ctx, 0, half, smoothLRef.current, peakLRef.current);
              drawBar(ctx, half + 2, width - half - 2, smoothRRef.current, peakRRef.current);
            } else {
              drawBar(ctx, 0, width, smoothLRef.current, peakLRef.current);
            }
          }
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [getLevelDb, getRightLevelDb, width, height, mode, maxGrDb]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className="rounded-[2px] bg-[#0a0c10] shrink-0"
      style={{ width, height }}
    />
  );
};
