import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { membershipApi, Membership, MemberStatus } from '../../api/membership.api';

const STATUS_COLORS: Record<MemberStatus, { bg: string; text: string }> = {
  ACTIVE:     { bg: 'rgba(16,217,160,0.1)',  text: '#10d9a0' },
  PENDING:    { bg: 'rgba(245,158,11,0.1)',  text: '#f59e0b' },
  SUSPENDED:  { bg: 'rgba(249,115,22,0.1)',  text: '#f97316' },
  EXPIRED:    { bg: 'rgba(100,116,139,0.1)', text: '#94a3b8' },
  TERMINATED: { bg: 'rgba(239,68,68,0.1)',   text: '#ef4444' },
};

const TIER_ICONS: Record<number, string> = { 1: '🥉', 2: '🥈', 3: '🥇' };

export default function MembershipsListPage() {
  const navigate = useNavigate();
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [meta, setMeta] = useState<any>({});
  const [page, setPage] = useState(1);

  const load = async () => {
    setLoading(true);
    try {
      const res = await membershipApi.list({ page, limit: 20, ...(search && { search }), ...(statusFilter && { status: statusFilter }) });
      setMemberships(res.data.data);
      setMeta(res.data.meta);
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [page, search, statusFilter]);

  const handleApprove = async (id: string) => {
    if (!window.confirm('Approve this membership?')) return;
    await membershipApi.approve(id, { remarks: 'Approved by admin' });
    load();
  };

  const handleReject = async (id: string) => {
    const reason = window.prompt('Enter rejection reason:');
    if (!reason) return;
    await membershipApi.reject(id, reason);
    load();
  };

  return (
    <div style={{ padding: '2rem 2.5rem', minHeight: '100vh', background: 'var(--clr-bg)' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>🏅 Memberships</h1>
          <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--clr-text-3)' }}>
            {meta.total ?? '—'} total memberships
          </p>
        </div>
        <button className="btn" id="btn-apply-membership" onClick={() => navigate('/memberships/apply')}
          style={{ background: 'linear-gradient(135deg,#3b82f6,#6366f1)', color: '#fff', fontWeight: 600 }}>
          + Apply Membership
        </button>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 12, marginBottom: '1.5rem', flexWrap: 'wrap' }}>
        <input
          id="membership-search" placeholder="Search member no., org name…"
          value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          style={{ flex: 1, minWidth: 200, background: 'var(--clr-surface)', border: '1px solid var(--clr-border)',
            borderRadius: 8, padding: '9px 14px', color: 'var(--clr-text)', fontSize: '0.875rem' }} />
        <select id="membership-status-filter" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          style={{ background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 8,
            padding: '9px 12px', color: 'var(--clr-text)', fontSize: '0.875rem' }}>
          <option value="">All Statuses</option>
          {['PENDING','ACTIVE','SUSPENDED','EXPIRED','TERMINATED'].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      {/* Table */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '4rem', color: 'var(--clr-text-3)' }}>Loading…</div>
      ) : (
        <div style={{ background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 12, overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
            <thead>
              <tr style={{ background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid var(--clr-border)' }}>
                {['Member No.', 'Organization', 'Tier', 'Status', 'Applied', 'Expires', 'Actions'].map((h) => (
                  <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontWeight: 600, fontSize: '0.75rem',
                    color: 'var(--clr-text-3)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {memberships.length === 0 ? (
                <tr><td colSpan={7} style={{ padding: '3rem', textAlign: 'center', color: 'var(--clr-text-3)' }}>
                  No memberships found
                </td></tr>
              ) : memberships.map((m, i) => {
                const sc = STATUS_COLORS[m.status];
                return (
                  <tr key={m.id} style={{ borderBottom: '1px solid var(--clr-border)', cursor: 'pointer',
                    background: i % 2 === 1 ? 'rgba(255,255,255,0.01)' : 'transparent',
                    transition: 'background 0.15s' }}
                    onClick={() => navigate(`/memberships/${m.id}`)}>
                    <td style={{ padding: '12px 16px', fontWeight: 700, fontFamily: 'monospace', color: 'var(--clr-primary)' }}>
                      {m.memberNo}
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      <div style={{ fontWeight: 600 }}>{m.organization.legalName}</div>
                      {m.organization.uen && <div style={{ fontSize: '0.72rem', color: 'var(--clr-text-3)' }}>{m.organization.uen}</div>}
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span>{TIER_ICONS[m.tier.level] ?? '🏅'}</span>
                        <span>{m.tier.name}</span>
                      </span>
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      <span style={{ padding: '3px 10px', borderRadius: 20, fontSize: '0.72rem', fontWeight: 700, background: sc.bg, color: sc.text }}>
                        {m.status}
                      </span>
                    </td>
                    <td style={{ padding: '12px 16px', color: 'var(--clr-text-2)', fontSize: '0.8rem' }}>
                      {new Date(m.appliedAt).toLocaleDateString()}
                    </td>
                    <td style={{ padding: '12px 16px', color: 'var(--clr-text-2)', fontSize: '0.8rem' }}>
                      {m.endDate ? new Date(m.endDate).toLocaleDateString() : '—'}
                    </td>
                    <td style={{ padding: '12px 16px' }} onClick={(e) => e.stopPropagation()}>
                      {m.status === 'PENDING' && (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button id={`btn-approve-${m.id}`} className="btn" style={{ fontSize: '0.72rem', padding: '4px 10px', background: '#10d9a0', color: '#000' }}
                            onClick={() => handleApprove(m.id)}>✓ Approve</button>
                          <button id={`btn-reject-${m.id}`} className="btn" style={{ fontSize: '0.72rem', padding: '4px 10px', background: '#ef4444', color: '#fff' }}
                            onClick={() => handleReject(m.id)}>✗ Reject</button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {meta.totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: '1.5rem' }}>
          <button className="btn btn-ghost" disabled={page === 1} onClick={() => setPage(p => p - 1)}>← Prev</button>
          <span style={{ padding: '8px 16px', fontSize: '0.85rem', color: 'var(--clr-text-3)' }}>
            Page {page} of {meta.totalPages}
          </span>
          <button className="btn btn-ghost" disabled={page === meta.totalPages} onClick={() => setPage(p => p + 1)}>Next →</button>
        </div>
      )}
    </div>
  );
}
