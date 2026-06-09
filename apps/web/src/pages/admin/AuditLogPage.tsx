import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAuthStore } from '../../store/auth.store';
import { auditLogApi, AuditLogEntry, AuditLogResult } from '../../api/admin.api';

// ============================================================
// Helpers
// ============================================================

const ACTION_COLORS: Record<string, string> = {
  APPROVED: '#4ade80', REJECTED: '#f87171', CREATED: '#4f72fa',
  UPDATED: '#fbbf24', DELETED: '#f87171', ISSUED: '#a78bfa',
  REVOKED: '#f87171', SUBMITTED: '#22d3ee', LOGGED_IN: '#34d399',
  ASSIGNED: '#fb923c', VERIFIED: '#4ade80',
};

function actionColor(action: string): string {
  const key = Object.keys(ACTION_COLORS).find(k => action.includes(k));
  return key ? ACTION_COLORS[key] : '#64748b';
}

function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return new Date(dateStr).toLocaleDateString();
}

function JsonDiff({ old: oldVals, next: newVals }: { old?: any; next?: any }) {
  if (!oldVals && !newVals) return <div style={{ color: 'rgba(230,237,243,0.4)', fontSize: '0.8125rem' }}>No change data recorded</div>;

  const oldKeys = oldVals ? Object.keys(oldVals) : [];
  const newKeys = newVals ? Object.keys(newVals) : [];
  const allKeys = Array.from(new Set([...oldKeys, ...newKeys]));

  return (
    <div style={{ fontFamily: 'monospace', fontSize: '0.75rem', lineHeight: 1.6 }}>
      {allKeys.map(key => {
        const before = oldVals ? oldVals[key] : undefined;
        const after  = newVals ? newVals[key]  : undefined;
        const changed = JSON.stringify(before) !== JSON.stringify(after);
        return (
          <div key={key} style={{ display: 'grid', gridTemplateColumns: '140px 1fr 1fr', gap: '0.5rem', padding: '0.25rem 0.5rem', borderRadius: 5, background: changed ? 'rgba(79,114,250,0.08)' : 'transparent' }}>
            <span style={{ color: 'rgba(230,237,243,0.45)', overflow: 'hidden', textOverflow: 'ellipsis' }}>{key}</span>
            <span style={{ color: '#f87171', fontFamily: 'monospace', fontSize: '0.75rem' }}>{before !== undefined ? JSON.stringify(before) : '—'}</span>
            <span style={{ color: '#4ade80' }}>{after !== undefined ? JSON.stringify(after) : '—'}</span>
          </div>
        );
      })}
    </div>
  );
}


// ============================================================
// Detail Drawer
// ============================================================

function DetailDrawer({ log, onClose }: { log: AuditLogEntry; onClose: () => void }) {
  return (
    <div style={{ position: 'fixed', right: 0, top: 0, bottom: 0, width: 480, background: '#161b2e', borderLeft: '1px solid rgba(255,255,255,0.1)', zIndex: 400, display: 'flex', flexDirection: 'column', overflowY: 'auto', boxShadow: '-8px 0 40px rgba(0,0,0,0.4)' }}>
      <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid rgba(255,255,255,0.07)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
        <div>
          <h3 style={{ margin: '0 0 0.25rem', fontWeight: 800, fontSize: '1rem' }}>Audit Detail</h3>
          <div style={{ fontSize: '0.75rem', color: 'rgba(230,237,243,0.4)' }}>{log.id.slice(0, 8)}…</div>
        </div>
        <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'rgba(230,237,243,0.4)', fontSize: '1.25rem', cursor: 'pointer' }}>✕</button>
      </div>

      <div style={{ padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        {/* Action badge */}
        <div>
          <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'rgba(230,237,243,0.4)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.5rem' }}>Action</div>
          <span style={{ padding: '0.35rem 0.875rem', borderRadius: 100, fontSize: '0.8rem', fontWeight: 700, background: `${actionColor(log.action)}20`, color: actionColor(log.action) }}>{log.action}</span>
        </div>

        {/* Metadata grid */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
          {[
            ['Entity', log.entityType ?? '—'],
            ['Entity ID', log.entityId ? log.entityId.slice(0, 12) + '…' : '—'],
            ['User', log.user?.email ?? log.userId ?? '—'],
            ['IP', log.ipAddress ?? '—'],
            ['Session', log.sessionId ? log.sessionId.slice(0, 12) + '…' : '—'],
            ['Timestamp', new Date(log.createdAt).toLocaleString()],
          ].map(([k, v]) => (
            <div key={k}>
              <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'rgba(230,237,243,0.4)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.25rem' }}>{k}</div>
              <div style={{ fontSize: '0.8125rem', color: '#e6edf3', fontFamily: k === 'Entity ID' || k === 'Session' ? 'monospace' : undefined, wordBreak: 'break-all' }}>{v}</div>
            </div>
          ))}
        </div>

        {/* Diff view */}
        <div>
          <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'rgba(230,237,243,0.4)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.5rem', display: 'flex', gap: '2rem' }}>
            <span style={{ color: '#f87171' }}>◀ Before</span>
            <span style={{ color: '#4ade80' }}>After ▶</span>
          </div>
          <div style={{ background: 'rgba(0,0,0,0.2)', borderRadius: 10, padding: '0.75rem', maxHeight: 320, overflowY: 'auto' }}>
            <JsonDiff old={log.oldValues} next={log.newValues} />
          </div>
        </div>

        {/* Metadata */}
        {log.metadata && (
          <div>
            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'rgba(230,237,243,0.4)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.5rem' }}>Metadata</div>
            <pre style={{ background: 'rgba(0,0,0,0.2)', borderRadius: 10, padding: '0.75rem', fontSize: '0.75rem', color: '#e6edf3', margin: 0, overflow: 'auto', maxHeight: 200 }}>
              {JSON.stringify(log.metadata, null, 2)}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================
// Main Page
// ============================================================

const ACTION_PRESETS = ['APPLICATION_APPROVED', 'APPLICATION_REJECTED', 'COO_ISSUED', 'CERTIFICATE_REVOKED', 'MEMBERSHIP_APPROVED', 'LOGIN', 'LOGOUT', 'ROLE_ASSIGNED'];
const ENTITY_TYPES = ['CooApplication', 'Certificate', 'Membership', 'Organization', 'User', 'Invoice', 'Role'];

export default function AuditLogPage() {
  const { accessToken: token } = useAuthStore() as any;
  const [result, setResult] = useState<AuditLogResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<AuditLogEntry | null>(null);

  // Filters
  const [userId, setUserId] = useState('');
  const [action, setAction] = useState('');
  const [entityType, setEntityType] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  const load = useCallback(async (p = 1) => {
    
    setLoading(true); setError('');
    try {
      const data = await auditLogApi.list({ userId: userId || undefined, action: action || undefined, entityType: entityType || undefined, dateFrom: dateFrom || undefined, dateTo: dateTo || undefined, page: p, limit: 50 });
      setResult(data);
      setPage(p);
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }, [userId, action, entityType, dateFrom, dateTo]);

  useEffect(() => { load(1); }, [load]);

  const exportCsv = () => {
    const url = auditLogApi.exportCsvUrl({ userId, action, entityType, dateFrom, dateTo });
    window.open(url, '_blank');
  };

  return (
    <>
      <style>{`
        @keyframes fadeUp { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:translateY(0)} }
        @keyframes spin { to{transform:rotate(360deg)} }
        .audit-row:hover { background:rgba(79,114,250,0.04) !important; cursor:pointer; }
      `}</style>

      <div className="page-container" style={{ animation: 'fadeUp 0.3s ease' }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: '0 0 0.25rem' }}>📋 Audit Log Explorer</h1>
            <p style={{ margin: 0, color: 'rgba(230,237,243,0.45)', fontSize: '0.875rem' }}>{result ? `${result.total.toLocaleString()} total events` : 'Loading…'}</p>
          </div>
          <button id="export-csv" onClick={exportCsv}
            style={{ padding: '0.625rem 1.25rem', background: 'rgba(74,222,128,0.1)', border: '1px solid rgba(74,222,128,0.25)', borderRadius: 9, color: '#4ade80', fontWeight: 700, fontSize: '0.8125rem', cursor: 'pointer', fontFamily: 'inherit' }}>
            ⬇ Export CSV
          </button>
        </div>

        {/* Filter bar */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '0.75rem', marginBottom: '1.25rem', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 12, padding: '1rem' }}>
          <input placeholder="User ID or email" style={{ padding: '0.5rem 0.75rem', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, color: '#e6edf3', fontSize: '0.8125rem', fontFamily: 'inherit' }}
            value={userId} onChange={e => setUserId(e.target.value)} />
          <select style={{ padding: '0.5rem 0.75rem', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, color: '#e6edf3', fontSize: '0.8125rem', fontFamily: 'inherit' }}
            value={action} onChange={e => setAction(e.target.value)}>
            <option value="">All Actions</option>
            {ACTION_PRESETS.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
          <select style={{ padding: '0.5rem 0.75rem', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, color: '#e6edf3', fontSize: '0.8125rem', fontFamily: 'inherit' }}
            value={entityType} onChange={e => setEntityType(e.target.value)}>
            <option value="">All Entities</option>
            {ENTITY_TYPES.map(e => <option key={e} value={e}>{e}</option>)}
          </select>
          <input type="date" style={{ padding: '0.5rem 0.75rem', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, color: '#e6edf3', fontSize: '0.8125rem', fontFamily: 'inherit' }}
            value={dateFrom} onChange={e => setDateFrom(e.target.value)} />
          <input type="date" style={{ padding: '0.5rem 0.75rem', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, color: '#e6edf3', fontSize: '0.8125rem', fontFamily: 'inherit' }}
            value={dateTo} onChange={e => setDateTo(e.target.value)} />
        </div>

        {error && <div style={{ padding: '0.875rem', background: 'rgba(220,53,69,0.1)', border: '1px solid rgba(220,53,69,0.25)', borderRadius: 10, color: '#f87171', fontSize: '0.875rem', marginBottom: '1rem' }}>{error}</div>}

        {/* Table */}
        <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 16, overflow: 'hidden' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '160px 1fr 140px 160px 100px 40px', gap: '0.5rem', padding: '0.75rem 1rem', borderBottom: '1px solid rgba(255,255,255,0.07)', fontSize: '0.7rem', fontWeight: 700, color: 'rgba(230,237,243,0.4)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
            <span>Timestamp</span><span>User</span><span>Action</span><span>Entity</span><span>IP</span><span></span>
          </div>

          {loading && <div style={{ padding: '3rem', textAlign: 'center' }}><div style={{ width: 32, height: 32, border: '3px solid rgba(79,114,250,0.2)', borderTopColor: '#4f72fa', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto' }} /></div>}

          {!loading && result?.items.length === 0 && (
            <div style={{ padding: '3rem', textAlign: 'center' }}>
              <div style={{ fontSize: '2.5rem', marginBottom: '0.75rem' }}>🔍</div>
              <p style={{ color: 'rgba(230,237,243,0.35)', margin: 0, fontSize: '0.875rem' }}>No audit events match your filters</p>
            </div>
          )}

          {!loading && result?.items.map((log, idx) => (
            <div key={log.id} id={`audit-row-${idx}`} className="audit-row"
              onClick={() => setSelected(log)}
              style={{ display: 'grid', gridTemplateColumns: '160px 1fr 140px 160px 100px 40px', gap: '0.5rem', padding: '0.75rem 1rem', borderBottom: '1px solid rgba(255,255,255,0.04)', alignItems: 'center', transition: 'background 0.1s' }}>
              <div style={{ fontSize: '0.75rem', color: 'rgba(230,237,243,0.5)', fontFamily: 'monospace' }}>
                <div>{new Date(log.createdAt).toLocaleDateString()}</div>
                <div style={{ fontSize: '0.7rem', color: 'rgba(230,237,243,0.3)' }}>{timeAgo(log.createdAt)}</div>
              </div>
              <div style={{ fontSize: '0.8125rem', color: '#e6edf3', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {log.user?.email ?? log.userId ?? <span style={{ color: 'rgba(230,237,243,0.3)' }}>System</span>}
              </div>
              <div>
                <span style={{ padding: '0.2rem 0.6rem', borderRadius: 100, fontSize: '0.7rem', fontWeight: 700, background: `${actionColor(log.action)}18`, color: actionColor(log.action), whiteSpace: 'nowrap' }}>
                  {log.action.replace(/_/g, ' ')}
                </span>
              </div>
              <div style={{ fontSize: '0.75rem', color: 'rgba(230,237,243,0.5)' }}>
                {log.entityType && <span style={{ color: 'rgba(230,237,243,0.7)' }}>{log.entityType}</span>}
                {log.entityId && <div style={{ fontFamily: 'monospace', fontSize: '0.7rem', color: 'rgba(230,237,243,0.3)' }}>{log.entityId.slice(0, 10)}…</div>}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'rgba(230,237,243,0.35)', fontFamily: 'monospace' }}>{log.ipAddress ?? '—'}</div>
              <div style={{ textAlign: 'center', fontSize: '0.8rem', color: (log.oldValues || log.newValues) ? '#4f72fa' : 'rgba(230,237,243,0.2)' }}>
                {(log.oldValues || log.newValues) ? '⟳' : ''}
              </div>
            </div>
          ))}
        </div>

        {/* Pagination */}
        {result && result.pages > 1 && (
          <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem', marginTop: '1.25rem' }}>
            <button disabled={page === 1} onClick={() => load(page - 1)} style={{ padding: '0.5rem 1rem', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, color: 'rgba(230,237,243,0.7)', cursor: page === 1 ? 'not-allowed' : 'pointer', fontFamily: 'inherit', fontSize: '0.875rem', opacity: page === 1 ? 0.5 : 1 }}>← Prev</button>
            <span style={{ padding: '0.5rem 1rem', fontSize: '0.875rem', color: 'rgba(230,237,243,0.5)' }}>Page {page} of {result.pages}</span>
            <button disabled={page === result.pages} onClick={() => load(page + 1)} style={{ padding: '0.5rem 1rem', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, color: 'rgba(230,237,243,0.7)', cursor: page === result.pages ? 'not-allowed' : 'pointer', fontFamily: 'inherit', fontSize: '0.875rem', opacity: page === result.pages ? 0.5 : 1 }}>Next →</button>
          </div>
        )}
      </div>

      {selected && <DetailDrawer log={selected} onClose={() => setSelected(null)} />}
    </>
  );
}
