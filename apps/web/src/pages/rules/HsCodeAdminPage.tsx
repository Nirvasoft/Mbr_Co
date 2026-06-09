import React, { useEffect, useState } from 'react';
import { rulesApi } from '../../api/rules.api';

// ── helpers ────────────────────────────────────────────────────
const AGREEMENTS = ['ASEAN_ATIGA', 'RCEP', 'CSFTA', 'EUSFTA', 'USSFTA'];
const CRITERIA_ALL = ['WO', 'CTC', 'RVC'];
const CTC_LEVELS = ['CC', 'CH', 'CS'];

function Badge({ label, color }: { label: string; color?: string }) {
  const c = color ?? '#4f72fa';
  return (
    <span style={{ background: `${c}18`, color: c, border: `1px solid ${c}30`,
      padding: '2px 8px', borderRadius: 12, fontSize: '0.72rem', fontWeight: 700 }}>
      {label}
    </span>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}
      onClick={onClose}>
      <div style={{ background: 'var(--clr-surface)', borderRadius: 14, padding: '1.75rem', width: '100%', maxWidth: 620, maxHeight: '90vh', overflowY: 'auto' }}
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

type Rule = any;

const EMPTY_FORM = () => ({
  tradeAgreement: 'ASEAN_ATIGA', hsChapter: '', hsCode: '',
  description: '', originCriteria: ['RVC'],
  rvcThreshold: 40, ctcLevel: 'CC',
  psrRule: '', effectiveFrom: '2024-01-01T00:00:00.000Z', effectiveTo: '',
  sourceDocument: '',
});

export default function HsCodeAdminPage() {
  const [rules,   setRules]   = useState<Rule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState('');
  const [filter,  setFilter]  = useState({ tradeAgreement: '', chapter: '' });
  const [modal,   setModal]   = useState<'create' | 'edit' | null>(null);
  const [editing, setEditing] = useState<Rule | null>(null);
  const [form,    setForm]    = useState<any>(EMPTY_FORM());
  const [saving,  setSaving]  = useState(false);
  const [formErr, setFormErr] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await rulesApi.listHsCodes({ tradeAgreement: filter.tradeAgreement || undefined, chapter: filter.chapter || undefined });
      setRules(res.data.data);
    } catch { setError('Failed to load HS code rules'); }
    finally   { setLoading(false); }
  };
  useEffect(() => { load(); }, [filter.tradeAgreement, filter.chapter]);

  function openCreate() { setForm(EMPTY_FORM()); setEditing(null); setModal('create'); setFormErr(''); }
  function openEdit(r: Rule) {
    setEditing(r);
    setForm({
      tradeAgreement: r.tradeAgreement, hsChapter: r.hsChapter, hsCode: r.hsCode ?? '',
      description: r.description ?? '', originCriteria: r.originCriteria ?? ['RVC'],
      rvcThreshold: r.rvcThreshold ?? 40, ctcLevel: r.ctcLevel ?? 'CC',
      psrRule: r.psrRule ?? '', effectiveFrom: r.effectiveFrom?.slice(0,10) ?? '',
      effectiveTo: r.effectiveTo?.slice(0,10) ?? '', sourceDocument: r.sourceDocument ?? '',
    });
    setModal('edit'); setFormErr('');
  }

  const toggleCriteria = (c: string) =>
    setForm((f: any) => ({ ...f, originCriteria: f.originCriteria.includes(c)
      ? f.originCriteria.filter((x: string) => x !== c)
      : [...f.originCriteria, c] }));

  async function handleSave() {
    if (!form.tradeAgreement || !form.hsChapter) { setFormErr('Trade agreement and chapter are required'); return; }
    if (form.originCriteria.length === 0) { setFormErr('Select at least one origin criterion'); return; }
    setSaving(true); setFormErr('');
    try {
      const payload = {
        ...form,
        hsCode:        form.hsCode   || undefined,
        effectiveFrom: form.effectiveFrom ? new Date(form.effectiveFrom).toISOString() : undefined,
        effectiveTo:   form.effectiveTo   ? new Date(form.effectiveTo).toISOString()   : undefined,
        rvcThreshold:  form.originCriteria.includes('RVC') ? Number(form.rvcThreshold) : undefined,
        ctcLevel:      form.originCriteria.includes('CTC') ? form.ctcLevel             : undefined,
        sourceDocument:form.sourceDocument || undefined,
        description:   form.description   || undefined,
        psrRule:       form.psrRule       || undefined,
      };
      if (modal === 'create') await rulesApi.createHsCodeRule(payload);
      else                    await rulesApi.updateHsCodeRule(editing.id, payload);
      setModal(null); load();
    } catch (err: any) { setFormErr(err.response?.data?.message ?? 'Save failed'); }
    finally { setSaving(false); }
  }

  async function handleDelete(id: string) {
    if (!window.confirm('Delete this HS code rule?')) return;
    try { await rulesApi.deleteHsCodeRule(id); load(); }
    catch { alert('Delete failed'); }
  }

  return (
    <div className="page-container" style={{ maxWidth: 1100 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.75rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ margin: '0 0 0.35rem', fontSize: '1.6rem', fontWeight: 900 }}>🗂️ HS Code Rules</h1>
          <p style={{ margin: 0, color: 'var(--clr-text-3)', fontSize: '0.9rem' }}>Manage origin criteria rules per HS code and trade agreement</p>
        </div>
        <button className="btn btn-primary" onClick={openCreate} style={{ height: 42, paddingInline: '1.25rem', fontWeight: 700 }}>+ Add Rule</button>
      </div>

      {/* Filters */}
      <div className="card" style={{ padding: '0.875rem 1.25rem', marginBottom: '1.25rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div>
          <label className="form-label">Trade Agreement</label>
          <select className="form-input" value={filter.tradeAgreement} onChange={e => setFilter(f => ({ ...f, tradeAgreement: e.target.value }))}>
            <option value="">All</option>
            {AGREEMENTS.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
        <div>
          <label className="form-label">Chapter</label>
          <input className="form-input" style={{ width: 80 }} maxLength={2} placeholder="e.g. 61"
            value={filter.chapter} onChange={e => setFilter(f => ({ ...f, chapter: e.target.value }))} />
        </div>
      </div>

      {error && <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{error}</div>}

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {[1,2,3].map(i => <div key={i} className="card" style={{ height: 60, background: 'var(--clr-surface-2)', animation: 'pulse 1.5s infinite' }} />)}
        </div>
      ) : rules.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--clr-text-3)' }}>
          <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>📋</div>
          <div style={{ fontWeight: 600 }}>No HS code rules found</div>
          <div style={{ fontSize: '0.875rem' }}>Create the first rule to enable origin compliance checks</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <div style={{ fontSize: '0.8125rem', color: 'var(--clr-text-3)', marginBottom: '0.25rem' }}>{rules.length} rule{rules.length !== 1 ? 's' : ''}</div>
          {rules.map((r: Rule) => (
            <div key={r.id} className="card" style={{ padding: '0.875rem 1.25rem', display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
              <div style={{ fontFamily: 'monospace', fontWeight: 800, color: 'var(--clr-primary)', background: 'rgba(79,114,250,0.1)', padding: '0.25rem 0.625rem', borderRadius: 6, fontSize: '0.9rem', flexShrink: 0 }}>
                {r.hsCode ?? `Ch.${r.hsChapter}`}
              </div>
              <div style={{ flex: 1, minWidth: 120 }}>
                <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>{r.description ?? '—'}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)' }}>{r.tradeAgreement}</div>
              </div>
              <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                {(r.originCriteria ?? []).map((c: string) => <Badge key={c} label={c} color={c === 'WO' ? '#22c55e' : c === 'CTC' ? '#4f72fa' : '#f97316'} />)}
                {r.rvcThreshold && <Badge label={`RVC≥${r.rvcThreshold}%`} color="#f97316" />}
                {r.ctcLevel && <Badge label={r.ctcLevel} color="#4f72fa" />}
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button onClick={() => openEdit(r)} className="btn btn-ghost" style={{ fontSize: '0.8rem', padding: '0.3rem 0.75rem' }}>Edit</button>
                <button onClick={() => handleDelete(r.id)} className="btn btn-ghost" style={{ fontSize: '0.8rem', padding: '0.3rem 0.75rem', color: '#ef4444' }}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create/Edit Modal */}
      {modal && (
        <Modal title={modal === 'create' ? 'Add HS Code Rule' : 'Edit HS Code Rule'} onClose={() => setModal(null)}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label className="form-label">Trade Agreement *</label>
                <select className="form-input" value={form.tradeAgreement} onChange={e => setForm((f: any) => ({ ...f, tradeAgreement: e.target.value }))}>
                  {AGREEMENTS.map(a => <option key={a} value={a}>{a}</option>)}
                </select>
              </div>
              <div>
                <label className="form-label">HS Chapter * (2-digit)</label>
                <input className="form-input" maxLength={2} value={form.hsChapter} onChange={e => setForm((f: any) => ({ ...f, hsChapter: e.target.value }))} placeholder="61" />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label className="form-label">HS Code (leave blank for chapter-level)</label>
                <input className="form-input" value={form.hsCode} onChange={e => setForm((f: any) => ({ ...f, hsCode: e.target.value }))} placeholder="6110.20" />
              </div>
              <div>
                <label className="form-label">Description</label>
                <input className="form-input" value={form.description} onChange={e => setForm((f: any) => ({ ...f, description: e.target.value }))} />
              </div>
            </div>
            <div>
              <label className="form-label">Origin Criteria * (select all that apply)</label>
              <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.35rem' }}>
                {CRITERIA_ALL.map(c => (
                  <label key={c} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', fontSize: '0.875rem' }}>
                    <input type="checkbox" checked={form.originCriteria.includes(c)} onChange={() => toggleCriteria(c)} style={{ accentColor: 'var(--clr-primary)' }} />
                    {c}
                  </label>
                ))}
              </div>
            </div>
            {form.originCriteria.includes('RVC') && (
              <div>
                <label className="form-label">RVC Threshold (%)</label>
                <input className="form-input" type="number" min={0} max={100} value={form.rvcThreshold}
                  onChange={e => setForm((f: any) => ({ ...f, rvcThreshold: e.target.value }))} />
              </div>
            )}
            {form.originCriteria.includes('CTC') && (
              <div>
                <label className="form-label">CTC Level</label>
                <select className="form-input" value={form.ctcLevel} onChange={e => setForm((f: any) => ({ ...f, ctcLevel: e.target.value }))}>
                  {CTC_LEVELS.map(l => <option key={l} value={l}>{l} — Change in {l === 'CC' ? 'Chapter' : l === 'CH' ? 'Heading' : 'Subheading'}</option>)}
                </select>
              </div>
            )}
            <div>
              <label className="form-label">PSR Rule Text</label>
              <input className="form-input" value={form.psrRule} onChange={e => setForm((f: any) => ({ ...f, psrRule: e.target.value }))} placeholder="e.g. CC or RVC 40%" />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label className="form-label">Effective From *</label>
                <input className="form-input" type="date" value={form.effectiveFrom?.slice(0,10)} onChange={e => setForm((f: any) => ({ ...f, effectiveFrom: e.target.value }))} />
              </div>
              <div>
                <label className="form-label">Effective To (leave blank = open-ended)</label>
                <input className="form-input" type="date" value={form.effectiveTo?.slice(0,10)} onChange={e => setForm((f: any) => ({ ...f, effectiveTo: e.target.value }))} />
              </div>
            </div>
            <div>
              <label className="form-label">Source Document</label>
              <input className="form-input" value={form.sourceDocument} onChange={e => setForm((f: any) => ({ ...f, sourceDocument: e.target.value }))} placeholder="ATIGA Annex 3" />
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
