import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { certificatesApi, CooCertificate, CertStatus } from '../../api/certificates.api';

// ── Status config ──────────────────────────────────────────────
const STATUS_CFG: Record<CertStatus, { label: string; color: string; icon: string }> = {
  ISSUED:  { label: 'Issued',  color: '#10d9a0', icon: '✅' },
  AMENDED: { label: 'Amended', color: '#f59e0b', icon: '📝' },
  REVOKED: { label: 'Revoked', color: '#ef4444', icon: '🚫' },
  EXPIRED: { label: 'Expired', color: '#64748b', icon: '⏰' },
};

function StatusBadge({ status }: { status: CertStatus }) {
  const cfg = STATUS_CFG[status] ?? STATUS_CFG.ISSUED;
  return (
    <span style={{
      background: `${cfg.color}18`, color: cfg.color,
      border: `1px solid ${cfg.color}30`,
      padding: '2px 9px', borderRadius: 12,
      fontSize: '0.72rem', fontWeight: 700,
    }}>
      {cfg.icon} {cfg.label}
    </span>
  );
}

function CooTypeBadge({ type }: { type: string }) {
  return (
    <span style={{
      background: 'rgba(79,114,250,0.1)', color: 'var(--clr-primary)',
      border: '1px solid rgba(79,114,250,0.2)',
      padding: '2px 8px', borderRadius: 8, fontSize: '0.7rem', fontWeight: 700,
    }}>
      {type?.replace(/_/g, ' ')}
    </span>
  );
}

export default function CertificatesPage() {
  const navigate = useNavigate();
  const [certs,    setCerts]   = useState<CooCertificate[]>([]);
  const [loading,  setLoading] = useState(true);
  const [error,    setError]   = useState('');
  const [filter,   setFilter]  = useState<string>('');
  const [page,     setPage]    = useState(1);
  const [total,    setTotal]   = useState(0);

  const LIMIT = 20;

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await certificatesApi.list({ page, limit: LIMIT, status: filter || undefined });
      setCerts(res.data.data.items);
      setTotal(res.data.data.total);
    } catch { setError('Failed to load certificates'); }
    finally   { setLoading(false); }
  }, [page, filter]);

  useEffect(() => { load(); }, [load]);

  const totalPages = Math.ceil(total / LIMIT);

  return (
    <div className="page-container">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>🏆 COO Certificates</h1>
          <p style={{ color: 'var(--clr-text-3)', fontSize: '0.875rem', margin: '0.25rem 0 0' }}>
            {total} certificate{total !== 1 ? 's' : ''} issued
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
          {/* Status filter */}
          <select
            className="form-input" style={{ maxWidth: 160 }}
            value={filter} onChange={e => { setFilter(e.target.value); setPage(1); }}
          >
            <option value="">All statuses</option>
            {(Object.keys(STATUS_CFG) as CertStatus[]).map(s => (
              <option key={s} value={s}>{STATUS_CFG[s].label}</option>
            ))}
          </select>
          <button className="btn btn-ghost" onClick={load} style={{ fontSize: '0.85rem' }}>↺ Refresh</button>
        </div>
      </div>

      {error && <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{error}</div>}

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {[1,2,3].map(i => <div key={i} style={{ height: 72, borderRadius: 12, background: 'var(--clr-surface-2)', animation: 'pulse 1.5s infinite' }} />)}
        </div>
      ) : certs.length === 0 ? (
        <div className="card" style={{ padding: '3.5rem', textAlign: 'center' }}>
          <div style={{ fontSize: '3rem', marginBottom: '0.75rem' }}>📜</div>
          <h3 style={{ margin: 0, fontWeight: 700 }}>No certificates yet</h3>
          <p style={{ color: 'var(--clr-text-3)', fontSize: '0.875rem', marginTop: '0.35rem' }}>
            Certificates are generated when applications are approved and issued.
          </p>
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {certs.map(cert => (
              <div
                key={cert.id}
                className="card"
                onClick={() => navigate(`/certificates/${cert.id}`)}
                style={{
                  padding: '1rem 1.25rem', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap',
                  borderLeft: `3px solid ${STATUS_CFG[cert.status]?.color ?? '#4f72fa'}`,
                  transition: 'transform 0.15s, box-shadow 0.15s',
                }}
                onMouseEnter={e => { (e.currentTarget as HTMLElement).style.transform = 'translateX(4px)'; }}
                onMouseLeave={e => { (e.currentTarget as HTMLElement).style.transform = ''; }}
              >
                {/* Icon */}
                <div style={{ fontSize: '1.6rem', flexShrink: 0 }}>📜</div>

                {/* Main info */}
                <div style={{ flex: 1, minWidth: 200 }}>
                  <div style={{ fontWeight: 800, fontSize: '0.9rem', fontFamily: 'monospace', color: 'var(--clr-primary)', marginBottom: '0.2rem' }}>
                    {cert.certificateNo}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)' }}>
                    {cert.application?.applicationNo ?? '—'} · Issued {new Date(cert.issuedAt).toLocaleDateString()}
                  </div>
                </div>

                {/* Badges */}
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                  {cert.application?.cooType && <CooTypeBadge type={cert.application.cooType} />}
                  <StatusBadge status={cert.status} />
                </div>

                {/* Stats */}
                <div style={{ display: 'flex', gap: '1rem', color: 'var(--clr-text-3)', fontSize: '0.75rem', flexShrink: 0 }}>
                  <span title="Downloads">⬇ {cert.downloadCount}</span>
                  <span title="Verifications">🔍 {cert.verificationCount}</span>
                  <span title="Print jobs">🖨 {cert.printCount}</span>
                </div>

                <span style={{ color: 'var(--clr-text-3)', fontSize: '0.9rem' }}>›</span>
              </div>
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem', marginTop: '1.5rem' }}>
              <button
                className="btn btn-ghost"
                disabled={page === 1}
                onClick={() => setPage(p => p - 1)}
                style={{ fontSize: '0.8rem' }}
              >← Prev</button>
              <span style={{ alignSelf: 'center', fontSize: '0.8rem', color: 'var(--clr-text-3)' }}>
                Page {page} of {totalPages}
              </span>
              <button
                className="btn btn-ghost"
                disabled={page === totalPages}
                onClick={() => setPage(p => p + 1)}
                style={{ fontSize: '0.8rem' }}
              >Next →</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
