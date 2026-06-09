import React, { useState, useEffect, useCallback } from 'react';


import {
  reportsApi, ReportFilter,
  IssuanceSummary, SlaPerformanceReport, RevenueReport,
  ApprovalPerformanceReport, HsCodeTrendsReport, MemberAnalyticsReport,
  FraudRevocationReport, CustomsIntegrationReport,
} from '../../api/reports.api';

// ============================================================
// Shared primitives
// ============================================================

const CARD = { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 16, padding: '1.25rem' };
const INPUT_S = { padding: '0.5rem 0.75rem', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, color: '#e6edf3', fontSize: '0.8125rem', fontFamily: 'inherit' };
const COLORS = ['#4f72fa','#a78bfa','#34d399','#fbbf24','#f87171','#22d3ee','#fb923c','#ec4899','#84cc16','#06b6d4'];

function StatCard({ label, value, sub, color = '#4f72fa', icon }: { label: string; value: string | number; sub?: string; color?: string; icon?: string }) {
  return (
    <div style={{ ...CARD, position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
      {icon && <div style={{ position: 'absolute', right: -4, top: -4, fontSize: '2.75rem', opacity: 0.07, lineHeight: 1 }}>{icon}</div>}
      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'rgba(230,237,243,0.45)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>{label}</div>
      <div style={{ fontSize: '1.75rem', fontWeight: 900, color, lineHeight: 1.1 }}>{value}</div>
      {sub && <div style={{ fontSize: '0.7rem', color: 'rgba(230,237,243,0.35)' }}>{sub}</div>}
    </div>
  );
}

function LoadingSpinner() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '3rem' }}>
      <div style={{ width: 36, height: 36, border: '3px solid rgba(79,114,250,0.15)', borderTopColor: '#4f72fa', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
    </div>
  );
}

function ErrorBanner({ msg }: { msg: string }) {
  return <div style={{ padding: '0.875rem', background: 'rgba(220,53,69,0.1)', border: '1px solid rgba(220,53,69,0.25)', borderRadius: 10, color: '#f87171', fontSize: '0.875rem', marginBottom: '1rem' }}>{msg}</div>;
}

// ─── SVG Bar Chart ─────────────────────────────────────────────

function BarChart({ data, xKey, yKey, color = '#4f72fa', height = 200 }: { data: any[]; xKey: string; yKey: string; color?: string; height?: number }) {
  if (!data.length) return <div style={{ color: 'rgba(230,237,243,0.3)', textAlign: 'center', padding: '2rem', fontSize: '0.875rem' }}>No data</div>;
  const maxVal = Math.max(...data.map(d => d[yKey] ?? 0), 1);
  const bw = Math.max(8, Math.min(40, (400 / data.length) - 4));
  const gap = (400 - bw * data.length) / (data.length + 1);
  return (
    <svg width="100%" viewBox={`0 0 400 ${height + 30}`} preserveAspectRatio="none" style={{ overflow: 'visible' }}>
      {data.map((d, i) => {
        const barH = Math.max(2, (d[yKey] / maxVal) * height);
        const x = gap + i * (bw + gap);
        return (
          <g key={i}>
            <rect x={x} y={height - barH} width={bw} height={barH} rx={3} fill={color} opacity={0.85} />
            <text x={x + bw / 2} y={height + 16} textAnchor="middle" fill="rgba(230,237,243,0.4)" fontSize={8} fontFamily="monospace">{String(d[xKey]).slice(-5)}</text>
          </g>
        );
      })}
      <text x={0} y={10} fill="rgba(230,237,243,0.3)" fontSize={9} fontFamily="monospace">{maxVal.toLocaleString()}</text>
    </svg>
  );
}

// ─── SVG Donut ─────────────────────────────────────────────────

function MiniDonut({ data, colors }: { data: Array<{ label: string; value: number }>; colors: string[] }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  if (total === 0) return <div style={{ color: 'rgba(230,237,243,0.3)', fontSize: '0.875rem', padding: '1rem', textAlign: 'center' }}>No data</div>;
  const R = 55, cx = 65, cy = 65, sw = 18, circ = 2 * Math.PI * R;
  let offset = 0;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flexWrap: 'wrap' }}>
      <svg width={130} height={130} style={{ flexShrink: 0 }}>
        <circle cx={cx} cy={cy} r={R} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth={sw} />
        {data.map((d, i) => {
          const frac = d.value / total;
          const slice = { frac, offset };
          offset += frac;
          return <circle key={i} cx={cx} cy={cy} r={R} fill="none" stroke={colors[i % colors.length]} strokeWidth={sw} strokeDasharray={`${slice.frac * circ} ${circ}`} strokeDashoffset={-slice.offset * circ} transform={`rotate(-90 ${cx} ${cy})`} />;
        })}
        <text x={cx} y={cx - 5} textAnchor="middle" fill="#e6edf3" fontSize={18} fontWeight={800}>{total.toLocaleString()}</text>
        <text x={cx} y={cx + 11} textAnchor="middle" fill="rgba(230,237,243,0.4)" fontSize={9}>total</text>
      </svg>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', flex: 1 }}>
        {data.map((d, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <div style={{ width: 8, height: 8, borderRadius: 2, background: colors[i % colors.length], flexShrink: 0 }} />
            <span style={{ fontSize: '0.75rem', color: 'rgba(230,237,243,0.6)', flex: 1 }}>{d.label}</span>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#e6edf3' }}>{d.value.toLocaleString()}</span>
            <span style={{ fontSize: '0.7rem', color: 'rgba(230,237,243,0.35)' }}>{total > 0 ? `${Math.round((d.value / total) * 100)}%` : ''}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Progress Bar Row ──────────────────────────────────────────

function ProgressRow({ label, value, max, color = '#4f72fa', sub }: { label: string; value: number; max: number; color?: string; sub?: string }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div style={{ marginBottom: '0.625rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
        <span style={{ fontSize: '0.8rem', color: '#e6edf3', fontWeight: 600 }}>{label}</span>
        <span style={{ fontSize: '0.8rem', color, fontWeight: 700 }}>{value.toLocaleString()} {sub && <span style={{ color: 'rgba(230,237,243,0.4)', fontWeight: 400 }}>({sub})</span>}</span>
      </div>
      <div style={{ height: 6, background: 'rgba(255,255,255,0.06)', borderRadius: 3, overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 3, transition: 'width 0.5s ease' }} />
      </div>
    </div>
  );
}

// ============================================================
// Tab components
// ============================================================

// ─── Overview Tab ──────────────────────────────────────────────

function OverviewTab({ issuance, revenue, members }: { issuance: IssuanceSummary | null; revenue: RevenueReport | null; members: MemberAnalyticsReport | null }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: '1rem' }}>
        <StatCard icon="📋" label="Total Applications" value={issuance?.summary.totalApplications.toLocaleString() ?? '—'} color="#4f72fa" />
        <StatCard icon="✅" label="Issued COOs" value={issuance?.summary.totalIssued.toLocaleString() ?? '—'} color="#4ade80" />
        <StatCard icon="📈" label="Approval Rate" value={issuance ? `${issuance.summary.approvalRate}%` : '—'} color="#a78bfa" />
        <StatCard icon="⏱️" label="Avg Processing" value={issuance ? `${issuance.summary.avgProcessingHours}h` : '—'} color="#fbbf24" sub="hours per application" />
        <StatCard icon="💰" label="Revenue Collected" value={revenue ? `$${revenue.summary.totalRevenue.toLocaleString()}` : '—'} color="#34d399" />
        <StatCard icon="👥" label="Active Members" value={members?.summary.active.toLocaleString() ?? '—'} color="#22d3ee" />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
        <div style={{ ...CARD }}>
          <div style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: '1rem', color: 'rgba(230,237,243,0.8)' }}>📊 COO Issuance by Month</div>
          <BarChart data={issuance?.byMonth ?? []} xKey="month" yKey="submitted" color="#4f72fa" />
        </div>
        <div style={{ ...CARD }}>
          <div style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: '1rem', color: 'rgba(230,237,243,0.8)' }}>🥧 By COO Type</div>
          <MiniDonut data={(issuance?.byCooType ?? []).map(t => ({ label: t.cooType, value: t.count }))} colors={COLORS} />
        </div>
      </div>
    </div>
  );
}

// ─── COO Issuance Tab ──────────────────────────────────────────

function IssuanceTab({ data }: { data: IssuanceSummary | null }) {
  if (!data) return null;
  const thStyle = { padding: '0.625rem 0.75rem', textAlign: 'left' as const, color: 'rgba(230,237,243,0.45)', fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase' as const, letterSpacing: '0.06em' };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '1rem' }}>
        <StatCard label="Total Applications" value={data.summary.totalApplications.toLocaleString()} color="#4f72fa" icon="📋" />
        <StatCard label="Issued" value={data.summary.totalIssued.toLocaleString()} color="#4ade80" icon="✅" />
        <StatCard label="Rejected" value={data.summary.totalRejected.toLocaleString()} color="#f87171" icon="❌" />
        <StatCard label="Revoked" value={data.summary.totalRevoked.toLocaleString()} color="#fb923c" icon="🚫" />
        <StatCard label="Approval Rate" value={`${data.summary.approvalRate}%`} color="#a78bfa" icon="📈" />
        <StatCard label="Avg Processing" value={`${data.summary.avgProcessingHours}h`} color="#fbbf24" icon="⏱️" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
        <div style={{ ...CARD }}>
          <div style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: '1rem', color: 'rgba(230,237,243,0.8)' }}>📅 Monthly Volume</div>
          <BarChart data={data.byMonth} xKey="month" yKey="issued" color="#4ade80" />
        </div>
        <div style={{ ...CARD }}>
          <div style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: '1rem', color: 'rgba(230,237,243,0.8)' }}>🥧 COO Type Breakdown</div>
          <MiniDonut data={data.byCooType.map(t => ({ label: t.cooType, value: t.count }))} colors={COLORS} />
        </div>
      </div>

      {/* GAP-1 fix: Destination Table */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
        <div style={{ ...CARD }}>
          <div style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: '1rem', color: 'rgba(230,237,243,0.8)' }}>🌏 By Destination Country</div>
          {data.byDestination.length === 0 ? (
            <div style={{ color: 'rgba(230,237,243,0.3)', textAlign: 'center', padding: '1.5rem', fontSize: '0.875rem' }}>No destination data — populate destinationCountry in formData</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
              {data.byDestination.slice(0, 10).map((d, i) => {
                const maxDest = Math.max(...data.byDestination.map(x => x.count), 1);
                return (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                    <span style={{ fontSize: '0.75rem', fontFamily: 'monospace', color: '#4f72fa', fontWeight: 700, width: 28 }}>{d.country}</span>
                    <span style={{ fontSize: '0.75rem', color: 'rgba(230,237,243,0.6)', flex: 1 }}>{d.countryName}</span>
                    <div style={{ width: 100, height: 6, background: 'rgba(255,255,255,0.06)', borderRadius: 3 }}>
                      <div style={{ width: `${Math.round((d.count / maxDest) * 100)}%`, height: '100%', background: COLORS[i % COLORS.length], borderRadius: 3 }} />
                    </div>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#e6edf3', width: 30, textAlign: 'right' }}>{d.count}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* GAP-2 fix: Inline top-5 HS Codes */}
        <div style={{ ...CARD }}>
          <div style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: '1rem', color: 'rgba(230,237,243,0.8)' }}>🏷️ Top HS Codes (Summary)</div>
          {data.topHsCodes.length === 0 ? (
            <div style={{ color: 'rgba(230,237,243,0.3)', textAlign: 'center', padding: '1.5rem', fontSize: '0.875rem' }}>No HS code items found</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
              {data.topHsCodes.map((h, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.7rem', color: 'rgba(230,237,243,0.35)', width: 18, fontWeight: 700 }}>#{i + 1}</span>
                  <span style={{ fontSize: '0.75rem', fontFamily: 'monospace', color: '#4f72fa', fontWeight: 700, width: 60 }}>{h.hsCode}</span>
                  <span style={{ fontSize: '0.75rem', color: 'rgba(230,237,243,0.5)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{h.description}</span>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#e6edf3' }}>{h.count}</span>
                  <span style={{ fontSize: '0.7rem', color: '#a78bfa' }}>{h.percent}%</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Monthly detail table */}
      <div style={{ ...CARD }}>
        <div style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: '1rem', color: 'rgba(230,237,243,0.8)' }}>📋 Monthly Detail</div>
        <div style={{ overflow: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                {['Month', 'Submitted', 'Issued', 'Rejected', 'Approval %'].map(h => <th key={h} style={thStyle}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {data.byMonth.map((row, i) => (
                <tr key={i} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                  <td style={{ padding: '0.625rem 0.75rem', fontFamily: 'monospace', color: '#e6edf3' }}>{row.month}</td>
                  <td style={{ padding: '0.625rem 0.75rem', color: '#4f72fa', fontWeight: 600 }}>{row.submitted}</td>
                  <td style={{ padding: '0.625rem 0.75rem', color: '#4ade80', fontWeight: 600 }}>{row.issued}</td>
                  <td style={{ padding: '0.625rem 0.75rem', color: '#f87171', fontWeight: 600 }}>{row.rejected}</td>
                  <td style={{ padding: '0.625rem 0.75rem', color: '#a78bfa', fontWeight: 600 }}>{row.submitted > 0 ? `${Math.round((row.issued / row.submitted) * 100)}%` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ─── SLA Tab (GAP-3 fix: shows slaHours) ──────────────────────

function SlaTab({ data }: { data: SlaPerformanceReport | null }) {
  if (!data) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ ...CARD }}>
        <div style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: '1.25rem', color: 'rgba(230,237,243,0.8)' }}>⚡ Per-Step SLA Compliance</div>
        {data.steps.length === 0 && <div style={{ color: 'rgba(230,237,243,0.35)', textAlign: 'center', padding: '2rem', fontSize: '0.875rem' }}>No workflow task data in this period</div>}
        {data.steps.map((s, i) => {
          const color = s.slaComplianceRate >= 95 ? '#4ade80' : s.slaComplianceRate >= 80 ? '#fbbf24' : '#f87171';
          return (
            <div key={i} style={{ padding: '1rem', borderRadius: 10, background: 'rgba(255,255,255,0.025)', marginBottom: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.625rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.875rem', color: '#e6edf3' }}>{s.stepName}</div>
                  {/* GAP-3 fix: now shows slaHours */}
                  <div style={{ fontSize: '0.7rem', color: 'rgba(230,237,243,0.4)', marginTop: '0.15rem' }}>
                    Type: {s.stepType} · SLA: {s.slaHours > 0 ? `${s.slaHours}h` : 'N/A'} · Avg actual: {s.avgDurationHours}h
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.8rem', color: '#f87171' }}>{s.breached} breached</span>
                  <span style={{ fontSize: '0.8rem', color: 'rgba(230,237,243,0.45)' }}>{s.withinSla} within SLA</span>
                  <span style={{ fontSize: '1.25rem', fontWeight: 900, color }}>{s.slaComplianceRate}%</span>
                </div>
              </div>
              <div style={{ height: 8, background: 'rgba(255,255,255,0.06)', borderRadius: 4, overflow: 'hidden' }}>
                <div style={{ width: `${s.slaComplianceRate}%`, height: '100%', background: color, borderRadius: 4, transition: 'width 0.5s ease' }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.375rem', fontSize: '0.7rem', color: 'rgba(230,237,243,0.35)' }}>
                <span>{s.totalTasks} total tasks</span>
                {s.slaHours > 0 && <span style={{ color: s.avgDurationHours > s.slaHours ? '#f87171' : '#4ade80' }}>
                  Avg {s.avgDurationHours}h / {s.slaHours}h SLA target
                </span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Revenue Tab ───────────────────────────────────────────────

function RevenueTab({ data }: { data: RevenueReport | null }) {
  if (!data) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))', gap: '1rem' }}>
        <StatCard label="Total Collected" value={`$${data.summary.totalRevenue.toLocaleString()}`} color="#4ade80" icon="💰" />
        <StatCard label="Invoices" value={data.summary.totalInvoices.toLocaleString()} color="#4f72fa" icon="🧾" />
        <StatCard label="Outstanding" value={`$${Math.round(data.summary.outstandingAmount).toLocaleString()}`} color="#fbbf24" icon="⏳" sub={`${data.summary.outstandingCount} invoices`} />
        <StatCard label="Overdue" value={data.summary.overdueCount.toLocaleString()} color="#f87171" icon="⚠️" sub="past due date" />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '1rem' }}>
        <div style={{ ...CARD }}>
          <div style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: '1rem', color: 'rgba(230,237,243,0.8)' }}>💰 Revenue by Month</div>
          <BarChart data={data.byMonth} xKey="month" yKey="revenue" color="#4ade80" />
        </div>
        <div style={{ ...CARD }}>
          <div style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: '1rem', color: 'rgba(230,237,243,0.8)' }}>📂 By Invoice Type</div>
          {data.byType.map((t, i) => (
            <ProgressRow key={i} label={t.type} value={Math.round(t.revenue)} max={Math.max(...data.byType.map(x => x.revenue), 1)} color={COLORS[i % COLORS.length]} sub={`$${t.revenue.toLocaleString()}`} />
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── HS Code Tab ───────────────────────────────────────────────

function HsCodeTab({ data }: { data: HsCodeTrendsReport | null }) {
  if (!data) return null;
  const maxCount = Math.max(...data.topHsCodes.map(h => h.count), 1);
  const thS = { padding: '0.625rem 0.5rem', textAlign: 'left' as const, color: 'rgba(230,237,243,0.4)', fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase' as const, letterSpacing: '0.05em', whiteSpace: 'nowrap' as const };
  return (
    <div style={{ ...CARD }}>
      <div style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: '0.5rem', color: 'rgba(230,237,243,0.8)' }}>🏷️ Top HS Codes — {data.totalItems.toLocaleString()} total items</div>
      <div style={{ overflow: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
          <thead><tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>{['#','HS Code','Description','Count','Share','Top Origin Rule','Frequency'].map(h => <th key={h} style={thS}>{h}</th>)}</tr></thead>
          <tbody>
            {data.topHsCodes.map((row, i) => (
              <tr key={i} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                <td style={{ padding: '0.625rem 0.5rem', color: 'rgba(230,237,243,0.35)', fontWeight: 700 }}>#{i+1}</td>
                <td style={{ padding: '0.625rem 0.5rem', fontFamily: 'monospace', color: '#4f72fa', fontWeight: 700 }}>{row.hsCode}</td>
                <td style={{ padding: '0.625rem 0.5rem', color: 'rgba(230,237,243,0.6)', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.description}</td>
                <td style={{ padding: '0.625rem 0.5rem', color: '#e6edf3', fontWeight: 600 }}>{row.count.toLocaleString()}</td>
                <td style={{ padding: '0.625rem 0.5rem', color: '#a78bfa', fontWeight: 600 }}>{row.percent}%</td>
                <td style={{ padding: '0.625rem 0.5rem' }}><span style={{ padding: '0.15rem 0.5rem', borderRadius: 100, background: 'rgba(255,255,255,0.07)', color: 'rgba(230,237,243,0.6)', fontSize: '0.7rem', fontFamily: 'monospace' }}>{row.topOriginCriteria}</span></td>
                <td style={{ padding: '0.625rem 0.5rem', minWidth: 100 }}><div style={{ height: 6, background: 'rgba(255,255,255,0.06)', borderRadius: 3 }}><div style={{ width: `${Math.round((row.count/maxCount)*100)}%`, height: '100%', background: COLORS[i%COLORS.length], borderRadius: 3 }} /></div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Member Tab ────────────────────────────────────────────────

function MemberTab({ data }: { data: MemberAnalyticsReport | null }) {
  if (!data) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '1rem' }}>
        <StatCard label="Total Members" value={data.summary.total.toLocaleString()} color="#4f72fa" icon="👥" />
        <StatCard label="Active" value={data.summary.active.toLocaleString()} color="#4ade80" icon="✅" />
        <StatCard label="Expired" value={data.summary.expired.toLocaleString()} color="#f87171" icon="⏰" />
        <StatCard label="Suspended" value={data.summary.suspended.toLocaleString()} color="#fbbf24" icon="🚫" />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
        <div style={{ ...CARD }}><div style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: '1rem', color: 'rgba(230,237,243,0.8)' }}>🥧 By Status</div><MiniDonut data={data.byStatus.map(s => ({ label: s.status, value: s.count }))} colors={COLORS} /></div>
        <div style={{ ...CARD }}><div style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: '1rem', color: 'rgba(230,237,243,0.8)' }}>🏆 By Tier</div><MiniDonut data={data.byTier.map(t => ({ label: t.tier, value: t.count }))} colors={COLORS.slice(2)} /></div>
        <div style={{ ...CARD }}>
          <div style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: '1rem', color: 'rgba(230,237,243,0.8)' }}>📅 Expiry Buckets (Active)</div>
          {[{ label: 'Within 30 days', value: data.expiryBuckets.within30Days, color: '#f87171' }, { label: '30–60 days', value: data.expiryBuckets.within60Days, color: '#fbbf24' }, { label: '60–90 days', value: data.expiryBuckets.within90Days, color: '#4f72fa' }, { label: 'Beyond 90 days', value: data.expiryBuckets.beyond90Days, color: '#4ade80' }].map(b => <ProgressRow key={b.label} label={b.label} value={b.value} max={Math.max(data.summary.active, 1)} color={b.color} />)}
        </div>
      </div>
      <div style={{ ...CARD }}><div style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: '1rem', color: 'rgba(230,237,243,0.8)' }}>📈 New Members by Month</div><BarChart data={data.newMembersByMonth} xKey="month" yKey="count" color="#4f72fa" height={150} /></div>
    </div>
  );
}

// ─── Fraud & Revocation Tab (GAP-5a fix) ──────────────────────

function FraudTab({ data }: { data: FraudRevocationReport | null }) {
  if (!data) return null;
  const thS = { padding: '0.625rem 0.75rem', textAlign: 'left' as const, color: 'rgba(230,237,243,0.45)', fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase' as const, letterSpacing: '0.06em' };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))', gap: '1rem' }}>
        <StatCard label="Total Revocations" value={data.summary.total.toLocaleString()} color="#f87171" icon="🚫" />
        <StatCard label="Revocation Events" value={data.recentAuditEvents.length.toLocaleString()} color="#fbbf24" icon="📋" sub="in selected period" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
        {/* By month */}
        <div style={{ ...CARD }}>
          <div style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: '1rem', color: 'rgba(230,237,243,0.8)' }}>📅 Revocations by Month</div>
          <BarChart data={data.byMonth} xKey="month" yKey="count" color="#f87171" height={140} />
        </div>
        {/* By reason */}
        <div style={{ ...CARD }}>
          <div style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: '1rem', color: 'rgba(230,237,243,0.8)' }}>❓ By Reason</div>
          {data.byReason.length === 0 ? <div style={{ color: 'rgba(230,237,243,0.3)', fontSize: '0.875rem', padding: '1rem' }}>No data</div>
            : data.byReason.map((r, i) => <ProgressRow key={i} label={r.reason} value={r.count} max={Math.max(...data.byReason.map(x => x.count), 1)} color={COLORS[i % COLORS.length]} />)}
        </div>
        {/* By COO type */}
        <div style={{ ...CARD }}>
          <div style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: '1rem', color: 'rgba(230,237,243,0.8)' }}>🥧 By COO Type</div>
          <MiniDonut data={data.byCooType.map(c => ({ label: c.cooType, value: c.count }))} colors={COLORS} />
        </div>
      </div>

      {/* Recent revocations table */}
      <div style={{ ...CARD }}>
        <div style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: '1rem', color: 'rgba(230,237,243,0.8)' }}>🔍 Recent Revocations</div>
        {data.recentRevocations.length === 0 ? <div style={{ color: 'rgba(230,237,243,0.3)', fontSize: '0.875rem', padding: '1rem', textAlign: 'center' }}>No revocations in this period</div> : (
          <div style={{ overflow: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem' }}>
              <thead><tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>{['Certificate No', 'COO Type', 'Issued At', 'Revoked At', 'Reason'].map(h => <th key={h} style={thS}>{h}</th>)}</tr></thead>
              <tbody>
                {data.recentRevocations.map((r, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                    <td style={{ padding: '0.625rem 0.75rem', fontFamily: 'monospace', color: '#f87171', fontWeight: 700 }}>{r.certificateNo}</td>
                    <td style={{ padding: '0.625rem 0.75rem', color: '#4f72fa', fontWeight: 600 }}>{r.cooType}</td>
                    <td style={{ padding: '0.625rem 0.75rem', color: 'rgba(230,237,243,0.5)', fontFamily: 'monospace', fontSize: '0.75rem' }}>{r.issuedAt ? new Date(r.issuedAt).toLocaleDateString() : '—'}</td>
                    <td style={{ padding: '0.625rem 0.75rem', color: '#fbbf24', fontFamily: 'monospace', fontSize: '0.75rem' }}>{r.revokedAt ? new Date(r.revokedAt).toLocaleDateString() : '—'}</td>
                    <td style={{ padding: '0.625rem 0.75rem', color: 'rgba(230,237,243,0.6)', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.revokeReason ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Customs Integration Tab (GAP-5b stub) ─────────────────────

function CustomsTab({ data }: { data: CustomsIntegrationReport | null }) {
  if (!data) return null;
  return (
    <div style={{ ...CARD, textAlign: 'center', padding: '3rem' }}>
      <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🔌</div>
      <div style={{ fontSize: '1.125rem', fontWeight: 800, color: '#e6edf3', marginBottom: '0.75rem' }}>Customs Integration Report</div>
      <div style={{ display: 'inline-block', padding: '0.35rem 1rem', borderRadius: 100, background: 'rgba(251,191,36,0.12)', border: '1px solid rgba(251,191,36,0.3)', color: '#fbbf24', fontSize: '0.8125rem', fontWeight: 700, marginBottom: '1.25rem' }}>Coming Soon — Module 14</div>
      <p style={{ color: 'rgba(230,237,243,0.45)', fontSize: '0.875rem', maxWidth: 480, margin: '0 auto 1.5rem' }}>{data.message}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', justifyContent: 'center' }}>
        {(data.plannedMetrics ?? []).map(m => (
          <span key={m} style={{ padding: '0.35rem 0.875rem', borderRadius: 8, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)', color: 'rgba(230,237,243,0.5)', fontSize: '0.75rem', fontFamily: 'monospace' }}>{m}</span>
        ))}
      </div>
    </div>
  );
}

// ============================================================
// Main Page
// ============================================================

const TABS = [
  { id: 'overview',  label: '🏠 Overview' },
  { id: 'issuance',  label: '📋 COO Issuance' },
  { id: 'sla',       label: '⚡ SLA Performance' },
  { id: 'revenue',   label: '💰 Revenue' },
  { id: 'hscode',    label: '🏷️ HS Codes' },
  { id: 'members',   label: '👥 Members' },
  { id: 'fraud',     label: '🚫 Fraud & Revocation' },  // GAP-5a
  { id: 'customs',   label: '🔌 Customs Integration' }, // GAP-5b
];

function defaultFrom() { const d = new Date(); d.setFullYear(d.getFullYear() - 1); return d.toISOString().slice(0, 10); }
function defaultTo() { return new Date().toISOString().slice(0, 10); }

const CSV_ENDPOINTS: Record<string, string> = {
  issuance: 'coo-issuance-summary', sla: 'sla-performance',
  revenue: 'revenue', hscode: 'hs-code-trends',
  members: 'member-analytics', fraud: 'fraud-revocation',
};

export default function ReportsPage() {
  const [activeTab, setActiveTab] = useState('overview');
  const [from, setFrom] = useState(defaultFrom());
  const [to, setTo] = useState(defaultTo());
  const [cooType, setCooType] = useState('');

  const [issuance, setIssuance] = useState<IssuanceSummary | null>(null);
  const [sla, setSla]           = useState<SlaPerformanceReport | null>(null);
  const [revenue, setRevenue]   = useState<RevenueReport | null>(null);
  const [approval, setApproval] = useState<ApprovalPerformanceReport | null>(null);
  const [hsCodes, setHsCodes]   = useState<HsCodeTrendsReport | null>(null);
  const [members, setMembers]   = useState<MemberAnalyticsReport | null>(null);
  const [fraud, setFraud]       = useState<FraudRevocationReport | null>(null);
  const [customs, setCustoms]   = useState<CustomsIntegrationReport | null>(null);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState('');

  const filter: ReportFilter = { from, to, cooType: cooType || undefined };

  const loadAll = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [i, s, r, a, h, m, f, c] = await Promise.all([
        reportsApi.cooIssuanceSummary(filter),
        reportsApi.slaPerformance(filter),
        reportsApi.revenue(filter),
        reportsApi.approvalPerformance(filter),
        reportsApi.hsCodeTrends(filter),
        reportsApi.memberAnalytics(filter),
        reportsApi.fraudRevocation(filter),
        reportsApi.customsIntegration(filter),
      ]);
      setIssuance(i); setSla(s); setRevenue(r); setApproval(a);
      setHsCodes(h); setMembers(m); setFraud(f); setCustoms(c);
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }, [from, to, cooType]);


  useEffect(() => { loadAll(); }, []);

  const exportCsv = () => {
    const ep = CSV_ENDPOINTS[activeTab];
    if (!ep) return;
    window.open(reportsApi.csvUrl(ep, filter), '_blank');
  };

  return (
    <>
      <style>{`
        @keyframes fadeUp { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:translateY(0)} }
        @keyframes spin { to{transform:rotate(360deg)} }
        .tab-btn:hover { background: rgba(79,114,250,0.1) !important; }
      `}</style>

      <div style={{ animation: 'fadeUp 0.3s ease' }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: '0 0 0.25rem' }}>📊 Reporting & Analytics</h1>
            <p style={{ margin: 0, color: 'rgba(230,237,243,0.45)', fontSize: '0.875rem' }}>Module 13 — Phase 5 · {TABS.length} report types</p>
          </div>
          <div style={{ display: 'flex', gap: '0.625rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <input id="report-from" type="date" style={INPUT_S} value={from} onChange={e => setFrom(e.target.value)} />
            <input id="report-to" type="date" style={INPUT_S} value={to} onChange={e => setTo(e.target.value)} />
            <input id="report-coo-type" placeholder="COO Type" style={{ ...INPUT_S, width: 120 }} value={cooType} onChange={e => setCooType(e.target.value)} />
            <button id="run-report" onClick={loadAll} disabled={loading}
              style={{ padding: '0.5rem 1.25rem', background: 'linear-gradient(135deg,#4f72fa,#7c5cfc)', border: 'none', borderRadius: 8, color: '#fff', fontWeight: 700, fontSize: '0.875rem', cursor: loading ? 'not-allowed' : 'pointer', fontFamily: 'inherit', opacity: loading ? 0.7 : 1 }}>
              {loading ? '…' : '▶ Run'}
            </button>
            {CSV_ENDPOINTS[activeTab] && (
              <button id="export-csv" onClick={exportCsv}
                style={{ padding: '0.5rem 1rem', background: 'rgba(74,222,128,0.1)', border: '1px solid rgba(74,222,128,0.25)', borderRadius: 8, color: '#4ade80', fontWeight: 700, fontSize: '0.8125rem', cursor: 'pointer', fontFamily: 'inherit' }}>
                ⬇ CSV
              </button>
            )}
          </div>
        </div>

        {error && <ErrorBanner msg={error} />}

        {/* Tabs */}
        <div style={{ display: 'flex', gap: '0.25rem', marginBottom: '1.5rem', borderBottom: '1px solid rgba(255,255,255,0.07)', paddingBottom: '0.25rem', flexWrap: 'wrap' }}>
          {TABS.map(tab => (
            <button key={tab.id} className="tab-btn" id={`tab-${tab.id}`} onClick={() => setActiveTab(tab.id)}
              style={{ padding: '0.5rem 1rem', background: activeTab === tab.id ? 'rgba(79,114,250,0.15)' : 'transparent', border: 'none', borderRadius: '8px 8px 0 0', color: activeTab === tab.id ? '#4f72fa' : 'rgba(230,237,243,0.55)', fontWeight: activeTab === tab.id ? 700 : 500, fontSize: '0.8rem', cursor: 'pointer', fontFamily: 'inherit', borderBottom: activeTab === tab.id ? '2px solid #4f72fa' : '2px solid transparent', transition: 'all 0.15s', whiteSpace: 'nowrap' }}>
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab content */}
        {loading ? <LoadingSpinner /> : (
          <>
            {activeTab === 'overview' && <OverviewTab issuance={issuance} revenue={revenue} members={members} />}
            {activeTab === 'issuance' && <IssuanceTab data={issuance} />}
            {activeTab === 'sla'      && <SlaTab data={sla} />}
            {activeTab === 'revenue'  && <RevenueTab data={revenue} />}
            {activeTab === 'hscode'   && <HsCodeTab data={hsCodes} />}
            {activeTab === 'members'  && <MemberTab data={members} />}
            {activeTab === 'fraud'    && <FraudTab data={fraud} />}
            {activeTab === 'customs'  && <CustomsTab data={customs} />}
          </>
        )}
      </div>
    </>
  );
}
