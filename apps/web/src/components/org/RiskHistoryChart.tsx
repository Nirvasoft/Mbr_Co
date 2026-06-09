import React, { useEffect, useRef, useState } from 'react';

// ============================================================
// RiskHistoryChart  (Gap P2 #9)
// Renders a responsive SVG line chart of risk score over time.
// ============================================================

export interface RiskHistoryPoint {
  id:          string;
  riskScore:   number;
  riskLevel:   'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  triggeredBy?: string;
  createdAt:   string;
}

interface Props {
  history:  RiskHistoryPoint[];
  height?:  number;
}

const LEVEL_COLORS: Record<string, string> = {
  LOW:      '#22c55e',
  MEDIUM:   '#f59e0b',
  HIGH:     '#f97316',
  CRITICAL: '#ef4444',
};

const ZONE_BG: { y: number; height: number; color: string; label: string }[] = [
  { y: 0,  height: 30, color: 'rgba(34,197,94,0.07)',   label: 'LOW'      },
  { y: 30, height: 30, color: 'rgba(245,158,11,0.07)',  label: 'MEDIUM'   },
  { y: 60, height: 20, color: 'rgba(249,115,22,0.07)',  label: 'HIGH'     },
  { y: 80, height: 20, color: 'rgba(239,68,68,0.07)',   label: 'CRITICAL' },
];

function formatDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()}/${d.getMonth() + 1}/${String(d.getFullYear()).slice(2)}`;
}

export function RiskHistoryChart({ history, height = 200 }: Props) {
  const svgRef   = useRef<SVGSVGElement>(null);
  const [width, setWidth]     = useState(500);
  const [tooltip, setTooltip] = useState<{ x: number; y: number; point: RiskHistoryPoint } | null>(null);

  useEffect(() => {
    const el = svgRef.current?.parentElement;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth || 500));
    ro.observe(el);
    setWidth(el.clientWidth || 500);
    return () => ro.disconnect();
  }, []);

  if (!history || history.length === 0) {
    return (
      <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center',
        height, color:'#475569', fontSize:'0.85rem', gap:8 }}>
        <span style={{ fontSize:'2rem' }}>📈</span>
        <span>No risk history yet. Recalculate the risk score to start tracking.</span>
      </div>
    );
  }

  const PAD = { top: 24, right: 24, bottom: 36, left: 44 };
  const chartW = width  - PAD.left - PAD.right;
  const chartH = height - PAD.top  - PAD.bottom;

  // Score 0–100 → y coordinate (invert: 0 at top = 100 risk)
  const sy = (score: number) => PAD.top + ((100 - score) / 100) * chartH;
  const sx = (i: number)     => PAD.left + (history.length === 1 ? chartW / 2 : (i / (history.length - 1)) * chartW);

  // Build SVG polyline points
  const points = history.map((p, i) => `${sx(i)},${sy(p.riskScore)}`).join(' ');

  // Area fill (closed path)
  const areaPath = [
    `M ${sx(0)} ${sy(history[0].riskScore)}`,
    ...history.map((p, i) => `L ${sx(i)} ${sy(p.riskScore)}`),
    `L ${sx(history.length - 1)} ${PAD.top + chartH}`,
    `L ${sx(0)} ${PAD.top + chartH}`,
    'Z',
  ].join(' ');

  const lastPoint = history[history.length - 1];
  const strokeColor = LEVEL_COLORS[lastPoint.riskLevel] ?? '#63b3ed';

  return (
    <div style={{ position:'relative', userSelect:'none' }}>
      <svg ref={svgRef} width="100%" height={height} style={{ overflow:'visible', display:'block' }}>
        <defs>
          <linearGradient id="riskAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"   stopColor={strokeColor} stopOpacity="0.25" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.02" />
          </linearGradient>
          <clipPath id="chartClip">
            <rect x={PAD.left} y={PAD.top} width={chartW} height={chartH} />
          </clipPath>
        </defs>

        {/* Zone backgrounds */}
        {ZONE_BG.map((z) => (
          <rect key={z.label}
            x={PAD.left} y={sy(z.y + z.height)} width={chartW} height={(z.height / 100) * chartH}
            fill={z.color} />
        ))}

        {/* Horizontal grid lines */}
        {[0, 25, 50, 75, 100].map((v) => (
          <g key={v}>
            <line x1={PAD.left} y1={sy(v)} x2={PAD.left + chartW} y2={sy(v)}
              stroke="rgba(255,255,255,0.05)" strokeWidth={1} />
            <text x={PAD.left - 6} y={sy(v) + 4} textAnchor="end" fontSize={9} fill="#475569">{v}</text>
          </g>
        ))}

        {/* Area fill */}
        <path d={areaPath} fill="url(#riskAreaGrad)" clipPath="url(#chartClip)" />

        {/* Line */}
        <polyline points={points} fill="none" stroke={strokeColor} strokeWidth={2.5}
          strokeLinejoin="round" strokeLinecap="round" clipPath="url(#chartClip)" />

        {/* Data points + x-axis labels */}
        {history.map((p, i) => (
          <g key={p.id}>
            {/* X label (only first/last/every N) */}
            {(i === 0 || i === history.length - 1 || history.length <= 8 || i % Math.ceil(history.length / 6) === 0) && (
              <text x={sx(i)} y={PAD.top + chartH + 16} textAnchor="middle" fontSize={9} fill="#475569">
                {formatDate(p.createdAt)}
              </text>
            )}

            {/* Hit area + dot */}
            <circle cx={sx(i)} cy={sy(p.riskScore)} r={12} fill="transparent"
              onMouseEnter={() => setTooltip({ x: sx(i), y: sy(p.riskScore), point: p })}
              onMouseLeave={() => setTooltip(null)}
              style={{ cursor: 'crosshair' }} />
            <circle cx={sx(i)} cy={sy(p.riskScore)} r={4} fill={LEVEL_COLORS[p.riskLevel] ?? '#63b3ed'}
              stroke="#1a1f2e" strokeWidth={2}
              style={{ pointerEvents: 'none' }} />
          </g>
        ))}

        {/* Tooltip */}
        {tooltip && (() => {
          const tx = tooltip.x + (tooltip.x > width * 0.7 ? -140 : 10);
          const ty = tooltip.y - 10;
          return (
            <g>
              <rect x={tx} y={ty - 52} width={130} height={58} rx={6}
                fill="#0f1523" stroke="rgba(255,255,255,0.1)" strokeWidth={1} />
              <text x={tx + 10} y={ty - 36} fontSize={10} fill={LEVEL_COLORS[tooltip.point.riskLevel]}>
                {tooltip.point.riskLevel}
              </text>
              <text x={tx + 10} y={ty - 22} fontSize={11} fontWeight="bold" fill="#e2e8f0">
                Score: {tooltip.point.riskScore}
              </text>
              <text x={tx + 10} y={ty - 8} fontSize={9} fill="#64748b">
                {formatDate(tooltip.point.createdAt)} · {tooltip.point.triggeredBy ?? 'MANUAL'}
              </text>
            </g>
          );
        })()}
      </svg>
    </div>
  );
}
