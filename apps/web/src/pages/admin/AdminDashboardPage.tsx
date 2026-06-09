import React, { useState, useEffect, useCallback } from 'react';
import { useAuthStore } from '../../store/auth.store';
import { dashboardApi, DashboardKpis, StatusBreakdown, AuditLogEntry, TaskQueueItem } from '../../api/admin.api';

// ============================================================
// Helpers
// ============================================================

function fmtCurrency(n: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n);
}

function fmtNum(n: number) { return n.toLocaleString(); }

function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return new Date(dateStr).toLocaleDateString();
}

const ACTION_COLORS: Record<string, string> = {
  APPROVED: '#4ade80', REJECTED: '#f87171', CREATED: '#4f72fa',
  UPDATED: '#fbbf24', ISSUED: '#a78bfa', REVOKED: '#f87171',
};
function actionColor(a: string) {
  const k = Object.keys(ACTION_COLORS).find(k => a.includes(k));
  return k ? ACTION_COLORS[k] : '#64748b';
}

// Status colors for donut
const STATUS_COLORS: Record<string, string> = {
  DRAFT: '#64748b', SUBMITTED: '#4f72fa', UNDER_REVIEW: '#fbbf24',
  PENDING_DOCS: '#fb923c', APPROVED: '#4ade80', ISSUED: '#a78bfa',
  REJECTED: '#f87171', CANCELLED: '#475569', REWORK_REQUIRED: '#ef4444',
};

// ============================================================
// KPI Card
// ============================================================

interface KpiCardProps {
  id: string; label: string; value: string | number; sub?: string;
  icon: string; trend?: 'up' | 'down' | 'neutral'; color: string;
}

function KpiCard({ id, label, value, sub, icon, color }: KpiCardProps) {
  return (
    <div id={id} style={{ background: 'rgba(255,255,255,0.03)', border: `1px solid ${color}25`, borderRadius: 16, padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '0.5rem', position: 'relative', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', right: -8, top: -8, fontSize: '3.5rem', opacity: 0.07, lineHeight: 1 }}>{icon}</div>
      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'rgba(230,237,243,0.45)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>{label}</div>
      <div style={{ fontSize: '2rem', fontWeight: 900, color, lineHeight: 1 }}>{value}</div>
      {sub && <div style={{ fontSize: '0.75rem', color: 'rgba(230,237,243,0.35)' }}>{sub}</div>}
    </div>
  );
}

// ============================================================
// SVG Donut Chart
// ============================================================

function DonutChart({ data }: { data: StatusBreakdown[] }) {
  const total = data.reduce((s, d) => s + d.count, 0);
  if (total === 0) return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 200, color: 'rgba(230,237,243,0.3)', fontSize: '0.875rem' }}>No data</div>;

  const R = 70, cx = 90, cy = 90, strokeW = 22;
  const circ = 2 * Math.PI * R;

  let offset = 0;
  const slices = data.map(d => {
    const frac = d.count / total;
    const slice = { frac, offset, status: d.status, count: d.count };
    offset += frac;
    return slice;
  });

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', flexWrap: 'wrap' }}>
      <svg width={180} height={180} style={{ flexShrink: 0 }}>
        {/* Background ring */}
        <circle cx={cx} cy={cy} r={R} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth={strokeW} />
        {slices.map((s, i) => (
          <circle key={i} cx={cx} cy={cy} r={R} fill="none"
            stroke={STATUS_COLORS[s.status] ?? '#64748b'}
            strokeWidth={strokeW}
            strokeDasharray={`${s.frac * circ} ${circ}`}
            strokeDashoffset={-s.offset * circ}
            transform={`rotate(-90 ${cx} ${cy})`}
            style={{ transition: 'stroke-dasharray 0.5s ease' }}
          />
        ))}
        <text x={cx} y={cy - 6} textAnchor="middle" fill="#e6edf3" fontSize={22} fontWeight={800}>{total}</text>
        <text x={cx} y={cy + 12} textAnchor="middle" fill="rgba(230,237,243,0.4)" fontSize={10}>total</text>
      </svg>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', flex: 1, minWidth: 140 }}>
        {slices.filter(s => s.count > 0).map(s => (
          <div key={s.status} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <div style={{ width: 8, height: 8, borderRadius: 2, background: STATUS_COLORS[s.status] ?? '#64748b', flexShrink: 0 }} />
            <span style={{ fontSize: '0.75rem', color: 'rgba(230,237,243,0.6)', flex: 1 }}>{s.status}</span>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#e6edf3' }}>{s.count}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================
// SLA Gauge
// ============================================================

function SlaGauge({ breaches, total }: { breaches: number; total: number }) {
  const ratio = total > 0 ? Math.min(1, breaches / Math.max(total * 0.1, 1)) : 0;
  const health = 100 - Math.round(ratio * 100);
  const color = health >= 90 ? '#4ade80' : health >= 70 ? '#fbbf24' : '#f87171';

  const R = 55, cx = 70, cy = 80;
  const startAngle = Math.PI; // 180°
  const endAngle = 0; // 0°
  const sweep = Math.PI; // semicircle
  const arcEnd = startAngle - ratio * sweep;

  const toXY = (angle: number) => ({
    x: cx + R * Math.cos(angle),
    y: cy - R * Math.sin(angle),
  });

  const start = toXY(startAngle);
  const end = toXY(arcEnd);
  const large = ratio > 0.5 ? 0 : 0;

  return (
    <div style={{ textAlign: 'center' }}>
      <svg width={140} height={90} style={{ overflow: 'visible' }}>
        {/* Background arc */}
        <path d={`M ${toXY(startAngle).x} ${toXY(startAngle).y} A ${R} ${R} 0 0 1 ${toXY(endAngle).x} ${toXY(endAngle).y}`}
          fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={14} strokeLinecap="round" />
        {/* Value arc */}
        {ratio > 0 && (
          <path d={`M ${start.x} ${start.y} A ${R} ${R} 0 ${large} 1 ${end.x} ${end.y}`}
            fill="none" stroke={color} strokeWidth={14} strokeLinecap="round"
            style={{ transition: 'd 0.6s ease' }} />
        )}
        <text x={cx} y={cy - 10} textAnchor="middle" fill={color} fontSize={22} fontWeight={900}>{health}%</text>
        <text x={cx} y={cy + 6} textAnchor="middle" fill="rgba(230,237,243,0.4)" fontSize={9}>SLA HEALTH</text>
      </svg>
      <div style={{ fontSize: '0.75rem', color: 'rgba(230,237,243,0.45)', marginTop: '0.25rem' }}>
        {breaches} breach{breaches !== 1 ? 'es' : ''} · {total} total
      </div>
    </div>
  );
}

// ============================================================
// Task Queue Widget  (GAP-4 fix)
// ============================================================

const SLA_WARN_HOURS = 48;   // orange warning
const SLA_BREACH_HOURS = 72; // red breach

const STATUS_BADGE: Record<string, { bg: string; color: string; label: string }> = {
  SUBMITTED:    { bg: 'rgba(79,114,250,0.15)',  color: '#4f72fa',  label: 'Submitted' },
  UNDER_REVIEW: { bg: 'rgba(251,191,36,0.15)',  color: '#fbbf24',  label: 'In Review' },
  PENDING_DOCS: { bg: 'rgba(251,146,60,0.15)',  color: '#fb923c',  label: 'Docs Needed' },
};

function TaskQueueWidget({ items, loading }: { items: TaskQueueItem[]; loading: boolean }) {
  return (
    <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 16, padding: '1.25rem' }}>
      <div style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: '1rem', color: 'rgba(230,237,243,0.8)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span>🗂️ Priority Queue</span>
        <span style={{ fontSize: '0.75rem', color: 'rgba(230,237,243,0.4)', fontWeight: 400 }}>Oldest pending first</span>
      </div>

      {loading && items.length === 0 && (
        <div style={{ padding: '1.5rem', textAlign: 'center', color: 'rgba(230,237,243,0.3)', fontSize: '0.875rem' }}>Loading queue…</div>
      )}
      {!loading && items.length === 0 && (
        <div style={{ padding: '1.5rem', textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>✅</div>
          <p style={{ color: 'rgba(230,237,243,0.35)', margin: 0, fontSize: '0.8125rem' }}>Queue is clear</p>
        </div>
      )}

      {items.map((item, idx) => {
        const slaColor = item.ageHours >= SLA_BREACH_HOURS ? '#f87171'
          : item.ageHours >= SLA_WARN_HOURS ? '#fbbf24'
          : '#4ade80';
        const badge = STATUS_BADGE[item.status] ?? { bg: 'rgba(255,255,255,0.08)', color: '#e6edf3', label: item.status };

        return (
          <div key={item.id} id={`task-queue-item-${idx}`}
            style={{ padding: '0.75rem', borderRadius: 10, background: 'rgba(255,255,255,0.025)', marginBottom: '0.5rem', display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
            {/* SLA age indicator */}
            <div style={{ width: 4, borderRadius: 4, alignSelf: 'stretch', background: slaColor, flexShrink: 0 }} />

            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap', marginBottom: '0.25rem' }}>
                <span style={{ fontSize: '0.8125rem', fontWeight: 700, fontFamily: 'monospace', color: '#e6edf3' }}>{item.refNumber}</span>
                <span style={{ padding: '0.15rem 0.5rem', borderRadius: 100, fontSize: '0.65rem', fontWeight: 700, background: badge.bg, color: badge.color }}>{badge.label}</span>
              </div>
              <div style={{ fontSize: '0.75rem', color: 'rgba(230,237,243,0.5)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {item.organization?.name ?? 'Unknown org'}
              </div>
            </div>

            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: slaColor }}>{item.ageHours}h</div>
              <div style={{ fontSize: '0.65rem', color: 'rgba(230,237,243,0.3)' }}>age</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ============================================================
// Activity Feed Item
// ============================================================

function ActivityItem({ log }: { log: AuditLogEntry }) {
  return (
    <div style={{ display: 'flex', gap: '0.75rem', padding: '0.625rem 0', borderBottom: '1px solid rgba(255,255,255,0.04)', alignItems: 'flex-start' }}>
      <div style={{ width: 8, height: 8, borderRadius: '50%', background: actionColor(log.action), flexShrink: 0, marginTop: 5 }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'baseline', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#e6edf3' }}>{log.user?.email ?? 'System'}</span>
          <span style={{ padding: '0.1rem 0.4rem', borderRadius: 100, fontSize: '0.65rem', fontWeight: 700, background: `${actionColor(log.action)}18`, color: actionColor(log.action) }}>{log.action.replace(/_/g, ' ')}</span>
        </div>
        {log.entityType && <div style={{ fontSize: '0.75rem', color: 'rgba(230,237,243,0.4)', marginTop: '0.15rem' }}>{log.entityType} {log.entityId ? `#${log.entityId.slice(0, 8)}` : ''}</div>}
      </div>
      <div style={{ fontSize: '0.7rem', color: 'rgba(230,237,243,0.3)', flexShrink: 0 }}>{timeAgo(log.createdAt)}</div>
    </div>
  );
}

// ============================================================
// Main Dashboard
// ============================================================

export default function AdminDashboardPage() {
  const { accessToken: token } = useAuthStore() as any;
  const [kpis, setKpis] = useState<DashboardKpis | null>(null);
  const [breakdown, setBreakdown] = useState<StatusBreakdown[]>([]);
  const [activity, setActivity] = useState<AuditLogEntry[]>([]);
  const [taskQueue, setTaskQueue] = useState<TaskQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastRefresh, setLastRefresh] = useState(new Date());

  const load = useCallback(async () => {
    
    setLoading(true); setError('');
    try {
      const [k, b, a, q] = await Promise.all([
        dashboardApi.kpis(),
        dashboardApi.statusBreakdown(),
        dashboardApi.activity(20),
        dashboardApi.taskQueue(10),
      ]);
      setKpis(k); setBreakdown(b); setActivity(a); setTaskQueue(q);
      setLastRefresh(new Date());
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }, [token]);

  useEffect(() => { load(); }, [load]);
  // Auto-refresh every 60s
  useEffect(() => {
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [load]);

  return (
    <>
      <style>{`
        @keyframes fadeUp { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:translateY(0)} }
        @keyframes spin { to{transform:rotate(360deg)} }
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.5} }
      `}</style>

      <div className="page-container" style={{ animation: 'fadeUp 0.3s ease' }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: '0 0 0.25rem', display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
              🏛️ Admin Dashboard
              {loading && <div style={{ width: 16, height: 16, border: '2px solid rgba(79,114,250,0.2)', borderTopColor: '#4f72fa', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />}
            </h1>
            <p style={{ margin: 0, color: 'rgba(230,237,243,0.45)', fontSize: '0.875rem' }}>
              Last updated {lastRefresh.toLocaleTimeString()}
            </p>
          </div>
          <button onClick={load} disabled={loading}
            style={{ padding: '0.625rem 1.25rem', background: 'rgba(79,114,250,0.1)', border: '1px solid rgba(79,114,250,0.25)', borderRadius: 9, color: '#4f72fa', fontWeight: 700, fontSize: '0.8125rem', cursor: loading ? 'not-allowed' : 'pointer', fontFamily: 'inherit', opacity: loading ? 0.6 : 1 }}>
            ↺ Refresh
          </button>
        </div>

        {error && <div style={{ padding: '0.875rem', background: 'rgba(220,53,69,0.1)', border: '1px solid rgba(220,53,69,0.25)', borderRadius: 10, color: '#f87171', fontSize: '0.875rem', marginBottom: '1rem' }}>{error}</div>}

        {/* KPI Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
          <KpiCard id="kpi-applications" label="Applications Today" value={kpis ? fmtNum(kpis.applicationsToday) : '—'} icon="📋" color="#4f72fa" sub="New submissions" />
          <KpiCard id="kpi-pending" label="Pending Approvals" value={kpis ? fmtNum(kpis.pendingApprovals) : '—'} icon="⏳" color="#fbbf24" sub="Awaiting review" />
          <KpiCard id="kpi-sla" label="SLA Breaches" value={kpis ? fmtNum(kpis.slaBreaches) : '—'} icon="⚠️" color={kpis && kpis.slaBreaches > 0 ? '#f87171' : '#4ade80'} sub="Over 3 days" />
          <KpiCard id="kpi-revenue" label="Revenue Today" value={kpis ? fmtCurrency(kpis.revenueToday) : '—'} icon="💰" color="#4ade80" sub="Paid invoices" />
          <KpiCard id="kpi-members" label="Active Members" value={kpis ? fmtNum(kpis.memberCount) : '—'} icon="👥" color="#a78bfa" sub="Total active" />
          <KpiCard id="kpi-orgs" label="Active Orgs" value={kpis ? fmtNum(kpis.activeOrgs) : '—'} icon="🏢" color="#22d3ee" sub="Organisations" />
        </div>

        {/* Charts row: donut + SLA gauge */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
          {/* Application status donut */}
          <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 16, padding: '1.25rem', gridColumn: 'span 2' }}>
            <div style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: '1rem', color: 'rgba(230,237,243,0.8)' }}>📊 Application Status</div>
            <DonutChart data={breakdown} />
          </div>

          {/* SLA gauge */}
          <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 16, padding: '1.25rem', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
            <div style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: '1rem', color: 'rgba(230,237,243,0.8)', alignSelf: 'flex-start' }}>⚡ SLA Performance</div>
            {kpis ? (
              <SlaGauge breaches={kpis.slaBreaches} total={kpis.applicationsToday + kpis.pendingApprovals} />
            ) : (
              <div style={{ color: 'rgba(230,237,243,0.3)', fontSize: '0.875rem' }}>Loading…</div>
            )}
          </div>
        </div>

        {/* Task Queue + Activity feed — side by side */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          {/* GAP-4: Task Queue Widget */}
          <TaskQueueWidget items={taskQueue} loading={loading} />

          {/* Activity feed */}
          <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 16, padding: '1.25rem' }}>
            <div style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: '1rem', color: 'rgba(230,237,243,0.8)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>📡 Recent Activity</span>
              <a href="/admin/audit-logs" style={{ fontSize: '0.75rem', color: '#4f72fa', textDecoration: 'none', fontWeight: 600 }}>View all →</a>
            </div>
            {loading && activity.length === 0 ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: 'rgba(230,237,243,0.3)', fontSize: '0.875rem' }}>Loading activity…</div>
            ) : activity.length === 0 ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: 'rgba(230,237,243,0.3)', fontSize: '0.875rem' }}>No recent activity</div>
            ) : (
              <div style={{ maxHeight: 380, overflowY: 'auto' }}>
                {activity.map(log => <ActivityItem key={log.id} log={log} />)}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
