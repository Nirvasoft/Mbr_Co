import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { membershipApi, Membership, MemberPayment, MemberCertificate, MembershipRenewal } from '../../api/membership.api';
import { MembershipStatusCard } from '../../components/membership/MembershipStatusCard';

type Tab = 'overview' | 'payments' | 'certificate' | 'renewals';

export default function MembershipDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [membership, setMembership] = useState<Membership | null>(null);
  const [status, setStatus] = useState<any>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const load = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [mRes, sRes] = await Promise.all([
        membershipApi.getById(id),
        membershipApi.getStatus(id),
      ]);
      setMembership(mRes.data.data);
      setStatus(sRes.data.data);
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [id]);

  const doAction = async (label: string, fn: () => Promise<any>) => {
    setActionLoading(label);
    try { await fn(); await load(); }
    catch (e: any) { alert(`Error: ${e.response?.data?.message ?? e.message}`); }
    finally { setActionLoading(null); }
  };

  if (loading) return <div style={{ padding: '4rem', textAlign: 'center', color: 'var(--clr-text-3)' }}>Loading…</div>;
  if (!membership) return <div style={{ padding: '4rem', textAlign: 'center' }}>Membership not found.</div>;

  const m = membership;
  const PAYMENT_STATUS_COLOR: Record<string, string> = { PENDING: '#f59e0b', PAID: '#10d9a0', FAILED: '#ef4444', REFUNDED: '#94a3b8', CANCELLED: '#64748b' };
  const RENEWAL_STATUS_COLOR: Record<string, string> = { PENDING: '#f59e0b', PROCESSING: '#3b82f6', COMPLETED: '#10d9a0', FAILED: '#ef4444' };

  return (
    <div style={{ padding: '2rem 2.5rem', minHeight: '100vh', background: 'var(--clr-bg)' }}>
      {/* Breadcrumb */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: '1.5rem', fontSize: '0.8rem', color: 'var(--clr-text-3)' }}>
        <span style={{ cursor: 'pointer', color: 'var(--clr-primary)' }} onClick={() => navigate('/memberships')}>← Memberships</span>
        <span>/</span>
        <span>{m.memberNo}</span>
      </div>

      {/* 2-col layout */}
      <div style={{ display: 'grid', gridTemplateColumns: '380px 1fr', gap: '1.5rem', alignItems: 'start' }}>
        {/* Left: status card + quick actions */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {status && <MembershipStatusCard status={status} />}

          {/* Action buttons */}
          <div style={{ background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 12, padding: '1rem' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--clr-text-3)', marginBottom: 10 }}>Actions</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {m.status === 'PENDING' && (<>
                <button id="btn-approve" className="btn" style={{ background: '#10d9a0', color: '#000', fontWeight: 700 }}
                  disabled={!!actionLoading}
                  onClick={() => doAction('approve', () => membershipApi.approve(id!, { remarks: 'Approved' }))}>
                  {actionLoading === 'approve' ? '…' : '✓ Approve Membership'}
                </button>
                <button id="btn-reject" className="btn" style={{ background: '#ef4444', color: '#fff' }}
                  disabled={!!actionLoading}
                  onClick={() => { const r = window.prompt('Rejection reason:'); if (r) doAction('reject', () => membershipApi.reject(id!, r)); }}>
                  ✗ Reject
                </button>
              </>)}
              {m.status === 'ACTIVE' && (<>
                <button id="btn-renew" className="btn btn-primary" disabled={!!actionLoading}
                  onClick={() => doAction('renew', () => membershipApi.renew(id!, { paymentMethod: 'INVOICE' }))}>
                  {actionLoading === 'renew' ? '…' : '↻ Renew'}
                </button>
                <button id="btn-suspend" className="btn btn-ghost" disabled={!!actionLoading}
                  onClick={() => { const r = window.prompt('Suspension reason:'); if (r) doAction('suspend', () => membershipApi.suspend(id!, r)); }}>
                  ⏸ Suspend
                </button>
              </>)}
              {m.status === 'SUSPENDED' && (
                <button id="btn-activate" className="btn" style={{ background: '#10d9a0', color: '#000' }}
                  disabled={!!actionLoading}
                  onClick={() => doAction('activate', () => membershipApi.activate(id!))}>
                  ▶ Activate
                </button>
              )}
              {!['TERMINATED'].includes(m.status) && (
                <button id="btn-terminate" className="btn btn-ghost" style={{ color: '#ef4444', borderColor: '#ef4444' }}
                  disabled={!!actionLoading}
                  onClick={() => { const r = window.prompt('Termination reason:'); if (r) doAction('terminate', () => membershipApi.terminate(id!, r)); }}>
                  ⛔ Terminate
                </button>
              )}
            </div>
          </div>

          {/* Org mini-card */}
          <div style={{ background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 12, padding: '1rem' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--clr-text-3)', marginBottom: 8 }}>Organization</div>
            <div style={{ fontWeight: 700 }}>{m.organization.legalName}</div>
            {m.organization.uen && <div style={{ fontSize: '0.8rem', color: 'var(--clr-text-3)', marginTop: 2 }}>UEN: {m.organization.uen}</div>}
            <div style={{ fontSize: '0.8rem', color: 'var(--clr-text-3)', marginTop: 2 }}>{m.organization.countryCode}</div>
            <button className="btn btn-ghost" style={{ marginTop: 10, fontSize: '0.75rem', padding: '5px 10px' }}
              onClick={() => navigate(`/organizations/${m.orgId}`)}>View Profile →</button>
          </div>
        </div>

        {/* Right: tab content */}
        <div>
          {/* Tabs */}
          <div style={{ display: 'flex', gap: 4, marginBottom: '1rem', background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 10, padding: 4 }}>
            {(['overview','payments','certificate','renewals'] as Tab[]).map((t) => (
              <button key={t} id={`tab-${t}`} onClick={() => setTab(t)} style={{
                flex: 1, padding: '8px 0', border: 'none', borderRadius: 8, fontWeight: 600, fontSize: '0.82rem', cursor: 'pointer', transition: 'all 0.2s',
                background: tab === t ? 'linear-gradient(135deg,#3b82f6,#6366f1)' : 'transparent',
                color: tab === t ? '#fff' : 'var(--clr-text-3)',
              }}>{t.charAt(0).toUpperCase() + t.slice(1)}</button>
            ))}
          </div>

          {/* Overview */}
          {tab === 'overview' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              {[
                ['Member No.', m.memberNo], ['Status', m.status], ['Tier', m.tier.name],
                ['Auto Renew', m.autoRenew ? 'Yes' : 'No'], ['Applied', new Date(m.appliedAt).toLocaleDateString()],
                ['Approved', m.approvedAt ? new Date(m.approvedAt).toLocaleDateString() : '—'],
                ['Start Date', m.startDate ? new Date(m.startDate).toLocaleDateString() : '—'],
                ['End Date', m.endDate ? new Date(m.endDate).toLocaleDateString() : '—'],
                ['Annual Fee', `${m.tier.currency} ${Number(m.tier.annualFee).toFixed(2)}`],
                ['COO Limit/mo', m.tier.maxCooPerMonth === null ? 'Unlimited' : String(m.tier.maxCooPerMonth)],
                ['Remarks', m.remarks ?? '—'],
              ].map(([label, value]) => (
                <div key={label as string} style={{ background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 10, padding: '14px 16px' }}>
                  <div style={{ fontSize: '0.68rem', color: 'var(--clr-text-3)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4 }}>{label}</div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 600 }}>{value}</div>
                </div>
              ))}

              {/* Features */}
              <div style={{ gridColumn: '1/-1', background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 10, padding: '14px 16px' }}>
                <div style={{ fontSize: '0.68rem', color: 'var(--clr-text-3)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>Tier Features</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {(m.tier.features as string[]).map((f) => (
                    <span key={f} style={{ padding: '3px 10px', borderRadius: 20, fontSize: '0.72rem', fontWeight: 600,
                      background: 'rgba(59,130,246,0.12)', color: '#3b82f6' }}>✓ {f}</span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Payments */}
          {tab === 'payments' && (
            <div style={{ background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 12, overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
                <thead>
                  <tr style={{ background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid var(--clr-border)' }}>
                    {['Invoice No.', 'Purpose', 'Amount', 'Status', 'Paid At', 'Actions'].map((h) => (
                      <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontWeight: 600, fontSize: '0.72rem', color: 'var(--clr-text-3)', textTransform: 'uppercase' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {m.payments.length === 0 ? (
                    <tr><td colSpan={6} style={{ padding: '2rem', textAlign: 'center', color: 'var(--clr-text-3)' }}>No payments</td></tr>
                  ) : m.payments.map((p) => (
                    <tr key={p.id} style={{ borderBottom: '1px solid var(--clr-border)' }}>
                      <td style={{ padding: '12px 16px', fontFamily: 'monospace', fontSize: '0.8rem' }}>{p.invoiceNo}</td>
                      <td style={{ padding: '12px 16px', fontSize: '0.8rem', color: 'var(--clr-text-2)' }}>{p.purpose.replace('_', ' ')}</td>
                      <td style={{ padding: '12px 16px', fontWeight: 700 }}>{p.currency} {Number(p.totalAmount).toFixed(2)}</td>
                      <td style={{ padding: '12px 16px' }}>
                        <span style={{ padding: '3px 8px', borderRadius: 20, fontSize: '0.7rem', fontWeight: 700,
                          color: PAYMENT_STATUS_COLOR[p.status] ?? '#fff', background: `${PAYMENT_STATUS_COLOR[p.status]}22` }}>
                          {p.status}
                        </span>
                      </td>
                      <td style={{ padding: '12px 16px', fontSize: '0.8rem', color: 'var(--clr-text-3)' }}>
                        {p.paidAt ? new Date(p.paidAt).toLocaleDateString() : '—'}
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        {p.status === 'PENDING' && (
                          <button id={`btn-confirm-pay-${p.id}`} className="btn" style={{ fontSize: '0.7rem', padding: '4px 10px', background: '#10d9a0', color: '#000' }}
                            onClick={() => doAction(`pay-${p.id}`, () => membershipApi.confirmPayment(id!, p.id))}>
                            Confirm Paid
                          </button>
                        )}
                        {p.paymentUrl && p.status === 'PENDING' && (
                          <a href={p.paymentUrl} target="_blank" rel="noreferrer" style={{ marginLeft: 6, fontSize: '0.7rem', color: 'var(--clr-primary)' }}>
                            Pay Link ↗
                          </a>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Certificate */}
          {tab === 'certificate' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {m.certificates.length === 0 ? (
                <div style={{ background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 12, padding: '3rem', textAlign: 'center', color: 'var(--clr-text-3)' }}>
                  No certificates issued yet
                </div>
              ) : m.certificates.map((c: MemberCertificate) => (
                <div key={c.id} style={{ background: 'var(--clr-surface)', border: `1px solid ${c.isRevoked ? '#ef444433' : 'var(--clr-border)'}`, borderRadius: 12, padding: '1.5rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
                    <div>
                      <div style={{ fontSize: '1rem', fontWeight: 800, fontFamily: 'monospace' }}>{c.certificateNo}</div>
                      {c.isRevoked && <span style={{ fontSize: '0.7rem', color: '#ef4444', fontWeight: 700 }}>⛔ REVOKED</span>}
                    </div>
                    <img src={c.qrCode} alt="QR code" style={{ width: 80, height: 80, borderRadius: 8, border: '1px solid var(--clr-border)' }} />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
                    <div><div style={{ fontSize: '0.68rem', color: 'var(--clr-text-3)' }}>ISSUED</div><div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{new Date(c.issuedAt).toLocaleDateString()}</div></div>
                    <div><div style={{ fontSize: '0.68rem', color: 'var(--clr-text-3)' }}>VALID FROM</div><div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{new Date(c.validFrom).toLocaleDateString()}</div></div>
                    <div><div style={{ fontSize: '0.68rem', color: 'var(--clr-text-3)' }}>VALID TO</div><div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{new Date(c.validTo).toLocaleDateString()}</div></div>
                  </div>
                  {!c.isRevoked && (
                    <div style={{ marginTop: 14, display: 'flex', gap: 8 }}>
                      <a href={`/api/v1/memberships/${id}/certificate/download`} className="btn btn-primary" style={{ fontSize: '0.8rem', padding: '6px 14px' }}>
                        ↓ Download
                      </a>
                      <button id="btn-revoke-cert" className="btn btn-ghost" style={{ fontSize: '0.8rem', color: '#ef4444' }}
                        onClick={() => { const r = window.prompt('Revocation reason:'); if (r) doAction('revoke', () => membershipApi.revokeCert(id!, r)).then(() => load()); }}>
                        Revoke
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Renewals */}
          {tab === 'renewals' && (
            <div style={{ background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 12, overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
                <thead>
                  <tr style={{ background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid var(--clr-border)' }}>
                    {['Date', 'Old End', 'New End', 'Fee', 'Status'].map((h) => (
                      <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontWeight: 600, fontSize: '0.72rem', color: 'var(--clr-text-3)', textTransform: 'uppercase' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {m.renewals.length === 0 ? (
                    <tr><td colSpan={5} style={{ padding: '2rem', textAlign: 'center', color: 'var(--clr-text-3)' }}>No renewals yet</td></tr>
                  ) : m.renewals.map((r: MembershipRenewal) => (
                    <tr key={r.id} style={{ borderBottom: '1px solid var(--clr-border)' }}>
                      <td style={{ padding: '12px 16px', fontSize: '0.8rem' }}>{new Date(r.createdAt).toLocaleDateString()}</td>
                      <td style={{ padding: '12px 16px', fontSize: '0.8rem', color: 'var(--clr-text-3)' }}>{new Date(r.oldEndDate).toLocaleDateString()}</td>
                      <td style={{ padding: '12px 16px', fontSize: '0.8rem', fontWeight: 600 }}>{new Date(r.newEndDate).toLocaleDateString()}</td>
                      <td style={{ padding: '12px 16px', fontWeight: 700 }}>{r.currency} {Number(r.feeAmount).toFixed(2)}</td>
                      <td style={{ padding: '12px 16px' }}>
                        <span style={{ padding: '3px 8px', borderRadius: 20, fontSize: '0.7rem', fontWeight: 700,
                          color: RENEWAL_STATUS_COLOR[r.status], background: `${RENEWAL_STATUS_COLOR[r.status]}22` }}>
                          {r.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
