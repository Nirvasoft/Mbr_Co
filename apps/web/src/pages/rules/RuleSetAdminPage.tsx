import React, { useEffect, useState } from 'react';
import { rulesApi, RuleSet, RuleSetType, RuleStatus } from '../../api/rules.api';

const TYPE_COLOR: Record<string, string> = {
  ORIGIN_VALIDATION: '#4f72fa', RVC_CALCULATION: '#f97316',
  AUTO_APPROVAL:     '#22c55e', FEE_CALCULATION: '#a855f7', ROUTING: '#06b6d4',
};
const STATUS_COLOR: Record<string, string> = { DRAFT: '#94a3b8', ACTIVE: '#22c55e', DEPRECATED: '#ef4444' };

function Badge({ label, color }: { label: string; color: string }) {
  return (
    <span style={{ background: `${color}18`, color, border: `1px solid ${color}30`,
      padding: '2px 9px', borderRadius: 12, fontSize: '0.72rem', fontWeight: 700 }}>
      {label}
    </span>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}
      onClick={onClose}>
      <div style={{ background: 'var(--clr-surface)', borderRadius: 14, padding: '1.75rem', width: '100%', maxWidth: 680, maxHeight: '92vh', overflowY: 'auto' }}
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

const EMPTY_FORM = () => ({ code: '', name: '', description: '', type: 'ORIGIN_VALIDATION' as RuleSetType, rules: [] as any[] });

export default function RuleSetAdminPage() {
  const [ruleSets, setRuleSets] = useState<RuleSet[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState('');
  const [filter,   setFilter]   = useState({ type: '', status: '' });
  const [modal,    setModal]    = useState<'create' | 'detail' | null>(null);
  const [selected, setSelected] = useState<RuleSet | null>(null);
  const [form,     setForm]     = useState<any>(EMPTY_FORM());
  const [saving,   setSaving]   = useState(false);
  const [formErr,  setFormErr]  = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await rulesApi.listRuleSets({ type: filter.type || undefined, status: filter.status || undefined });
      setRuleSets(res.data.data);
    } catch { setError('Failed to load rule sets'); }
    finally   { setLoading(false); }
  };
  useEffect(() => { load(); }, [filter.type, filter.status]);

  async function openDetail(rs: RuleSet) {
    try {
      const res = await rulesApi.getRuleSetById(rs.id);
      setSelected(res.data.data);
      setModal('detail');
    } catch { alert('Failed to load rule set details'); }
  }

  async function handleCreate() {
    if (!form.code || !form.name) { setFormErr('Code and name are required'); return; }
    setSaving(true); setFormErr('');
    try {
      await rulesApi.createRuleSet({ ...form });
      setModal(null); load();
    } catch (err: any) { setFormErr(err.response?.data?.message ?? 'Create failed'); }
    finally { setSaving(false); }
  }

  async function handlePublish(rs: RuleSet) {
    if (!window.confirm(`Publish "${rs.name}"? This will deprecate the previous active version.`)) return;
    try { await rulesApi.publishRuleSet(rs.id); load(); }
    catch (err: any) { alert(err.response?.data?.message ?? 'Publish failed'); }
  }

  async function handleDeprecate(rs: RuleSet) {
    if (!window.confirm(`Deprecate "${rs.name}"?`)) return;
    try { await rulesApi.deprecateRuleSet(rs.id); load(); }
    catch (err: any) { alert(err.response?.data?.message ?? 'Deprecate failed'); }
  }

  const TYPES: RuleSetType[] = ['ORIGIN_VALIDATION', 'RVC_CALCULATION', 'AUTO_APPROVAL', 'FEE_CALCULATION', 'ROUTING'];
  const STATUSES: RuleStatus[] = ['DRAFT', 'ACTIVE', 'DEPRECATED'];

  return (
    <div className="page-container" style={{ maxWidth: 1100 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.75rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ margin: '0 0 0.35rem', fontSize: '1.6rem', fontWeight: 900 }}>⚙️ Rule Sets</h1>
          <p style={{ margin: 0, color: 'var(--clr-text-3)', fontSize: '0.9rem' }}>Manage versioned business rule sets for origin validation, auto-approval, fee calculation, and routing</p>
        </div>
        <button className="btn btn-primary" onClick={() => { setForm(EMPTY_FORM()); setModal('create'); setFormErr(''); }}
          style={{ height: 42, paddingInline: '1.25rem', fontWeight: 700 }}>
          + New Rule Set
        </button>
      </div>

      {/* Filters */}
      <div className="card" style={{ padding: '0.875rem 1.25rem', marginBottom: '1.25rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div>
          <label className="form-label">Type</label>
          <select className="form-input" value={filter.type} onChange={e => setFilter(f => ({ ...f, type: e.target.value }))}>
            <option value="">All types</option>
            {TYPES.map(t => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
          </select>
        </div>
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
          {[1,2,3].map(i => <div key={i} className="card" style={{ height: 76, background: 'var(--clr-surface-2)', animation: 'pulse 1.5s infinite' }} />)}
        </div>
      ) : ruleSets.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--clr-text-3)' }}>
          <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>⚙️</div>
          <div style={{ fontWeight: 600 }}>No rule sets found</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
          <div style={{ fontSize: '0.8125rem', color: 'var(--clr-text-3)', marginBottom: '0.25rem' }}>{ruleSets.length} rule set{ruleSets.length !== 1 ? 's' : ''}</div>
          {ruleSets.map(rs => (
            <div key={rs.id} className="card" style={{ padding: '1rem 1.25rem', display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', borderLeft: `3px solid ${STATUS_COLOR[rs.status] ?? '#6b7280'}` }}>
              <div style={{ flex: 1, minWidth: 180 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', flexWrap: 'wrap', marginBottom: '0.3rem' }}>
                  <span style={{ fontWeight: 800, fontSize: '0.9375rem', color: 'var(--clr-text)' }}>{rs.name}</span>
                  <span style={{ fontFamily: 'monospace', fontSize: '0.75rem', color: 'var(--clr-text-3)' }}>{rs.code} v{rs.version}</span>
                </div>
                {rs.description && <div style={{ fontSize: '0.8rem', color: 'var(--clr-text-3)' }}>{rs.description}</div>}
                <div style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)', marginTop: '0.25rem' }}>
                  {rs._count?.ruleEntries ?? 0} entries · Updated {new Date(rs.updatedAt).toLocaleDateString()}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <Badge label={rs.type.replace(/_/g, ' ')} color={TYPE_COLOR[rs.type] ?? '#6b7280'} />
                <Badge label={rs.status} color={STATUS_COLOR[rs.status] ?? '#6b7280'} />
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button onClick={() => openDetail(rs)} className="btn btn-ghost" style={{ fontSize: '0.8rem', padding: '0.3rem 0.75rem' }}>View</button>
                {rs.status === 'DRAFT' && (
                  <button onClick={() => handlePublish(rs)} className="btn btn-ghost" style={{ fontSize: '0.8rem', padding: '0.3rem 0.75rem', color: '#22c55e' }}>Publish</button>
                )}
                {rs.status === 'ACTIVE' && (
                  <button onClick={() => handleDeprecate(rs)} className="btn btn-ghost" style={{ fontSize: '0.8rem', padding: '0.3rem 0.75rem', color: '#ef4444' }}>Deprecate</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Modal */}
      {modal === 'create' && (
        <Modal title="New Rule Set" onClose={() => setModal(null)}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label className="form-label">Code * (unique identifier)</label>
                <input className="form-input" value={form.code} onChange={e => setForm((f: any) => ({ ...f, code: e.target.value }))} placeholder="AUTO_APPROVE_BASIC" />
              </div>
              <div>
                <label className="form-label">Type *</label>
                <select className="form-input" value={form.type} onChange={e => setForm((f: any) => ({ ...f, type: e.target.value }))}>
                  {TYPES.map(t => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="form-label">Name *</label>
              <input className="form-input" value={form.name} onChange={e => setForm((f: any) => ({ ...f, name: e.target.value }))} placeholder="Auto-Approval for basic goods" />
            </div>
            <div>
              <label className="form-label">Description</label>
              <input className="form-input" value={form.description} onChange={e => setForm((f: any) => ({ ...f, description: e.target.value }))} />
            </div>
            <div style={{ background: 'var(--clr-surface-2)', borderRadius: 8, padding: '0.875rem', fontSize: '0.8125rem', color: 'var(--clr-text-3)' }}>
              💡 Rule entries can be added after creation by editing the rule set. The rule set will start in <strong>DRAFT</strong> status and must be published to take effect.
            </div>
            {formErr && <div className="alert alert-error">{formErr}</div>}
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
              <button className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
              <button className="btn btn-primary" onClick={handleCreate} disabled={saving}>{saving ? 'Creating…' : 'Create Rule Set'}</button>
            </div>
          </div>
        </Modal>
      )}

      {/* Detail/View Modal */}
      {modal === 'detail' && selected && (
        <Modal title={selected.name} onClose={() => { setModal(null); setSelected(null); }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Badge label={selected.type.replace(/_/g, ' ')} color={TYPE_COLOR[selected.type] ?? '#6b7280'} />
              <Badge label={selected.status} color={STATUS_COLOR[selected.status] ?? '#6b7280'} />
              <span style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)', alignSelf: 'center' }}>v{selected.version} · {selected.code}</span>
            </div>
            {selected.description && <div style={{ fontSize: '0.875rem', color: 'var(--clr-text-3)' }}>{selected.description}</div>}
            {selected.publishedAt && (
              <div style={{ fontSize: '0.8rem', color: 'var(--clr-text-3)' }}>Published: {new Date(selected.publishedAt).toLocaleString()}</div>
            )}

            {/* Rule entries */}
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.8125rem', color: 'var(--clr-text-3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.625rem' }}>
                Rule Entries ({selected.ruleEntries?.length ?? 0})
              </div>
              {(selected.ruleEntries ?? []).length === 0 ? (
                <div style={{ fontSize: '0.875rem', color: 'var(--clr-text-3)', padding: '0.75rem', background: 'var(--clr-surface-2)', borderRadius: 8 }}>
                  No entries — add rules via the API or create a new version with entries.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {(selected.ruleEntries ?? []).map(entry => (
                    <div key={entry.id} style={{ background: 'var(--clr-surface-2)', borderRadius: 8, padding: '0.875rem', opacity: entry.isActive ? 1 : 0.5 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                        <span style={{ fontWeight: 700, fontSize: '0.875rem' }}>#{entry.priority} {entry.name}</span>
                        {!entry.isActive && <Badge label="Inactive" color="#6b7280" />}
                      </div>
                      {entry.description && <div style={{ fontSize: '0.78rem', color: 'var(--clr-text-3)', marginBottom: '0.5rem' }}>{entry.description}</div>}
                      <div style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)' }}>
                        <strong>Conditions:</strong>
                        <pre style={{ margin: '0.35rem 0', fontFamily: 'monospace', fontSize: '0.72rem', background: 'rgba(0,0,0,0.15)', padding: '0.4rem 0.6rem', borderRadius: 4, overflowX: 'auto' }}>
                          {JSON.stringify(entry.conditions, null, 2)}
                        </pre>
                        <strong>Actions:</strong>
                        <pre style={{ margin: '0.35rem 0', fontFamily: 'monospace', fontSize: '0.72rem', background: 'rgba(0,0,0,0.15)', padding: '0.4rem 0.6rem', borderRadius: 4, overflowX: 'auto' }}>
                          {JSON.stringify(entry.actions, null, 2)}
                        </pre>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
              {selected.status === 'DRAFT' && (
                <button className="btn btn-primary" style={{ background: '#22c55e' }}
                  onClick={() => { handlePublish(selected); setModal(null); }}>
                  ✓ Publish
                </button>
              )}
              <button className="btn btn-ghost" onClick={() => { setModal(null); setSelected(null); }}>Close</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
