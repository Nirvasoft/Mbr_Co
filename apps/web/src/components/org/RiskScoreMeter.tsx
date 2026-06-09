import React, { useEffect, useRef } from 'react';

interface RiskScoreMeterProps {
  score: number;       // 0-100
  riskLevel?: string;
  size?: number;       // px diameter
  animated?: boolean;
}

const LEVEL_COLORS: Record<string, { stroke: string; fill: string; label: string }> = {
  LOW:      { stroke: '#10d9a0', fill: 'rgba(16,217,160,0.12)', label: 'Low Risk' },
  MEDIUM:   { stroke: '#f59e0b', fill: 'rgba(245,158,11,0.12)', label: 'Medium Risk' },
  HIGH:     { stroke: '#f97316', fill: 'rgba(249,115,22,0.12)', label: 'High Risk' },
  CRITICAL: { stroke: '#ef4444', fill: 'rgba(239,68,68,0.12)',  label: 'Critical Risk' },
};

function getRiskLevel(score: number): string {
  if (score < 30) return 'LOW';
  if (score < 60) return 'MEDIUM';
  if (score < 80) return 'HIGH';
  return 'CRITICAL';
}

export function RiskScoreMeter({ score, riskLevel, size = 160, animated = true }: RiskScoreMeterProps) {
  const level = riskLevel || getRiskLevel(score);
  const colors = LEVEL_COLORS[level] || LEVEL_COLORS.LOW;

  const strokeRef = useRef<SVGCircleElement>(null);
  const displayRef = useRef<HTMLSpanElement>(null);

  const R      = (size / 2) - 14;
  const cx     = size / 2;
  const cy     = size / 2;
  const circumference = 2 * Math.PI * R;
  // Arc covers 270° (from 135° to 405°), starting bottom-left going clockwise
  const arcLength = circumference * 0.75;
  const offset    = arcLength * (1 - score / 100);

  useEffect(() => {
    if (!animated || !strokeRef.current || !displayRef.current) return;

    const el = strokeRef.current;
    el.style.strokeDashoffset = String(arcLength); // start at 0%

    const start = performance.now();
    const duration = 900;
    let frameId = 0;

    const animate = (now: number) => {
      const t = Math.min((now - start) / duration, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      const currentOffset = arcLength - ease * (arcLength - offset);
      el.style.strokeDashoffset = String(currentOffset);
      if (displayRef.current) {
        displayRef.current.textContent = String(Math.round(ease * score));
      }
      if (t < 1) frameId = requestAnimationFrame(animate);
    };
    frameId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frameId);
  }, [score, animated]);

  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {/* Background arc */}
        <circle
          cx={cx} cy={cy} r={R}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth={10}
          strokeDasharray={`${arcLength} ${circumference}`}
          strokeDashoffset={0}
          strokeLinecap="round"
          transform={`rotate(135 ${cx} ${cy})`}
        />
        {/* Score arc */}
        <circle
          ref={strokeRef}
          cx={cx} cy={cy} r={R}
          fill="none"
          stroke={colors.stroke}
          strokeWidth={10}
          strokeDasharray={`${arcLength} ${circumference}`}
          strokeDashoffset={animated ? arcLength : offset}
          strokeLinecap="round"
          transform={`rotate(135 ${cx} ${cy})`}
          style={{
            filter: `drop-shadow(0 0 6px ${colors.stroke})`,
            transition: animated ? 'none' : 'stroke-dashoffset 0.8s ease',
          }}
        />
      </svg>
      {/* Center text */}
      <div style={{
        position: 'absolute', inset: 0,
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        background: colors.fill,
        borderRadius: '50%',
        margin: 10,
      }}>
        <span
          ref={displayRef}
          style={{ fontSize: size * 0.22, fontWeight: 800, color: colors.stroke, lineHeight: 1 }}
        >
          {animated ? 0 : score}
        </span>
        <span style={{ fontSize: size * 0.1, color: colors.stroke, fontWeight: 600, marginTop: 2 }}>
          {colors.label}
        </span>
      </div>
    </div>
  );
}
