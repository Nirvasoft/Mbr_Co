import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { applicationApi, CooApplication, CooStatus } from '../../api/application.api';

const STATUS_CONFIG: Record<CooStatus, { label: string; color: string; bg: string }> = {
  DRAFT:            { label: 'Draft',            color: '#94a3b8', bg: 'rgba(148,163,184,0.1)' },
  SUBMITTED:        { label: 'Submitted',         color: '#3b82f6', bg: 'rgba(59,130,246,0.1)' },
  PENDING_DOCS:     { label: 'Pending Docs',      color: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
  UNDER_REVIEW:     { label: 'Under Review',      color: '#8b5cf6', bg: 'rgba(139,92,246,0.1)' },
  PENDING_APPROVAL: { label: 'Pending Approval',  color: '#ec4899', bg: 'rgba(236,72,153,0.1)' },
  APPROVED:         { label: 'Approved',          color: '#10d9a0', bg: 'rgba(16,217,160,0.1)' },
  REJECTED:         { label: 'Rejected',          color: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
  REWORK_REQUIRED:  { label: 'Rework Required',   color: '#f97316', bg: 'rgba(249,115,22,0.1)' },
  ISSUED:           { label: 'Issued',            color: '#10d9a0', bg: 'rgba(16,217,160,0.15)' },
  CANCELLED:        { label: 'Cancelled',         color: '#64748b', bg: 'rgba(100,116,139,0.1)' },
  REVOKED:          { label: 'Revoked',           color: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
  AMENDED:          { label: 'Amended',           color: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
};

const COO_TYPE_LABELS: Record<string, string> = {
  FORM_D: 'Form D', FORM_E: 'Form E', FORM_AK: 'Form AK', RCEP_COO: 'RCEP',
  NON_PREFERENTIAL: 'Non-Preferential', CHAMBER_CERT: 'Chamber Cert',
  BACK_TO_BACK: 'Back-to-Back', MOVEMENT_CERT: 'Movement',
};

const PRIORITY_COLORS: Record<string, string> = {
  NORMAL: '#94a3b8', URGENT: '#f59e0b', EXPRESS: '#ef4444',
};

function StatusBadge({ status }: { status: CooStatus }) {
  const c = STATUS_CONFIG[status] ?? { label: status, color: '#94a3b8', bg: 'rgba(148,163,184,0.1)' };
  return (
    <span style={{ padding: '0.25rem 0.6rem', borderRadius: 20, fontSize: '0.72rem', fontWeight: 700,
      background: c.bg, color: c.color, letterSpacing: '0.02em' }}>{c.label}</span>
  );
}

export default function CooApplicationListPage() {
  const navigate = useNavigate();
  const [apps, setApps]         = useState<CooApplication[]>([]);
  const [total, setTotal]        = useState(0);
  const [loading, setLoading]   = useState(true);
  const [page, setPage]         = useState(1);
  const [statusFilter, setStatus] = useState('');
  const [cooTypeFilter, setCooType] = useState('');
  const [search, setSearch]     = useState('');

  useEffect(() => {
    setLoading(true);
    applicationApi.list({
      page, limit: 20,
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(cooTypeFilter ? { cooType: cooTypeFilter } : {}),
      ...(search ? { search } : {}),
    }).then(r => {
      setApps(r.data.data);
      setTotal(r.data.meta?.total ?? 0);
    }).finally(() => setLoading(false));
  }, [page, statusFilter, cooTypeFilter, search]);

  return (
    <div className="page-container">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: '0 0 0.25rem' }}>COO Applications</h1>
          <p style={{ color: 'var(--clr-text-3)', margin: 0, fontSize: '0.875rem' }}>
            Certificate of Origin applications — {total} total
          </p>
        </div>
        <button className="btn btn-primary" id="new-coo-application-btn"
          onClick={() => navigate('/applications/new')}
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          + New Application
        </button>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
        <input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}
          placeholder="Search application no…"
          style={{ flex: 1, minWidth: 200, padding: '0.55rem 0.75rem', background: 'var(--clr-surface)',
            border: '1px solid var(--clr-border)', borderRadius: 8, color: 'var(--clr-text)', fontSize: '0.875rem' }} />
        <select value={statusFilter} onChange={e => { setStatus(e.target.value); setPage(1); }}
          style={{ padding: '0.55rem 0.75rem', background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 8, color: 'var(--clr-text)', fontSize: '0.875rem' }}>
          <option value="">All Statuses</option>
          {Object.entries(STATUS_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <select value={cooTypeFilter} onChange={e => { setCooType(e.target.value); setPage(1); }}
          style={{ padding: '0.55rem 0.75rem', background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 8, color: 'var(--clr-text)', fontSize: '0.875rem' }}>
          <option value="">All Types</option>
          {Object.entries(COO_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>

      {/* Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: '4rem', textAlign: 'center', color: 'var(--clr-text-3)' }}>
            <div style={{ width: 36, height: 36, border: '3px solid rgba(79,114,250,0.2)', borderTopColor: 'var(--clr-primary)', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 1rem' }} />
            Loading applications…
          </div>
        ) : apps.length === 0 ? (
          <div style={{ padding: '4rem', textAlign: 'center' }}>
            <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>📋</div>
            <div style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '0.5rem' }}>No applications found</div>
            <div style={{ color: 'var(--clr-text-3)', fontSize: '0.875rem', marginBottom: '1.5rem' }}>
              Start your first COO application to get certified
            </div>
            <button className="btn btn-primary" onClick={() => navigate('/applications/new')}>
              + New Application
            </button>
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--clr-border)', background: 'rgba(255,255,255,0.02)' }}>
                {['Application No', 'Type', 'Organization', 'Status', 'Priority', 'Submitted', 'Actions'].map(h => (
                  <th key={h} style={{ padding: '0.75rem 1rem', textAlign: 'left', color: 'var(--clr-text-3)', fontWeight: 600, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {apps.map(app => (
                <tr key={app.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', cursor: 'pointer', transition: 'background 0.15s' }}
                  onClick={() => navigate(`/applications/${app.id}`)}
                  onMouseOver={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.03)')}
                  onMouseOut={e => (e.currentTarget.style.background = 'transparent')}>
                  <td style={{ padding: '0.85rem 1rem' }}>
                    <div style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--clr-primary)' }}>{app.applicationNo}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--clr-text-3)', marginTop: 2 }}>{new Date(app.createdAt).toLocaleDateString()}</div>
                  </td>
                  <td style={{ padding: '0.85rem 1rem' }}>
                    <span style={{ padding: '0.2rem 0.6rem', borderRadius: 6, fontSize: '0.72rem', fontWeight: 700, background: 'rgba(79,114,250,0.1)', color: 'var(--clr-primary)' }}>
                      {COO_TYPE_LABELS[app.cooType] ?? app.cooType}
                    </span>
                  </td>
                  <td style={{ padding: '0.85rem 1rem' }}>
                    <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{app.organization?.legalName ?? '—'}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--clr-text-3)' }}>{app.organization?.uen}</div>
                  </td>
                  <td style={{ padding: '0.85rem 1rem' }}><StatusBadge status={app.status} /></td>
                  <td style={{ padding: '0.85rem 1rem' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: PRIORITY_COLORS[app.priority] }}>
                      {app.priority}
                    </span>
                  </td>
                  <td style={{ padding: '0.85rem 1rem', color: 'var(--clr-text-3)', fontSize: '0.82rem' }}>
                    {app.submittedAt ? new Date(app.submittedAt).toLocaleDateString() : '—'}
                  </td>
                  <td style={{ padding: '0.85rem 1rem' }}>
                    <button className="btn btn-ghost" style={{ fontSize: '0.78rem', padding: '0.3rem 0.75rem' }}
                      onClick={e => { e.stopPropagation(); navigate(`/applications/${app.id}`); }}>
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {total > 20 && (
        <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem', marginTop: '1.25rem' }}>
          <button className="btn btn-ghost" disabled={page === 1} onClick={() => setPage(p => p - 1)}>← Prev</button>
          <span style={{ display: 'flex', alignItems: 'center', fontSize: '0.875rem', color: 'var(--clr-text-3)', padding: '0 0.75rem' }}>
            Page {page} of {Math.ceil(total / 20)}
          </span>
          <button className="btn btn-ghost" disabled={page * 20 >= total} onClick={() => setPage(p => p + 1)}>Next →</button>
        </div>
      )}
    </div>
  );
}
