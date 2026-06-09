import React, { useState, useEffect, useCallback } from 'react';
import { useAuthStore } from '../../store/auth.store';
import { feeScheduleApi, FeeSchedule } from '../../api/billing.api';

// ============================================================
// Helpers
// ============================================================

const COO_TYPES = ['FORM_D', 'FORM_E', 'FORM_AI', 'ECO', 'NON_PREF'];

function InputRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
      <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'rgba(230,237,243,0.5)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{label}</label>
      {children}
    </div>
  );
}

const INPUT_STYLE: React.CSSProperties = {
  padding: '0.625rem 0.875rem', background: 'rgba(255,255,255,0.05)',
  border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8,
  color: 'var(--clr-text, #e6edf3)', fontSize: '0.875rem', fontFamily: 'inherit', width: '100%', boxSizing: 'border-box',
};

// ============================================================
// Schedule Form Modal
// ============================================================

const EMPTY_SCHEDULE: Partial<FeeSchedule> = {
  code: '', name: '', cooType: undefined, tierLevel: undefined,
  baseAmount: '0', currency: 'SGD', taxRate: '0.09',
  isActive: true, effectiveFrom: new Date().toISOString().split('T')[0], effectiveTo: undefined, rules: null,
};

function ScheduleModal({
  initial,
  
  onClose,
  onSaved,
}: {
  initial?: FeeSchedule;
  
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<Partial<FeeSchedule>>(initial ?? EMPTY_SCHEDULE);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [rulesRaw, setRulesRaw] = useState(initial?.rules ? JSON.stringify(initial.rules, null, 2) : '');

  function set(field: keyof FeeSchedule, value: any) {
    setForm(f => ({ ...f, [field]: value }));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      let rules = null;
      if (rulesRaw.trim()) {
        try { rules = JSON.parse(rulesRaw); } catch { setError('Invalid JSON in tiered rules'); setLoading(false); return; }
      }
      const payload = { ...form, rules };
      if (initial?.id) {
        await feeScheduleApi.update(initial.id, payload);
      } else {
        await feeScheduleApi.create(payload);
      }
      onSaved();
    } catch (e: any) {
      setError(e.message ?? 'Save failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 500, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', overflowY: 'auto' }}>
      <div style={{ background: 'var(--clr-surface, #161b2e)', borderRadius: 20, border: '1px solid rgba(255,255,255,0.1)', padding: '2rem', width: '100%', maxWidth: 580, position: 'relative' }}>
        <button onClick={onClose} style={{ position: 'absolute', top: 16, right: 16, background: 'none', border: 'none', color: 'rgba(230,237,243,0.4)', fontSize: '1.25rem', cursor: 'pointer' }}>✕</button>
        <h2 style={{ fontWeight: 800, fontSize: '1.125rem', marginBottom: '1.5rem' }}>{initial ? 'Edit' : 'New'} Fee Schedule</h2>

        {error && <div style={{ marginBottom: '1rem', padding: '0.75rem', background: 'rgba(220,53,69,0.1)', border: '1px solid rgba(220,53,69,0.25)', borderRadius: 8, color: '#f87171', fontSize: '0.8125rem' }}>{error}</div>}

        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <InputRow label="Code">
              <input required style={INPUT_STYLE} value={form.code ?? ''} onChange={e => set('code', e.target.value)} placeholder="e.g. FORM_D_TIER1" />
            </InputRow>
            <InputRow label="Name">
              <input required style={INPUT_STYLE} value={form.name ?? ''} onChange={e => set('name', e.target.value)} placeholder="e.g. Form D — Tier 1 Fee" />
            </InputRow>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <InputRow label="COO Type (optional)">
              <select style={INPUT_STYLE} value={form.cooType ?? ''} onChange={e => set('cooType', e.target.value || undefined)}>
                <option value="">All COO Types</option>
                {COO_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </InputRow>
            <InputRow label="Tier Level (optional)">
              <input type="number" style={INPUT_STYLE} value={form.tierLevel ?? ''} onChange={e => set('tierLevel', e.target.value ? Number(e.target.value) : undefined)} placeholder="e.g. 1" min={0} />
            </InputRow>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
            <InputRow label="Base Amount">
              <input required type="number" step="0.01" min="0" style={INPUT_STYLE} value={form.baseAmount ?? ''} onChange={e => set('baseAmount', e.target.value)} />
            </InputRow>
            <InputRow label="Currency">
              <input style={INPUT_STYLE} value={form.currency ?? 'SGD'} onChange={e => set('currency', e.target.value)} maxLength={3} />
            </InputRow>
            <InputRow label="Tax Rate (0.09 = 9%)">
              <input required type="number" step="0.0001" min="0" max="1" style={INPUT_STYLE} value={form.taxRate ?? ''} onChange={e => set('taxRate', e.target.value)} />
            </InputRow>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <InputRow label="Effective From">
              <input required type="date" style={INPUT_STYLE} value={form.effectiveFrom?.split('T')[0] ?? ''} onChange={e => set('effectiveFrom', e.target.value)} />
            </InputRow>
            <InputRow label="Effective To (optional)">
              <input type="date" style={INPUT_STYLE} value={form.effectiveTo?.split('T')[0] ?? ''} onChange={e => set('effectiveTo', e.target.value || undefined)} />
            </InputRow>
          </div>

          <InputRow label="Tiered Pricing Rules (JSON, optional)">
            <textarea
              style={{ ...INPUT_STYLE, minHeight: 100, resize: 'vertical', fontFamily: 'monospace', fontSize: '0.8125rem' }}
              value={rulesRaw}
              onChange={e => setRulesRaw(e.target.value)}
              placeholder={'{"tiered":[{"minValue":0,"amount":50},{"minValue":10000,"amount":80}]}'}
            />
          </InputRow>

          <InputRow label="Active">
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.875rem' }}>
              <input type="checkbox" checked={form.isActive ?? true} onChange={e => set('isActive', e.target.checked)} style={{ accentColor: '#4f72fa', width: 16, height: 16 }} />
              <span>This fee schedule is active</span>
            </label>
          </InputRow>

          <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
            <button type="submit" disabled={loading} id="fee-schedule-save" style={{ flex: 1, padding: '0.875rem', background: 'linear-gradient(135deg,#4f72fa,#7c5cfc)', border: 'none', borderRadius: 10, color: '#fff', fontWeight: 700, fontSize: '0.9375rem', cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.7 : 1, fontFamily: 'inherit' }}>
              {loading ? 'Saving…' : 'Save'}
            </button>
            <button type="button" onClick={onClose} style={{ padding: '0.875rem 1.5rem', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, color: 'rgba(230,237,243,0.7)', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================
// Main Page
// ============================================================

export default function FeeSchedulePage() {
  const { accessToken: token } = useAuthStore() as any;

  const [schedules, setSchedules] = useState<FeeSchedule[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FeeSchedule | undefined>();

  const load = useCallback(async () => {
    
    setLoading(true); setError('');
    try {
      const data = await feeScheduleApi.list();
      setSchedules(data);
    } catch (e: any) {
      setError(e.message ?? 'Failed to load fee schedules');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  function openCreate() { setEditing(undefined); setModalOpen(true); }
  function openEdit(s: FeeSchedule) { setEditing(s); setModalOpen(true); }

  return (
    <>
      <style>{`
        @keyframes spin { to{transform:rotate(360deg)} }
        @keyframes fadeUp { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:translateY(0)} }
        .fs-row:hover { background:rgba(79,114,250,0.04) !important; }
        .fs-row { transition:background 0.15s; }
      `}</style>

      <div className="page-container" style={{ animation: 'fadeUp 0.3s ease' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.75rem' }}>
          <div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: '0 0 0.25rem' }}>💰 Fee Schedules</h1>
            <p style={{ margin: 0, color: 'rgba(230,237,243,0.5)', fontSize: '0.875rem' }}>Manage COO application and membership fees by type and tier level</p>
          </div>
          <button id="add-fee-schedule" onClick={openCreate} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.75rem 1.5rem', background: 'linear-gradient(135deg,#4f72fa,#7c5cfc)', border: 'none', borderRadius: 10, color: '#fff', fontWeight: 700, fontSize: '0.875rem', cursor: 'pointer', fontFamily: 'inherit' }}>
            + New Schedule
          </button>
        </div>

        {error && <div style={{ padding: '0.875rem', background: 'rgba(220,53,69,0.1)', border: '1px solid rgba(220,53,69,0.25)', borderRadius: 10, color: '#f87171', fontSize: '0.875rem', marginBottom: '1rem' }}>{error}</div>}

        <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 16, overflow: 'hidden' }}>
          {/* Table header */}
          <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr 1fr 0.7fr 0.7fr 0.7fr 0.7fr 80px', gap: '0.75rem', padding: '0.875rem 1.25rem', borderBottom: '1px solid rgba(255,255,255,0.07)', fontSize: '0.7rem', fontWeight: 700, color: 'rgba(230,237,243,0.4)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            <span>Name / Code</span>
            <span>COO Type</span>
            <span>Tier</span>
            <span>Base Amount</span>
            <span>Tax Rate</span>
            <span>Currency</span>
            <span>Status</span>
            <span></span>
          </div>

          {loading && (
            <div style={{ padding: '3rem', textAlign: 'center' }}>
              <div style={{ width: 36, height: 36, border: '3px solid rgba(79,114,250,0.2)', borderTopColor: '#4f72fa', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto' }} />
            </div>
          )}

          {!loading && schedules.length === 0 && (
            <div style={{ padding: '3rem', textAlign: 'center' }}>
              <div style={{ fontSize: '2.5rem', marginBottom: '0.75rem' }}>📋</div>
              <p style={{ color: 'rgba(230,237,243,0.35)', margin: 0, fontSize: '0.875rem' }}>No fee schedules yet. Create the first one.</p>
            </div>
          )}

          {!loading && schedules.map((s, idx) => (
            <div
              key={s.id}
              id={`fee-schedule-row-${idx}`}
              className="fs-row"
              style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr 1fr 0.7fr 0.7fr 0.7fr 0.7fr 80px', gap: '0.75rem', padding: '1rem 1.25rem', borderBottom: '1px solid rgba(255,255,255,0.04)', alignItems: 'center' }}
            >
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--clr-text, #e6edf3)' }}>{s.name}</div>
                <div style={{ fontFamily: 'monospace', fontSize: '0.75rem', color: 'rgba(230,237,243,0.4)', marginTop: 2 }}>{s.code}</div>
              </div>
              <div style={{ fontSize: '0.8125rem', color: 'rgba(230,237,243,0.7)' }}>{s.cooType ?? '—'}</div>
              <div style={{ fontSize: '0.8125rem', color: 'rgba(230,237,243,0.7)' }}>{s.tierLevel != null ? `Level ${s.tierLevel}` : 'All Tiers'}</div>
              <div style={{ fontWeight: 700, fontSize: '0.875rem', color: 'var(--clr-text, #e6edf3)' }}>{Number(s.baseAmount).toFixed(2)}</div>
              <div style={{ fontSize: '0.8125rem', color: 'rgba(230,237,243,0.6)' }}>{(Number(s.taxRate) * 100).toFixed(0)}%</div>
              <div style={{ fontSize: '0.8125rem', color: 'rgba(230,237,243,0.6)' }}>{s.currency}</div>
              <div>
                <span style={{ padding: '0.2rem 0.5rem', borderRadius: 100, fontSize: '0.7rem', fontWeight: 700, background: s.isActive ? 'rgba(74,222,128,0.12)' : 'rgba(100,116,139,0.12)', color: s.isActive ? '#4ade80' : '#64748b' }}>
                  {s.isActive ? 'Active' : 'Inactive'}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button onClick={() => openEdit(s)} style={{ padding: '0.375rem 0.75rem', background: 'rgba(79,114,250,0.12)', border: '1px solid rgba(79,114,250,0.25)', borderRadius: 7, color: 'var(--clr-primary, #4f72fa)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
                  Edit
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {modalOpen && (
        <ScheduleModal
          
          initial={editing}
          onClose={() => setModalOpen(false)}
          onSaved={() => { setModalOpen(false); load(); }}
        />
      )}
    </>
  );
}
