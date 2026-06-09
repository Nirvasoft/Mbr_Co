import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { membershipApi, MembershipTier } from '../../api/membership.api';
import { organizationApi, Organization } from '../../api/organization.api';

const TIER_GRADIENTS = [
  'linear-gradient(135deg,#64748b,#94a3b8)',
  'linear-gradient(135deg,#3b82f6,#6366f1)',
  'linear-gradient(135deg,#f59e0b,#f97316)',
];
const TIER_LABELS = ['', '🥉 Basic', '🥈 Premium', '🥇 Corporate'];

export default function ApplyMembershipPage() {
  const navigate = useNavigate();
  const [tiers, setTiers] = useState<MembershipTier[]>([]);
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [selectedTier, setSelectedTier] = useState<MembershipTier | null>(null);
  const [orgId, setOrgId] = useState('');
  const [autoRenew, setAutoRenew] = useState(false);
  const [remarks, setRemarks] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([membershipApi.listTiers(), organizationApi.list({ limit: 100, status: 'ACTIVE' })])
      .then(([t, o]) => { setTiers(t.data.data); setOrgs(o.data.data); })
      .finally(() => setLoading(false));
  }, []);

  const handleSubmit = async () => {
    if (!selectedTier || !orgId) { setError('Please select an organization and a tier.'); return; }
    setSubmitting(true); setError(null);
    try {
      const res = await membershipApi.apply({ orgId, tierId: selectedTier.id, autoRenew, remarks: remarks || undefined });
      const membershipId = res.data.data.membership.id;
      navigate(`/memberships/${membershipId}`, { state: { justApplied: true } });
    } catch (e: any) {
      setError(e.response?.data?.message ?? 'Application failed. Please try again.');
    } finally { setSubmitting(false); }
  };

  if (loading) return <div style={{ padding: '4rem', textAlign: 'center' }}>Loading…</div>;

  return (
    <div style={{ padding: '2rem 2.5rem', minHeight: '100vh', background: 'var(--clr-bg)' }}>
      <div style={{ maxWidth: 960, margin: '0 auto' }}>
        {/* Header */}
        <div style={{ marginBottom: '2rem' }}>
          <button className="btn btn-ghost" style={{ marginBottom: 12, fontSize: '0.8rem' }}
            onClick={() => navigate('/memberships')}>← Back to Memberships</button>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>Apply for Membership</h1>
          <p style={{ margin: '6px 0 0', color: 'var(--clr-text-3)', fontSize: '0.875rem' }}>
            Choose a tier that fits your organization's needs
          </p>
        </div>

        {/* Step 1: Tier selection */}
        <div style={{ marginBottom: '2rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--clr-text-3)', marginBottom: '1rem' }}>
            Step 1 — Select Membership Tier
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
            {tiers.map((tier, i) => {
              const isSelected = selectedTier?.id === tier.id;
              const grad = TIER_GRADIENTS[i % TIER_GRADIENTS.length];
              return (
                <div key={tier.id} id={`tier-card-${tier.code}`}
                  onClick={() => setSelectedTier(tier)}
                  style={{
                    borderRadius: 16, overflow: 'hidden', cursor: 'pointer',
                    border: `2px solid ${isSelected ? '#3b82f6' : 'var(--clr-border)'}`,
                    boxShadow: isSelected ? '0 0 0 3px rgba(59,130,246,0.2)' : 'none',
                    transition: 'all 0.2s', background: 'var(--clr-surface)',
                    transform: isSelected ? 'translateY(-2px)' : 'none',
                  }}>
                  {/* Gradient header */}
                  <div style={{ background: grad, padding: '20px 24px 16px' }}>
                    <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#fff' }}>{TIER_LABELS[tier.level] ?? tier.name}</div>
                    <div style={{ marginTop: 4 }}>
                      <span style={{ fontSize: '1.75rem', fontWeight: 900, color: '#fff' }}>{tier.currency} {Number(tier.annualFee).toFixed(0)}</span>
                      <span style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.75)', marginLeft: 4 }}>/ year</span>
                    </div>
                  </div>
                  {/* Features */}
                  <div style={{ padding: '16px 20px' }}>
                    {tier.description && <p style={{ margin: '0 0 12px', fontSize: '0.82rem', color: 'var(--clr-text-3)' }}>{tier.description}</p>}
                    <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <li style={{ fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ color: '#10d9a0' }}>✓</span>
                        <span>{tier.maxCooPerMonth === null ? 'Unlimited COO / month' : `${tier.maxCooPerMonth} COO applications / month`}</span>
                      </li>
                      <li style={{ fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ color: '#10d9a0' }}>✓</span>
                        <span>{tier.validityMonths} months validity</span>
                      </li>
                      {(tier.features as string[]).slice(0, 4).map((f) => (
                        <li key={f} style={{ fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ color: '#10d9a0' }}>✓</span><span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  {isSelected && (
                    <div style={{ padding: '10px 20px', borderTop: '1px solid var(--clr-border)', background: 'rgba(59,130,246,0.06)',
                      textAlign: 'center', fontSize: '0.78rem', fontWeight: 700, color: '#3b82f6' }}>
                      ✓ Selected
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Step 2: Application form */}
        <div style={{ background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 16, padding: '1.5rem', marginBottom: '1.5rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--clr-text-3)', marginBottom: '1.25rem' }}>
            Step 2 — Application Details
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            {/* Organization selector */}
            <div style={{ gridColumn: '1/-1' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 6 }}>Organization *</label>
              <select id="apply-org-select" value={orgId} onChange={(e) => setOrgId(e.target.value)}
                style={{ width: '100%', background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 8,
                  padding: '10px 14px', color: 'var(--clr-text)', fontSize: '0.875rem' }}>
                <option value="">— Select Organization —</option>
                {orgs.map((o) => <option key={o.id} value={o.id}>{o.legalName} {o.uen ? `(${o.uen})` : ''}</option>)}
              </select>
            </div>

            {/* Auto-renew */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <input type="checkbox" id="apply-auto-renew" checked={autoRenew} onChange={(e) => setAutoRenew(e.target.checked)}
                style={{ width: 16, height: 16, accentColor: '#3b82f6' }} />
              <label htmlFor="apply-auto-renew" style={{ fontSize: '0.875rem', fontWeight: 500, cursor: 'pointer' }}>
                Auto-renew membership
              </label>
            </div>

            {/* Remarks */}
            <div style={{ gridColumn: '1/-1' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 6 }}>Remarks (optional)</label>
              <textarea id="apply-remarks" value={remarks} onChange={(e) => setRemarks(e.target.value)} rows={3}
                placeholder="Any additional notes for the reviewer…"
                style={{ width: '100%', background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 8,
                  padding: '10px 14px', color: 'var(--clr-text)', fontSize: '0.875rem', resize: 'vertical', boxSizing: 'border-box' }} />
            </div>
          </div>
        </div>

        {/* Invoice preview */}
        {selectedTier && (
          <div style={{ background: 'rgba(59,130,246,0.05)', border: '1px solid rgba(59,130,246,0.2)', borderRadius: 12, padding: '1.25rem', marginBottom: '1.5rem' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--clr-primary)', marginBottom: 12 }}>
              Invoice Preview
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, fontSize: '0.85rem' }}>
              <span style={{ color: 'var(--clr-text-2)' }}>{selectedTier.name} Membership ({selectedTier.validityMonths} months)</span>
              <span style={{ fontWeight: 600 }}>{selectedTier.currency} {Number(selectedTier.annualFee).toFixed(2)}</span>
              <span style={{ color: 'var(--clr-text-3)' }}>GST (9%)</span>
              <span style={{ color: 'var(--clr-text-3)' }}>{selectedTier.currency} {(Number(selectedTier.annualFee) * 0.09).toFixed(2)}</span>
              <span style={{ fontWeight: 800, borderTop: '1px solid var(--clr-border)', paddingTop: 8 }}>Total</span>
              <span style={{ fontWeight: 800, borderTop: '1px solid var(--clr-border)', paddingTop: 8, color: 'var(--clr-primary)' }}>
                {selectedTier.currency} {(Number(selectedTier.annualFee) * 1.09).toFixed(2)}
              </span>
            </div>
          </div>
        )}

        {/* Error */}
        {error && <div style={{ padding: '12px 16px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 8, color: '#ef4444', fontSize: '0.85rem', marginBottom: '1rem' }}>{error}</div>}

        {/* Submit */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button className="btn btn-ghost" onClick={() => navigate('/memberships')}>Cancel</button>
          <button id="btn-submit-application" className="btn" disabled={submitting || !selectedTier || !orgId}
            onClick={handleSubmit}
            style={{ background: 'linear-gradient(135deg,#3b82f6,#6366f1)', color: '#fff', fontWeight: 700, padding: '10px 28px', minWidth: 180 }}>
            {submitting ? 'Submitting…' : '✓ Submit Application'}
          </button>
        </div>
      </div>
    </div>
  );
}
