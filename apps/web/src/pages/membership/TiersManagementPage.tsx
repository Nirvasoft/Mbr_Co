import React, { useState, useEffect } from 'react';
import { membershipApi, MembershipTier } from '../../api/membership.api';

export default function TiersManagementPage() {
  const [tiers, setTiers] = useState<MembershipTier[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<MembershipTier | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<any>({
    code: '', name: '', description: '', level: 1, annualFee: 0,
    currency: 'SGD', validityMonths: 12, maxCooPerMonth: '', autoApproval: false,
    features: '', isActive: true, sortOrder: 0,
  });

  const load = async () => {
    setLoading(true);
    const res = await membershipApi.listTiers();
    setTiers(res.data.data);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({ code: '', name: '', description: '', level: 1, annualFee: 0, currency: 'SGD', validityMonths: 12, maxCooPerMonth: '', autoApproval: false, features: '', isActive: true, sortOrder: 0 });
    setShowForm(true); setError(null);
  };

  const openEdit = (tier: MembershipTier) => {
    setEditing(tier);
    setForm({ ...tier, maxCooPerMonth: tier.maxCooPerMonth ?? '', features: (tier.features as string[]).join(', ') });
    setShowForm(true); setError(null);
  };

  const handleSave = async () => {
    setSubmitting(true); setError(null);
    try {
      const payload = {
        ...form,
        annualFee: Number(form.annualFee),
        level: Number(form.level),
        validityMonths: Number(form.validityMonths),
        sortOrder: Number(form.sortOrder),
        maxCooPerMonth: form.maxCooPerMonth === '' || form.maxCooPerMonth === null ? null : Number(form.maxCooPerMonth),
        features: form.features ? form.features.split(',').map((f: string) => f.trim()).filter(Boolean) : [],
      };
      if (editing) await membershipApi.updateTier(editing.id, payload);
      else await membershipApi.createTier(payload);
      setShowForm(false);
      load();
    } catch (e: any) {
      setError(e.response?.data?.message ?? 'Save failed');
    } finally { setSubmitting(false); }
  };

  const TIER_GRADIENTS = ['', 'linear-gradient(135deg,#64748b,#94a3b8)', 'linear-gradient(135deg,#3b82f6,#6366f1)', 'linear-gradient(135deg,#f59e0b,#f97316)'];

  return (
    <div style={{ padding: '2rem 2.5rem', minHeight: '100vh', background: 'var(--clr-bg)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>⚙️ Membership Tiers</h1>
          <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--clr-text-3)' }}>Manage tier configurations, fees, and feature flags</p>
        </div>
        <button id="btn-create-tier" className="btn"
          style={{ background: 'linear-gradient(135deg,#3b82f6,#6366f1)', color: '#fff', fontWeight: 600 }}
          onClick={openCreate}>+ New Tier</button>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '4rem', color: 'var(--clr-text-3)' }}>Loading…</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1.25rem' }}>
          {tiers.map((tier) => (
            <div key={tier.id} style={{ background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 16, overflow: 'hidden',
              opacity: tier.isActive ? 1 : 0.55 }}>
              <div style={{ background: TIER_GRADIENTS[tier.level] ?? TIER_GRADIENTS[1], padding: '18px 22px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <div style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.7)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Level {tier.level}</div>
                    <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#fff', marginTop: 2 }}>{tier.name}</div>
                    <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.6)', marginTop: 2 }}>{tier.code}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#fff' }}>{tier.currency} {Number(tier.annualFee).toFixed(0)}</div>
                    <div style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.7)' }}>/ year</div>
                  </div>
                </div>
              </div>

              <div style={{ padding: '16px 20px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
                  <div>
                    <div style={{ fontSize: '0.65rem', color: 'var(--clr-text-3)', textTransform: 'uppercase', fontWeight: 600 }}>Validity</div>
                    <div style={{ fontSize: '0.85rem', fontWeight: 600, marginTop: 2 }}>{tier.validityMonths} months</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.65rem', color: 'var(--clr-text-3)', textTransform: 'uppercase', fontWeight: 600 }}>COO Limit</div>
                    <div style={{ fontSize: '0.85rem', fontWeight: 600, marginTop: 2 }}>{tier.maxCooPerMonth === null ? '∞ Unlimited' : `${tier.maxCooPerMonth}/mo`}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.65rem', color: 'var(--clr-text-3)', textTransform: 'uppercase', fontWeight: 600 }}>Auto-approve</div>
                    <div style={{ fontSize: '0.85rem', fontWeight: 600, marginTop: 2 }}>{tier.autoApproval ? '✓ Yes' : '✗ No'}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.65rem', color: 'var(--clr-text-3)', textTransform: 'uppercase', fontWeight: 600 }}>Status</div>
                    <div style={{ marginTop: 2 }}>
                      <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '2px 8px', borderRadius: 20,
                        background: tier.isActive ? 'rgba(16,217,160,0.1)' : 'rgba(239,68,68,0.1)',
                        color: tier.isActive ? '#10d9a0' : '#ef4444' }}>
                        {tier.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Features */}
                <div style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: '0.65rem', color: 'var(--clr-text-3)', textTransform: 'uppercase', fontWeight: 600, marginBottom: 6 }}>Features</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                    {(tier.features as string[]).map((f) => (
                      <span key={f} style={{ fontSize: '0.7rem', padding: '2px 8px', borderRadius: 20, background: 'rgba(59,130,246,0.1)', color: '#3b82f6', fontWeight: 600 }}>{f}</span>
                    ))}
                  </div>
                </div>

                <button id={`btn-edit-tier-${tier.code}`} className="btn btn-ghost" style={{ width: '100%', fontSize: '0.8rem' }}
                  onClick={() => openEdit(tier)}>✏️ Edit Tier</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create/Edit Modal */}
      {showForm && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, backdropFilter: 'blur(4px)' }}>
          <div style={{ background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 16, padding: '2rem', width: 540, maxHeight: '90vh', overflowY: 'auto' }}>
            <h2 style={{ margin: '0 0 1.5rem', fontWeight: 800 }}>{editing ? 'Edit Tier' : 'Create New Tier'}</h2>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              {[
                { id: 'code', label: 'Code *', placeholder: 'BASIC', type: 'text', col: 1 },
                { id: 'name', label: 'Name *', placeholder: 'Basic Membership', type: 'text', col: 1 },
                { id: 'level', label: 'Level', placeholder: '1', type: 'number', col: 1 },
                { id: 'sortOrder', label: 'Sort Order', placeholder: '0', type: 'number', col: 1 },
                { id: 'annualFee', label: 'Annual Fee', placeholder: '0', type: 'number', col: 1 },
                { id: 'currency', label: 'Currency', placeholder: 'SGD', type: 'text', col: 1 },
                { id: 'validityMonths', label: 'Validity (months)', placeholder: '12', type: 'number', col: 1 },
                { id: 'maxCooPerMonth', label: 'Max COO/month (blank=unlimited)', placeholder: '', type: 'number', col: 1 },
              ].map(({ id, label, placeholder, type, col }) => (
                <div key={id} style={{ gridColumn: col === 2 ? '1/-1' : undefined }}>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>{label}</label>
                  <input id={`tier-form-${id}`} type={type} placeholder={placeholder} value={form[id] ?? ''}
                    onChange={(e) => setForm((f: any) => ({ ...f, [id]: e.target.value }))}
                    style={{ width: '100%', background: 'var(--clr-bg)', border: '1px solid var(--clr-border)', borderRadius: 8, padding: '9px 12px', color: 'var(--clr-text)', fontSize: '0.875rem', boxSizing: 'border-box' }} />
                </div>
              ))}
              <div style={{ gridColumn: '1/-1' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>Description</label>
                <textarea id="tier-form-description" rows={2} value={form.description ?? ''} onChange={(e) => setForm((f: any) => ({ ...f, description: e.target.value }))}
                  style={{ width: '100%', background: 'var(--clr-bg)', border: '1px solid var(--clr-border)', borderRadius: 8, padding: '9px 12px', color: 'var(--clr-text)', fontSize: '0.875rem', resize: 'vertical', boxSizing: 'border-box' }} />
              </div>
              <div style={{ gridColumn: '1/-1' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>Features (comma-separated)</label>
                <input id="tier-form-features" type="text" placeholder="COO Issuance, Digital Certificate, Priority Support"
                  value={form.features ?? ''} onChange={(e) => setForm((f: any) => ({ ...f, features: e.target.value }))}
                  style={{ width: '100%', background: 'var(--clr-bg)', border: '1px solid var(--clr-border)', borderRadius: 8, padding: '9px 12px', color: 'var(--clr-text)', fontSize: '0.875rem', boxSizing: 'border-box' }} />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" id="tier-form-autoApproval" checked={!!form.autoApproval} onChange={(e) => setForm((f: any) => ({ ...f, autoApproval: e.target.checked }))} style={{ accentColor: '#3b82f6', width: 14, height: 14 }} />
                <label htmlFor="tier-form-autoApproval" style={{ fontSize: '0.82rem', cursor: 'pointer' }}>Auto-approval on KYC approved</label>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" id="tier-form-isActive" checked={!!form.isActive} onChange={(e) => setForm((f: any) => ({ ...f, isActive: e.target.checked }))} style={{ accentColor: '#3b82f6', width: 14, height: 14 }} />
                <label htmlFor="tier-form-isActive" style={{ fontSize: '0.82rem', cursor: 'pointer' }}>Active (visible to applicants)</label>
              </div>
            </div>

            {error && <div style={{ marginTop: 12, padding: '10px 14px', background: 'rgba(239,68,68,0.1)', borderRadius: 8, color: '#ef4444', fontSize: '0.82rem' }}>{error}</div>}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: '1.5rem' }}>
              <button className="btn btn-ghost" onClick={() => setShowForm(false)}>Cancel</button>
              <button id="btn-save-tier" className="btn" disabled={submitting}
                style={{ background: 'linear-gradient(135deg,#3b82f6,#6366f1)', color: '#fff', fontWeight: 700 }}
                onClick={handleSave}>{submitting ? 'Saving…' : editing ? 'Save Changes' : 'Create Tier'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
