import React, { useRef, useState } from 'react';

interface KnobProps {
  label: string;
  value: number;
  min: number;
  max: number;
  defaultValue?: number;
  step?: number;
  logarithmic?: boolean;
  bipolar?: boolean;
  color?: string;
  size?: number;
  formatValue?: (val: number) => string;
  onChange: (val: number) => void;
  disabled?: boolean;
}

export const Knob: React.FC<KnobProps> = ({
  label,
  value,
  min,
  max,
  defaultValue,
  logarithmic = false,
  bipolar = false,
  color = '#38bdf8',
  size = 44,
  formatValue,
  onChange,
  disabled = false,
}) => {
  const [dragging, setDragging] = useState(false);
  const startY = useRef(0);
  const startNorm = useRef(0);

  const valToNorm = (v: number): number => {
    const clamped = Math.max(min, Math.min(max, v));
    if (logarithmic && min > 0) {
      return Math.log(clamped / min) / Math.log(max / min);
    }
    return (clamped - min) / (max - min);
  };

  const normToVal = (n: number): number => {
    const clamped = Math.max(0, Math.min(1, n));
    if (logarithmic && min > 0) {
      return min * Math.pow(max / min, clamped);
    }
    return min + clamped * (max - min);
  };

  const norm = valToNorm(value);
  const angleDeg = -135 + norm * 270;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    startY.current = e.clientY;
    startNorm.current = norm;
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || disabled) return;
    const sensitivity = e.shiftKey ? 450 : 150;
    const delta = (startY.current - e.clientY) / sensitivity;
    const nextNorm = Math.max(0, Math.min(1, startNorm.current + delta));
    onChange(normToVal(nextNorm));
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
    const stepNorm = e.shiftKey ? 0.006 : 0.025;
    const nextNorm = Math.max(0, Math.min(1, norm + (e.deltaY < 0 ? stepNorm : -stepNorm)));
    onChange(normToVal(nextNorm));
  };

  const handleDoubleClick = () => {
    if (disabled) return;
    if (defaultValue !== undefined) {
      onChange(defaultValue);
    } else if (bipolar) {
      onChange((min + max) / 2);
    }
  };

  // Arc math
  const r = size / 2 - 4;
  const cx = size / 2;
  const cy = size / 2;
  const polarToCartesian = (deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad),
    };
  };

  const describeArc = (startDeg: number, endDeg: number) => {
    const s = Math.min(startDeg, endDeg);
    const e = Math.max(startDeg, endDeg);
    if (Math.abs(e - s) < 0.5) return '';
    const start = polarToCartesian(s);
    const end = polarToCartesian(e);
    const largeArc = e - s > 180 ? 1 : 0;
    return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 1 ${end.x} ${end.y}`;
  };

  const bgArc = describeArc(-135, 135);
  const valArc = bipolar ? describeArc(0, angleDeg) : describeArc(-135, angleDeg);

  return (
    <div
      className={`flex flex-col items-center select-none ${disabled ? 'opacity-40 pointer-events-none' : ''}`}
      title="Arrastra arriba/abajo (Shift = fino, doble clic = reset)"
    >
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
        onDoubleClick={handleDoubleClick}
        className="relative cursor-ns-resize touch-none"
        style={{ width: size, height: size }}
      >
        <svg width={size} height={size} className="overflow-visible">
          {/* Background track arc */}
          <path
            d={bgArc}
            fill="none"
            stroke="#242b38"
            strokeWidth={3}
            strokeLinecap="round"
          />
          {/* Value LED arc */}
          {valArc && (
            <path
              d={valArc}
              fill="none"
              stroke={color}
              strokeWidth={3}
              strokeLinecap="round"
              style={{ filter: `drop-shadow(0 0 3px ${color}88)` }}
            />
          )}
          {/* Knob metallic body */}
          <circle
            cx={cx}
            cy={cy}
            r={r - 4}
            fill="url(#knobGrad)"
            stroke={dragging ? color : '#363f52'}
            strokeWidth={1.2}
          />
          <defs>
            <radialGradient id="knobGrad" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#3c4456" />
              <stop offset="65%" stopColor="#1c212b" />
              <stop offset="100%" stopColor="#12151c" />
            </radialGradient>
          </defs>
          {/* Indicator notch */}
          <g transform={`rotate(${angleDeg} ${cx} ${cy})`}>
            <line
              x1={cx}
              y1={cy - 3}
              x2={cx}
              y2={cy - (r - 6)}
              stroke={color}
              strokeWidth={2}
              strokeLinecap="round"
            />
          </g>
        </svg>
      </div>
      <span className="text-[10px] font-medium tracking-wider text-zinc-400 uppercase mt-0.5 leading-none">
        {label}
      </span>
      <span className="text-[10px] font-mono tabular-nums text-zinc-200 leading-tight">
        {formatValue ? formatValue(value) : value.toFixed(1)}
      </span>
    </div>
  );
};
