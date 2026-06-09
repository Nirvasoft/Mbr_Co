import React, { useEffect, useState } from 'react';
import { rulesApi, CountryRule } from '../../api/rules.api';

const STATUSES = ['OPEN', 'RESTRICTED', 'EMBARGO', 'SUSPENDED'];
const STATUS_COLOR: Record<string, string> = { OPEN: '#22c55e', RESTRICTED: '#f97316', EMBARGO: '#ef4444', SUSPENDED: '#a855f7' };
const AGREEMENTS = ['ASEAN_ATIGA', 'RCEP', 'CSFTA', 'EUSFTA', 'USSFTA'];

const COUNTRIES = [
  'SG','MY','TH','ID','PH','VN','MM','KH','LA','BN',
  'CN','JP','KR','AU','NZ','IN','US','GB','EU',
];

function StatusBadge({ status }: { status: string }) {
  const color = STATUS_COLOR[status] ?? '#6b7280';
  return (
    <span style={{ background: `${color}18`, color, border: `1px solid ${color}30`, padding: '2px 10px', borderRadius: 12, fontSize: '0.75rem', fontWeight: 700 }}>
      {status}
    </span>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}
      onClick={onClose}>
      <div style={{ background: 'var(--clr-surface)', borderRadius: 14, padding: '1.75rem', width: '100%', maxWidth: 560, maxHeight: '90vh', overflowY: 'auto' }}
        onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 800 }}>{title}</h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--clr-text-3)', cursor: 'pointer', fontSize: '1.25rem' }}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

const EMPTY_FORM = () => ({
  fromCountry: 'SG', toCountry: 'MY', tradeAgreement: 'ASEAN_ATIGA',
  status: 'OPEN', preferentialRate: '', effectiveFrom: '2024-01-01', effectiveTo: '',
  notes: '',
});

export default function CountryRuleAdminPage() {
  const [rules,   setRules]   = useState<CountryRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState('');
  const [filter,  setFilter]  = useState({ status: '' });
  const [modal,   setModal]   = useState<'create' | 'edit' | null>(null);
  const [editing, setEditing] = useState<CountryRule | null>(null);
  const [form,    setForm]    = useState<any>(EMPTY_FORM());
  const [saving,  setSaving]  = useState(false);
  const [formErr, setFormErr] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await rulesApi.listCountryRules({ status: filter.status || undefined });
      setRules(res.data.data);
    } catch { setError('Failed to load country rules'); }
    finally   { setLoading(false); }
  };
  useEffect(() => { load(); }, [filter.status]);

  function openCreate() { setForm(EMPTY_FORM()); setEditing(null); setModal('create'); setFormErr(''); }
  function openEdit(r: CountryRule) {
    setEditing(r);
    setForm({
      fromCountry:     r.fromCountry, toCountry: r.toCountry,
      tradeAgreement:  r.tradeAgreement ?? '',
      status:          r.status,
      preferentialRate:r.preferentialRate ? (Number(r.preferentialRate) * 100).toFixed(2) : '',
      effectiveFrom:   r.effectiveFrom?.slice(0,10) ?? '',
      effectiveTo:     r.effectiveTo?.slice(0,10)   ?? '',
      notes:           r.notes ?? '',
    });
    setModal('edit'); setFormErr('');
  }

  async function handleSave() {
    if (!form.fromCountry || !form.toCountry) { setFormErr('From/To countries are required'); return; }
    setSaving(true); setFormErr('');
    try {
      const payload = {
        fromCountry:     form.fromCountry,
        toCountry:       form.toCountry,
        tradeAgreement:  form.tradeAgreement || undefined,
        status:          form.status,
        preferentialRate:form.preferentialRate ? Number(form.preferentialRate) / 100 : undefined,
        effectiveFrom:   form.effectiveFrom ? new Date(form.effectiveFrom).toISOString() : undefined,
        effectiveTo:     form.effectiveTo   ? new Date(form.effectiveTo).toISOString()   : undefined,
        notes:           form.notes || undefined,
      };
      if (modal === 'create') await rulesApi.createCountryRule(payload);
      else                    await rulesApi.updateCountryRule(editing!.id, payload);
      setModal(null); load();
    } catch (err: any) { setFormErr(err.response?.data?.message ?? 'Save failed'); }
    finally { setSaving(false); }
  }

  return (
    <div className="page-container" style={{ maxWidth: 1100 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.75rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ margin: '0 0 0.35rem', fontSize: '1.6rem', fontWeight: 900 }}>🌍 Country Trade Rules</h1>
          <p style={{ margin: 0, color: 'var(--clr-text-3)', fontSize: '0.9rem' }}>Manage trade route statuses — embargoes, restrictions, and preferential rates</p>
        </div>
        <button className="btn btn-primary" onClick={openCreate} style={{ height: 42, paddingInline: '1.25rem', fontWeight: 700 }}>+ Add Rule</button>
      </div>

      {/* Filters */}
      <div className="card" style={{ padding: '0.875rem 1.25rem', marginBottom: '1.25rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div>
          <label className="form-label">Status</label>
          <select className="form-input" value={filter.status} onChange={e => setFilter(f => ({ ...f, status: e.target.value }))}>
            <option value="">All statuses</option>
            {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      </div>

      {error && <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{error}</div>}

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {[1,2,3].map(i => <div key={i} className="card" style={{ height: 60, background: 'var(--clr-surface-2)', animation: 'pulse 1.5s infinite' }} />)}
        </div>
      ) : rules.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--clr-text-3)' }}>
          <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>🌍</div>
          <div style={{ fontWeight: 600 }}>No country rules found</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <div style={{ fontSize: '0.8125rem', color: 'var(--clr-text-3)', marginBottom: '0.25rem' }}>{rules.length} rule{rules.length !== 1 ? 's' : ''}</div>
          {rules.map((r) => (
            <div key={r.id} className="card" style={{ padding: '0.875rem 1.25rem', display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
              <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--clr-text)', minWidth: 120 }}>
                {r.fromCountry} → {r.toCountry}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--clr-text-3)' }}>{r.tradeAgreement ?? 'Any agreement'}</div>
                {r.preferentialRate && <div style={{ fontSize: '0.75rem', color: '#22c55e' }}>Rate: {(Number(r.preferentialRate) * 100).toFixed(2)}%</div>}
                {r.notes && <div style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)' }}>{r.notes}</div>}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)', textAlign: 'right' }}>
                {new Date(r.effectiveFrom).toLocaleDateString()}
                {r.effectiveTo && ` – ${new Date(r.effectiveTo).toLocaleDateString()}`}
              </div>
              <StatusBadge status={r.status} />
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button onClick={() => openEdit(r)} className="btn btn-ghost" style={{ fontSize: '0.8rem', padding: '0.3rem 0.75rem' }}>Edit</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modal && (
        <Modal title={modal === 'create' ? 'Add Country Rule' : 'Edit Country Rule'} onClose={() => setModal(null)}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label className="form-label">From Country *</label>
                <select className="form-input" value={form.fromCountry} onChange={e => setForm((f: any) => ({ ...f, fromCountry: e.target.value }))}>
                  {COUNTRIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="form-label">To Country *</label>
                <select className="form-input" value={form.toCountry} onChange={e => setForm((f: any) => ({ ...f, toCountry: e.target.value }))}>
                  {COUNTRIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="form-label">Status *</label>
                <select className="form-input" value={form.status} onChange={e => setForm((f: any) => ({ ...f, status: e.target.value }))}>
                  {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label className="form-label">Trade Agreement</label>
                <select className="form-input" value={form.tradeAgreement} onChange={e => setForm((f: any) => ({ ...f, tradeAgreement: e.target.value }))}>
                  <option value="">Any</option>
                  {AGREEMENTS.map(a => <option key={a} value={a}>{a}</option>)}
                </select>
              </div>
              <div>
                <label className="form-label">Preferential Rate (%)</label>
                <input className="form-input" type="number" min={0} max={100} step={0.01} value={form.preferentialRate}
                  onChange={e => setForm((f: any) => ({ ...f, preferentialRate: e.target.value }))} placeholder="0.00" />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label className="form-label">Effective From</label>
                <input className="form-input" type="date" value={form.effectiveFrom} onChange={e => setForm((f: any) => ({ ...f, effectiveFrom: e.target.value }))} />
              </div>
              <div>
                <label className="form-label">Effective To</label>
                <input className="form-input" type="date" value={form.effectiveTo} onChange={e => setForm((f: any) => ({ ...f, effectiveTo: e.target.value }))} />
              </div>
            </div>
            <div>
              <label className="form-label">Notes</label>
              <input className="form-input" value={form.notes} onChange={e => setForm((f: any) => ({ ...f, notes: e.target.value }))} placeholder="Any notes on restrictions" />
            </div>
            {formErr && <div className="alert alert-error">{formErr}</div>}
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
              <button className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
              <button className="btn btn-primary" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : modal === 'create' ? 'Create Rule' : 'Save Changes'}</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
