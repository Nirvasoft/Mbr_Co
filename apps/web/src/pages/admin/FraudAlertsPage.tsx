import React, { useState, useEffect, useCallback } from 'react';
import { useAuthStore } from '../../store/auth.store';
import { fraudAlertApi, FraudAlert, AlertStatus, AlertSeverity, FraudAlertType } from '../../api/publicVerify.api';

// ============================================================
// Helpers
// ============================================================

const SEVERITY_META: Record<AlertSeverity, { color: string; bg: string; label: string }> = {
  LOW:      { color: '#4ade80', bg: 'rgba(74,222,128,0.1)',  label: 'Low' },
  MEDIUM:   { color: '#fbbf24', bg: 'rgba(251,191,36,0.1)',  label: 'Medium' },
  HIGH:     { color: '#f87171', bg: 'rgba(248,113,113,0.1)', label: 'High' },
  CRITICAL: { color: '#e879f9', bg: 'rgba(232,121,249,0.1)', label: 'Critical' },
};

const STATUS_META: Record<AlertStatus, { color: string; bg: string; label: string }> = {
  OPEN:          { color: '#f87171', bg: 'rgba(248,113,113,0.1)', label: 'Open' },
  INVESTIGATING: { color: '#fbbf24', bg: 'rgba(251,191,36,0.1)',  label: 'Investigating' },
  RESOLVED:      { color: '#4ade80', bg: 'rgba(74,222,128,0.1)',  label: 'Resolved' },
  DISMISSED:     { color: '#94a3b8', bg: 'rgba(148,163,184,0.1)', label: 'Dismissed' },
};

const TYPE_LABELS: Record<FraudAlertType, string> = {
  DUPLICATE_CLAIM:      'Duplicate Claim',
  HIGH_FREQUENCY_SCAN:  'High Frequency Scan',
  INVALID_QR:           'Invalid QR',
  REVOKED_IN_USE:       'Revoked in Use',
  TAMPERED_DATA:        'Tampered Data',
};

function Badge({ value, meta }: { value: string; meta?: { color: string; bg: string; label: string } }) {
  const m = meta ?? { color: '#94a3b8', bg: 'rgba(148,163,184,0.1)', label: value };
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', padding: '0.2rem 0.6rem', borderRadius: 100, fontSize: '0.75rem', fontWeight: 700, color: m.color, background: m.bg, whiteSpace: 'nowrap' }}>
      {m.label}
    </span>
  );
}

function SeverityBadge({ severity }: { severity: AlertSeverity }) {
  return <Badge value={severity} meta={SEVERITY_META[severity]} />;
}
function StatusBadge({ status }: { status: AlertStatus }) {
  return <Badge value={status} meta={STATUS_META[status]} />;
}

// ============================================================
// Detail Drawer
// ============================================================

interface DrawerProps {
  alert: FraudAlert;
  
  onClose: () => void;
  onUpdated: (a: FraudAlert) => void;
}

function AlertDetailDrawer({ alert, onClose, onUpdated }: DrawerProps) {
  const [status, setStatus] = useState<AlertStatus>(alert.status);
  const [resolution, setResolution] = useState(alert.resolution ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSave() {
    setSaving(true); setError('');
    try {
      const updated = await fraudAlertApi.update(alert.id, { status, resolution: resolution || undefined });
      onUpdated(updated);
    } catch (e: any) {
      setError(e.message ?? 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {/* Backdrop */}
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 200 }} />

      {/* Drawer */}
      <div style={{ position: 'fixed', top: 0, right: 0, bottom: 0, width: 'min(520px, 100vw)', background: 'var(--clr-surface, #161b2e)', borderLeft: '1px solid rgba(255,255,255,0.08)', zIndex: 201, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Header */}
        <div style={{ padding: '1.5rem', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: '0.75rem', color: 'rgba(230,237,243,0.4)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4 }}>Fraud Alert</div>
            <h2 style={{ fontSize: '1.0625rem', fontWeight: 800, color: 'var(--clr-text, #e6edf3)', margin: 0 }}>{TYPE_LABELS[alert.alertType]}</h2>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(230,237,243,0.4)', fontSize: '1.25rem', padding: '0.25rem' }}>✕</button>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '1.5rem' }}>
          {/* Badges row */}
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
            <StatusBadge status={alert.status} />
            <SeverityBadge severity={alert.severity} />
            <Badge value={alert.alertType} meta={{ color: '#a78bfa', bg: 'rgba(167,139,250,0.1)', label: TYPE_LABELS[alert.alertType] }} />
          </div>

          {/* Description */}
          <div style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 12, padding: '1rem', marginBottom: '1.25rem' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'rgba(230,237,243,0.4)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.5rem' }}>Description</div>
            <p style={{ color: 'var(--clr-text, #e6edf3)', fontSize: '0.875rem', lineHeight: 1.6, margin: 0 }}>{alert.description}</p>
          </div>

          {/* Meta fields */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1.25rem' }}>
            {[
              { label: 'Certificate No', value: alert.certificateNo },
              { label: 'Investigated By', value: alert.investigatedBy },
              { label: 'Resolved At', value: alert.resolvedAt ? new Date(alert.resolvedAt).toLocaleString() : undefined },
              { label: 'Created', value: new Date(alert.createdAt).toLocaleString() },
            ].map(({ label, value }) => value && (
              <div key={label} style={{ display: 'flex', gap: '0.75rem', padding: '0.5rem 0', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                <span style={{ minWidth: 130, fontSize: '0.8125rem', color: 'rgba(230,237,243,0.4)', fontWeight: 600 }}>{label}</span>
                <span style={{ fontSize: '0.8125rem', color: 'var(--clr-text, #e6edf3)', fontFamily: label === 'Certificate No' ? 'monospace' : undefined }}>{value}</span>
              </div>
            ))}
          </div>

          {/* Evidence */}
          {alert.evidenceData && (
            <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 10, padding: '1rem', marginBottom: '1.25rem' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'rgba(230,237,243,0.4)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.5rem' }}>Evidence Data</div>
              <pre style={{ fontSize: '0.7rem', color: 'rgba(230,237,243,0.6)', margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
                {JSON.stringify(alert.evidenceData, null, 2)}
              </pre>
            </div>
          )}

          {/* Update form */}
          <div style={{ background: 'rgba(79,114,250,0.06)', border: '1px solid rgba(79,114,250,0.2)', borderRadius: 12, padding: '1.25rem' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'rgba(230,237,243,0.4)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '1rem' }}>Update Investigation</div>

            {error && <div style={{ background: 'rgba(220,53,69,0.1)', border: '1px solid rgba(220,53,69,0.3)', borderRadius: 8, padding: '0.5rem 0.75rem', color: '#f87171', fontSize: '0.8125rem', marginBottom: '0.875rem' }}>{error}</div>}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'rgba(230,237,243,0.5)', marginBottom: '0.375rem' }}>Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as AlertStatus)}
                  style={{ width: '100%', padding: '0.625rem 0.75rem', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 8, color: 'var(--clr-text, #e6edf3)', fontSize: '0.875rem', fontFamily: 'inherit' }}
                >
                  <option value="OPEN">Open</option>
                  <option value="INVESTIGATING">Investigating</option>
                  <option value="RESOLVED">Resolved</option>
                  <option value="DISMISSED">Dismissed</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'rgba(230,237,243,0.5)', marginBottom: '0.375rem' }}>Resolution Notes</label>
                <textarea
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value)}
                  rows={3}
                  placeholder="Add investigation notes or resolution…"
                  style={{ width: '100%', padding: '0.625rem 0.75rem', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 8, color: 'var(--clr-text, #e6edf3)', fontSize: '0.875rem', resize: 'vertical', fontFamily: 'inherit', boxSizing: 'border-box' }}
                />
              </div>
              <button
                onClick={handleSave}
                disabled={saving}
                style={{ padding: '0.75rem 1.5rem', background: 'linear-gradient(135deg,#4f72fa,#7c5cfc)', border: 'none', borderRadius: 10, color: '#fff', fontWeight: 700, fontSize: '0.875rem', cursor: saving ? 'not-allowed' : 'pointer', fontFamily: 'inherit', opacity: saving ? 0.7 : 1 }}
              >
                {saving ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

// ============================================================
// Stats Widget
// ============================================================

function StatsWidget() {
  const [stats, setStats] = useState<any>(null);

  useEffect(() => {
    fraudAlertApi.getStats().then(setStats).catch(() => {});
  }, []);

  if (!stats) return null;

  const cards = [
    { icon: '🔍', label: 'Verifications (24h)', value: stats.verifications24h, color: '#4f72fa' },
    { icon: '⚠', label: 'Suspicious (24h)', value: stats.suspicious24h, color: '#fbbf24' },
    { icon: '🚨', label: 'Open Alerts', value: stats.openFraudAlerts, color: '#f87171' },
  ];

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
      {cards.map((c) => (
        <div key={c.label} style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 14, padding: '1.125rem 1.25rem' }}>
          <div style={{ fontSize: '1.375rem', marginBottom: '0.5rem' }}>{c.icon}</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: c.color, lineHeight: 1 }}>{c.value ?? 0}</div>
          <div style={{ fontSize: '0.75rem', color: 'rgba(230,237,243,0.4)', marginTop: '0.25rem' }}>{c.label}</div>
        </div>
      ))}
    </div>
  );
}

// ============================================================
// Main Page
// ============================================================

export default function FraudAlertsPage() {
  const { accessToken: token } = useAuthStore() as any;
  const [alerts, setAlerts] = useState<FraudAlert[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedAlert, setSelectedAlert] = useState<FraudAlert | null>(null);

  // Filters
  const [filterStatus, setFilterStatus] = useState<AlertStatus | ''>('');
  const [filterSeverity, setFilterSeverity] = useState<AlertSeverity | ''>('');
  const [filterType, setFilterType] = useState<FraudAlertType | ''>('');

  const LIMIT = 15;

  const load = useCallback(async () => {
    
    setLoading(true); setError('');
    try {
      const res = await fraudAlertApi.list({
        page,
        limit: LIMIT,
        status: filterStatus || undefined,
        severity: filterSeverity || undefined,
        alertType: filterType || undefined,
      });
      setAlerts(res.items);
      setTotal(res.total);
    } catch (e: any) {
      setError(e.message ?? 'Failed to load fraud alerts');
    } finally {
      setLoading(false);
    }
  }, [page, filterStatus, filterSeverity, filterType]);

  useEffect(() => { load(); }, [load]);

  function handleAlertUpdated(updated: FraudAlert) {
    setAlerts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    setSelectedAlert(updated);
  }

  const pages = Math.ceil(total / LIMIT);

  return (
    <>
      <style>{`
        @keyframes fadeUp { from{opacity:0;transform:translateY(16px)} to{opacity:1;transform:translateY(0)} }
        @keyframes spin { to{transform:rotate(360deg)} }
        .alert-row { cursor:pointer; transition:background 0.15s; }
        .alert-row:hover { background:rgba(79,114,250,0.06) !important; }
        .filter-select { padding:0.5rem 0.75rem; background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.12); border-radius:8px; color:var(--clr-text,#e6edf3); font-size:0.8125rem; font-family:inherit; cursor:pointer; }
        .page-btn { width:34px; height:34px; border-radius:8px; border:1px solid rgba(255,255,255,0.1); background:rgba(255,255,255,0.04); color:rgba(230,237,243,0.7); font-size:0.8125rem; cursor:pointer; display:flex; align-items:center; justify-content:center; }
        .page-btn.active { background:rgba(79,114,250,0.3); border-color:rgba(79,114,250,0.5); color:#4f72fa; font-weight:700; }
        .page-btn:disabled { opacity:0.35; cursor:not-allowed; }
      `}</style>

      <div className="page-container" style={{ animation: 'fadeUp 0.3s ease' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
          <div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: '0 0 0.25rem', color: 'var(--clr-text, #e6edf3)' }}>🚨 Fraud Alert Manager</h1>
            <p style={{ margin: 0, color: 'rgba(230,237,243,0.5)', fontSize: '0.875rem' }}>
              Monitor and investigate suspicious certificate verification activity
            </p>
          </div>
          <button onClick={load} disabled={loading} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.625rem 1.25rem', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, color: 'rgba(230,237,243,0.7)', fontSize: '0.875rem', cursor: 'pointer', fontFamily: 'inherit' }}>
            {loading ? <span style={{ width: 14, height: 14, border: '2px solid rgba(255,255,255,0.2)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} /> : '↻'} Refresh
          </button>
        </div>

        {/* Stats */}
        <StatsWidget  />

        {/* Filters */}
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1.25rem', alignItems: 'center' }}>
          <select id="filter-status" className="filter-select" value={filterStatus} onChange={(e) => { setFilterStatus(e.target.value as any); setPage(1); }}>
            <option value="">All Statuses</option>
            <option value="OPEN">Open</option>
            <option value="INVESTIGATING">Investigating</option>
            <option value="RESOLVED">Resolved</option>
            <option value="DISMISSED">Dismissed</option>
          </select>
          <select id="filter-severity" className="filter-select" value={filterSeverity} onChange={(e) => { setFilterSeverity(e.target.value as any); setPage(1); }}>
            <option value="">All Severities</option>
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
            <option value="CRITICAL">Critical</option>
          </select>
          <select id="filter-type" className="filter-select" value={filterType} onChange={(e) => { setFilterType(e.target.value as any); setPage(1); }}>
            <option value="">All Types</option>
            {Object.entries(TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          {(filterStatus || filterSeverity || filterType) && (
            <button onClick={() => { setFilterStatus(''); setFilterSeverity(''); setFilterType(''); setPage(1); }} style={{ padding: '0.5rem 0.875rem', background: 'transparent', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 8, color: 'rgba(230,237,243,0.5)', fontSize: '0.8125rem', cursor: 'pointer', fontFamily: 'inherit' }}>
              Clear filters
            </button>
          )}
          <span style={{ marginLeft: 'auto', fontSize: '0.8125rem', color: 'rgba(230,237,243,0.4)' }}>{total} alert{total !== 1 ? 's' : ''}</span>
        </div>

        {/* Error */}
        {error && <div style={{ padding: '0.875rem 1rem', background: 'rgba(220,53,69,0.1)', border: '1px solid rgba(220,53,69,0.25)', borderRadius: 10, color: '#f87171', fontSize: '0.875rem', marginBottom: '1rem' }}>⚠ {error}</div>}

        {/* Table */}
        <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 16, overflow: 'hidden' }}>
          {/* Table Header */}
          <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr 1fr 1fr 1fr auto', gap: '0.75rem', padding: '0.875rem 1.25rem', borderBottom: '1px solid rgba(255,255,255,0.07)', fontSize: '0.7rem', fontWeight: 700, color: 'rgba(230,237,243,0.4)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            <span>Description</span>
            <span>Type</span>
            <span>Severity</span>
            <span>Status</span>
            <span>Created</span>
            <span>Cert No</span>
          </div>

          {loading && (
            <div style={{ padding: '3rem', textAlign: 'center' }}>
              <div style={{ width: 36, height: 36, border: '3px solid rgba(79,114,250,0.2)', borderTopColor: '#4f72fa', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto' }} />
            </div>
          )}

          {!loading && alerts.length === 0 && (
            <div style={{ padding: '3rem', textAlign: 'center', color: 'rgba(230,237,243,0.3)', fontSize: '0.875rem' }}>
              No fraud alerts found.
            </div>
          )}

          {!loading && alerts.map((alert, idx) => (
            <div
              key={alert.id}
              id={`alert-row-${idx}`}
              className="alert-row"
              onClick={() => setSelectedAlert(alert)}
              style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr 1fr 1fr 1fr auto', gap: '0.75rem', padding: '1rem 1.25rem', borderBottom: '1px solid rgba(255,255,255,0.04)', alignItems: 'center', background: 'transparent' }}
            >
              <div style={{ fontSize: '0.8125rem', color: 'var(--clr-text, #e6edf3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={alert.description}>{alert.description}</div>
              <div><Badge value={alert.alertType} meta={{ color: '#a78bfa', bg: 'rgba(167,139,250,0.1)', label: TYPE_LABELS[alert.alertType] }} /></div>
              <div><SeverityBadge severity={alert.severity} /></div>
              <div><StatusBadge status={alert.status} /></div>
              <div style={{ fontSize: '0.75rem', color: 'rgba(230,237,243,0.4)' }}>{new Date(alert.createdAt).toLocaleDateString()}</div>
              <div style={{ fontSize: '0.75rem', color: 'rgba(167,139,250,0.7)', fontFamily: 'monospace' }}>{alert.certificateNo ?? '—'}</div>
            </div>
          ))}
        </div>

        {/* Pagination */}
        {pages > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', marginTop: '1.5rem', flexWrap: 'wrap' }}>
            <button className="page-btn" disabled={page === 1} onClick={() => setPage(page - 1)}>‹</button>
            {Array.from({ length: Math.min(pages, 7) }, (_, i) => {
              const p = pages <= 7 ? i + 1 : page <= 4 ? i + 1 : page >= pages - 3 ? pages - 6 + i : page - 3 + i;
              return (
                <button key={p} className={`page-btn${p === page ? ' active' : ''}`} onClick={() => setPage(p)}>{p}</button>
              );
            })}
            <button className="page-btn" disabled={page === pages} onClick={() => setPage(page + 1)}>›</button>
          </div>
        )}
      </div>

      {/* Detail Drawer */}
      {selectedAlert && (
        <AlertDetailDrawer
          alert={selectedAlert}
          
          onClose={() => setSelectedAlert(null)}
          onUpdated={handleAlertUpdated}
        />
      )}
    </>
  );
}
