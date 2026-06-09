import React, { useEffect, useState, useCallback } from 'react';
import { workflowDefinitionApi } from '../../api/workflow.api';

// ─────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────

const STEP_TYPES = [
  'START', 'END', 'REVIEW', 'APPROVAL', 'REJECTION',
  'REWORK', 'SYSTEM_TASK', 'NOTIFICATION', 'TIMER',
  'PARALLEL_GATEWAY', 'EXCLUSIVE_GATEWAY',
] as const;

const COO_TYPES = [
  'FORM_D', 'FORM_E', 'FORM_AK', 'RCEP_COO',
  'NON_PREFERENTIAL', 'CHAMBER_CERT', 'BACK_TO_BACK', 'MOVEMENT_CERT',
] as const;

const STEP_TYPE_COLORS: Record<string, string> = {
  START: '#10d9a0', END: '#64748b', REVIEW: '#3b82f6',
  APPROVAL: '#8b5cf6', REJECTION: '#ef4444', REWORK: '#f97316',
  ISSUANCE: '#4f72fa', SYSTEM_TASK: '#06b6d4',
  NOTIFICATION: '#ec4899', TIMER: '#f59e0b',
  PARALLEL_GATEWAY: '#14b8a6', EXCLUSIVE_GATEWAY: '#a855f7',
};

const STATUS_BADGE: Record<string, { color: string; bg: string }> = {
  PUBLISHED:  { color: '#10d9a0', bg: 'rgba(16,217,160,0.12)' },
  DRAFT:      { color: '#f59e0b', bg: 'rgba(245,158,11,0.12)' },
  DEPRECATED: { color: '#94a3b8', bg: 'rgba(148,163,184,0.1)' },
};

const COMMON_ROLES = ['DOCUMENT_OFFICER', 'CCB_OFFICER', 'ADMIN', 'SUPER_ADMIN', 'COMPLIANCE_OFFICER', 'SENIOR_OFFICER'];

// ─────────────────────────────────────────────────────────────
// Empty Step factory
// ─────────────────────────────────────────────────────────────
function emptyStep(sortOrder: number): any {
  return {
    _id: Math.random().toString(36).slice(2),
    stepKey:         '',
    stepType:        'REVIEW',
    name:            '',
    description:     '',
    roleIds:         [],
    slaHours:        undefined,
    escalationHours: undefined,
    escalateToRoles: [],
    allowDelegation: true,
    isParallel:      false,
    isOptional:      false,
    sortOrder,
    nextStepKey:     '',
    conditionalNext: [],
  };
}

// ─────────────────────────────────────────────────────────────
// Step Editor Component
// ─────────────────────────────────────────────────────────────
function StepEditor({ step, allStepKeys, onChange, onDelete, canDelete }: {
  step: any;
  allStepKeys: string[];
  onChange: (s: any) => void;
  onDelete: () => void;
  canDelete: boolean;
}) {
  const stepColor = STEP_TYPE_COLORS[step.stepType] ?? '#94a3b8';
  const [roleInput, setRoleInput] = useState('');

  const addRole = (role: string) => {
    if (role && !step.roleIds.includes(role)) {
      onChange({ ...step, roleIds: [...step.roleIds, role] });
    }
    setRoleInput('');
  };

  return (
    <div style={{
      border: `1px solid ${stepColor}30`,
      borderLeft: `3px solid ${stepColor}`,
      borderRadius: 10,
      padding: '1.25rem',
      background: `${stepColor}06`,
      position: 'relative',
    }}>
      {/* Step type badge + delete */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
        <select
          value={step.stepType}
          onChange={e => onChange({ ...step, stepType: e.target.value })}
          style={{ padding: '0.3rem 0.6rem', borderRadius: 6, border: `1px solid ${stepColor}50`,
            background: `${stepColor}15`, color: stepColor, fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}>
          {STEP_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <span style={{ fontSize: '0.7rem', color: 'var(--clr-text-3)', fontFamily: 'monospace' }}>#{step.sortOrder + 1}</span>
          {canDelete && (
            <button onClick={onDelete} title="Remove step"
              style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 6,
                color: '#ef4444', cursor: 'pointer', padding: '0.2rem 0.5rem', fontSize: '0.8rem' }}>✕</button>
          )}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
        {/* Step Key */}
        <div>
          <label style={labelStyle}>Step Key *</label>
          <input value={step.stepKey} onChange={e => onChange({ ...step, stepKey: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g,'') })}
            placeholder="e.g. DOC_REVIEW" style={inputStyle} />
          <span style={{ fontSize: '0.65rem', color: 'var(--clr-text-3)' }}>Uppercase, underscores only</span>
        </div>
        {/* Name */}
        <div>
          <label style={labelStyle}>Display Name *</label>
          <input value={step.name} onChange={e => onChange({ ...step, name: e.target.value })}
            placeholder="e.g. Document Review" style={inputStyle} />
        </div>
        {/* Next Step */}
        <div>
          <label style={labelStyle}>Next Step Key</label>
          <select value={step.nextStepKey ?? ''} onChange={e => onChange({ ...step, nextStepKey: e.target.value || undefined })}
            style={inputStyle}>
            <option value="">— none (terminal) —</option>
            {allStepKeys.filter(k => k && k !== step.stepKey).map(k => <option key={k} value={k}>{k}</option>)}
          </select>
        </div>
        {/* SLA */}
        <div>
          <label style={labelStyle}>SLA Hours</label>
          <input type="number" value={step.slaHours ?? ''} onChange={e => onChange({ ...step, slaHours: e.target.value ? Number(e.target.value) : undefined })}
            placeholder="e.g. 24" min={1} style={inputStyle} />
        </div>
      </div>

      {/* Roles */}
      <div style={{ marginTop: '0.75rem' }}>
        <label style={labelStyle}>Assigned Roles</label>
        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.4rem' }}>
          {step.roleIds.map((r: string) => (
            <span key={r} style={{ padding: '0.15rem 0.6rem', borderRadius: 20, background: 'rgba(79,114,250,0.12)', color: '#4f72fa', fontSize: '0.72rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}>
              {r}
              <button onClick={() => onChange({ ...step, roleIds: step.roleIds.filter((x: string) => x !== r) })}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#4f72fa', padding: 0, lineHeight: 1, fontSize: '0.8rem' }}>✕</button>
            </span>
          ))}
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <input value={roleInput} onChange={e => setRoleInput(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g,''))}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addRole(roleInput); }}}
            placeholder="Type role or pick below…" style={{ ...inputStyle, flex: 1 }} />
          <button onClick={() => addRole(roleInput)} style={secondaryBtnStyle}>Add</button>
        </div>
        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.4rem' }}>
          {COMMON_ROLES.filter(r => !step.roleIds.includes(r)).map(r => (
            <button key={r} onClick={() => addRole(r)}
              style={{ padding: '0.15rem 0.5rem', borderRadius: 20, background: 'rgba(255,255,255,0.05)', border: '1px solid var(--clr-border)', color: 'var(--clr-text-3)', fontSize: '0.68rem', cursor: 'pointer' }}>
              + {r}
            </button>
          ))}
        </div>
      </div>

      {/* Flags */}
      <div style={{ display: 'flex', gap: '1rem', marginTop: '0.75rem', flexWrap: 'wrap' }}>
        {[['allowDelegation','Allow Delegation'], ['isParallel','Parallel'], ['isOptional','Optional']].map(([k, lbl]) => (
          <label key={k} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', fontSize: '0.8rem', color: 'var(--clr-text-2)' }}>
            <input type="checkbox" checked={!!(step as any)[k]} onChange={e => onChange({ ...step, [k]: e.target.checked })} />
            {lbl}
          </label>
        ))}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Shared styles
// ─────────────────────────────────────────────────────────────
const labelStyle: React.CSSProperties = {
  display: 'block', fontSize: '0.72rem', fontWeight: 700,
  color: 'var(--clr-text-3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.3rem',
};
const inputStyle: React.CSSProperties = {
  width: '100%', padding: '0.45rem 0.75rem', borderRadius: 8,
  border: '1px solid var(--clr-border)', background: 'rgba(255,255,255,0.04)',
  color: 'var(--clr-text)', fontSize: '0.85rem', fontFamily: 'inherit', boxSizing: 'border-box',
};
const primaryBtnStyle: React.CSSProperties = {
  padding: '0.55rem 1.25rem', borderRadius: 9, background: 'var(--clr-primary)',
  color: '#fff', border: 'none', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer',
  fontFamily: 'inherit',
};
const secondaryBtnStyle: React.CSSProperties = {
  padding: '0.45rem 0.9rem', borderRadius: 8, background: 'rgba(255,255,255,0.06)',
  color: 'var(--clr-text-2)', border: '1px solid var(--clr-border)', fontWeight: 600, fontSize: '0.8rem',
  cursor: 'pointer', fontFamily: 'inherit',
};
const dangerBtnStyle: React.CSSProperties = {
  padding: '0.45rem 0.9rem', borderRadius: 8, background: 'rgba(239,68,68,0.08)',
  color: '#ef4444', border: '1px solid rgba(239,68,68,0.25)', fontWeight: 600, fontSize: '0.8rem',
  cursor: 'pointer', fontFamily: 'inherit',
};

// ─────────────────────────────────────────────────────────────
// Workflow Form (create/edit)
// ─────────────────────────────────────────────────────────────
function WorkflowForm({ initial, onSave, onCancel }: {
  initial?: any;
  onSave: (saved: any) => void;
  onCancel: () => void;
}) {
  const isEdit = !!initial?.id;

  const [form, setForm] = useState({
    code:        initial?.code        ?? '',
    name:        initial?.name        ?? '',
    description: initial?.description ?? '',
    cooType:     initial?.cooType     ?? '',
    isDefault:   initial?.isDefault   ?? false,
  });

  const [steps, setSteps] = useState<any[]>(
    initial?.steps?.length
      ? initial.steps.map((s: any, i: number) => ({ ...s, _id: s.id ?? `step-${i}`, sortOrder: i }))
      : [emptyStep(0)]
  );

  const [saving, setSaving]   = useState(false);
  const [error, setError]     = useState('');
  const [success, setSuccess] = useState('');

  const allStepKeys = steps.map(s => s.stepKey).filter(Boolean);

  const updateStep = useCallback((idx: number, updated: any) => {
    setSteps(prev => { const arr = [...prev]; arr[idx] = updated; return arr; });
  }, []);

  const addStep = () => setSteps(prev => [...prev, emptyStep(prev.length)]);

  const deleteStep = (idx: number) =>
    setSteps(prev => prev.filter((_, i) => i !== idx).map((s, i) => ({ ...s, sortOrder: i })));

  const moveStep = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= steps.length) return;
    setSteps(prev => {
      const arr = [...prev];
      [arr[idx], arr[target]] = [arr[target], arr[idx]];
      return arr.map((s, i) => ({ ...s, sortOrder: i }));
    });
  };

  const validate = () => {
    if (!form.code.trim())  return 'Workflow Code is required';
    if (!form.name.trim())  return 'Workflow Name is required';
    if (steps.length === 0) return 'At least one step is required';
    for (const s of steps) {
      if (!s.stepKey) return `Step "${s.name || s._id}" needs a Step Key`;
      if (!s.name)    return `Step "${s.stepKey}" needs a Display Name`;
    }
    const keys = steps.map(s => s.stepKey);
    if (new Set(keys).size !== keys.length) return 'Duplicate Step Keys found';
    return null;
  };

  const handleSave = async () => {
    const err = validate();
    if (err) { setError(err); return; }
    setSaving(true); setError(''); setSuccess('');
    try {
      const payload = {
        ...form,
        cooType: form.cooType || undefined,
        steps: steps.map((s, i) => ({
          stepKey:          s.stepKey,
          stepType:         s.stepType,
          name:             s.name,
          description:      s.description || undefined,
          roleIds:          s.roleIds ?? [],
          slaHours:         s.slaHours   || undefined,
          escalationHours:  s.escalationHours || undefined,
          escalateToRoles:  s.escalateToRoles ?? [],
          allowDelegation:  s.allowDelegation ?? true,
          isParallel:       s.isParallel ?? false,
          isOptional:       s.isOptional ?? false,
          sortOrder:        i,
          nextStepKey:      s.nextStepKey || undefined,
          conditionalNext:  s.conditionalNext ?? [],
        })),
      };

      let saved: any;
      if (isEdit) {
        const r: any = await workflowDefinitionApi.update(initial.id, payload);
        saved = r.data?.data;
        setSuccess('Workflow updated! (still in DRAFT — publish when ready)');
      } else {
        const r: any = await workflowDefinitionApi.create(payload);
        saved = r.data?.data;
        setSuccess('Workflow created! (still in DRAFT — publish when ready)');
      }
      setTimeout(() => onSave(saved), 1200);
    } catch (e: any) {
      setError(e?.response?.data?.message ?? e?.message ?? 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <div>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: '0 0 0.25rem' }}>
            {isEdit ? `Edit: ${initial.name}` : 'New Workflow Definition'}
          </h2>
          <p style={{ color: 'var(--clr-text-3)', margin: 0, fontSize: '0.8rem' }}>
            {isEdit ? 'Editing a PUBLISHED workflow creates a new DRAFT. Publish to activate.' : 'Define the step-by-step approval pipeline for COO applications.'}
          </p>
        </div>
        <button onClick={onCancel} style={{ ...secondaryBtnStyle }}>← Back</button>
      </div>

      {error && (
        <div style={{ padding: '0.75rem 1rem', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 8, color: '#ef4444', marginBottom: '1rem', fontSize: '0.85rem' }}>
          ⚠️ {error}
        </div>
      )}
      {success && (
        <div style={{ padding: '0.75rem 1rem', background: 'rgba(16,217,160,0.08)', border: '1px solid rgba(16,217,160,0.25)', borderRadius: 8, color: '#10d9a0', marginBottom: '1rem', fontSize: '0.85rem' }}>
          ✅ {success}
        </div>
      )}

      {/* Basic Info */}
      <div className="card" style={{ padding: '1.5rem', marginBottom: '1.25rem' }}>
        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--clr-text-3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '1rem' }}>
          Basic Information
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div>
            <label style={labelStyle}>Workflow Code *</label>
            <input value={form.code} onChange={e => setForm(f => ({ ...f, code: e.target.value.toUpperCase().replace(/[^A-Z0-9-_]/g,'') }))}
              placeholder="e.g. STD-COO-APPROVAL" style={inputStyle} disabled={isEdit} />
            {isEdit && <span style={{ fontSize: '0.65rem', color: 'var(--clr-text-3)' }}>Code cannot be changed after creation</span>}
          </div>
          <div>
            <label style={labelStyle}>Display Name *</label>
            <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              placeholder="e.g. Standard COO Approval Workflow" style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>COO Type (blank = applies to all)</label>
            <select value={form.cooType} onChange={e => setForm(f => ({ ...f, cooType: e.target.value }))} style={inputStyle}>
              <option value="">— All COO Types —</option>
              {COO_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label style={{ ...labelStyle, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <input type="checkbox" checked={form.isDefault} onChange={e => setForm(f => ({ ...f, isDefault: e.target.checked }))} />
              Set as Default Workflow
            </label>
            <p style={{ fontSize: '0.72rem', color: 'var(--clr-text-3)', margin: '0.25rem 0 0' }}>
              The default workflow auto-starts when an application is submitted.
            </p>
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={labelStyle}>Description</label>
            <textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
              placeholder="Describe the purpose and use case of this workflow…"
              rows={2} style={{ ...inputStyle, resize: 'vertical' }} />
          </div>
        </div>
      </div>

      {/* Steps */}
      <div className="card" style={{ padding: '1.5rem', marginBottom: '1.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--clr-text-3)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            Approval Steps ({steps.length})
          </div>
          <button onClick={addStep} style={primaryBtnStyle}>+ Add Step</button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {steps.map((step, idx) => (
            <div key={step._id} style={{ position: 'relative' }}>
              {/* Move up/down buttons */}
              <div style={{ display: 'flex', gap: '0.25rem', marginBottom: '0.35rem' }}>
                <button onClick={() => moveStep(idx, -1)} disabled={idx === 0}
                  style={{ ...secondaryBtnStyle, padding: '0.2rem 0.55rem', opacity: idx === 0 ? 0.3 : 1 }}>↑</button>
                <button onClick={() => moveStep(idx, 1)} disabled={idx === steps.length - 1}
                  style={{ ...secondaryBtnStyle, padding: '0.2rem 0.55rem', opacity: idx === steps.length - 1 ? 0.3 : 1 }}>↓</button>
                <span style={{ fontSize: '0.72rem', color: 'var(--clr-text-3)', alignSelf: 'center', marginLeft: '0.25rem' }}>
                  Step {idx + 1} of {steps.length}
                </span>
              </div>
              <StepEditor
                step={step}
                allStepKeys={allStepKeys}
                onChange={updated => updateStep(idx, updated)}
                onDelete={() => deleteStep(idx)}
                canDelete={steps.length > 1}
              />
            </div>
          ))}
        </div>

        {/* Step chain preview */}
        {steps.length > 1 && (
          <div style={{ marginTop: '1.25rem', padding: '0.875rem 1rem', background: 'rgba(79,114,250,0.05)', borderRadius: 8, border: '1px solid rgba(79,114,250,0.12)' }}>
            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--clr-text-3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.5rem' }}>Flow Preview</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
              {steps.map((s, i) => (
                <React.Fragment key={s._id}>
                  <span style={{ padding: '0.2rem 0.6rem', borderRadius: 6, background: `${STEP_TYPE_COLORS[s.stepType] ?? '#94a3b8'}20`,
                    color: STEP_TYPE_COLORS[s.stepType] ?? '#94a3b8', fontSize: '0.72rem', fontWeight: 700 }}>
                    {s.name || s.stepKey || '?'}
                  </span>
                  {i < steps.length - 1 && <span style={{ color: 'var(--clr-text-3)', fontSize: '0.8rem' }}>→</span>}
                </React.Fragment>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Save buttons */}
      <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
        <button onClick={onCancel} style={secondaryBtnStyle}>Cancel</button>
        <button onClick={handleSave} disabled={saving} style={{ ...primaryBtnStyle, opacity: saving ? 0.7 : 1 }}>
          {saving ? 'Saving…' : (isEdit ? 'Save Changes' : 'Create Workflow')}
        </button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Main Page
// ─────────────────────────────────────────────────────────────
type View = 'list' | 'create' | 'edit';

export default function WorkflowDefinitionsPage() {
  const [definitions, setDefinitions]   = useState<any[]>([]);
  const [loading, setLoading]           = useState(true);
  const [error, setError]               = useState('');
  const [view, setView]                 = useState<View>('list');
  const [editTarget, setEditTarget]     = useState<any>(null);
  const [actionMsg, setActionMsg]       = useState('');
  const [actionErr, setActionErr]       = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const r: any = await workflowDefinitionApi.list({ page: 1, limit: 50 });
      const data = r.data?.data;
      setDefinitions(Array.isArray(data) ? data : data?.items ?? []);
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Failed to load');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const openEdit = async (wf: any) => {
    try {
      const r: any = await workflowDefinitionApi.getById(wf.id);
      setEditTarget(r.data?.data ?? wf);
      setView('edit');
    } catch { setEditTarget(wf); setView('edit'); }
  };

  const handleSaved = (saved: any) => {
    setView('list');
    setEditTarget(null);
    load();
  };

  const handlePublish = async (wf: any) => {
    setActionMsg(''); setActionErr('');
    try {
      await workflowDefinitionApi.publish(wf.id, { changeNote: '' });
      setActionMsg(`"${wf.name}" published successfully.`);
      load();
    } catch (e: any) {
      setActionErr(e?.response?.data?.message ?? 'Publish failed');
    }
  };

  const handleNewVersion = async (wf: any) => {
    setActionMsg(''); setActionErr('');
    try {
      const r: any = await workflowDefinitionApi.newVersion(wf.id);
      const draft = r.data?.data;
      setActionMsg(`New draft v${draft?.version ?? '?'} created from "${wf.name}".`);
      load();
    } catch (e: any) {
      setActionErr(e?.response?.data?.message ?? 'New version failed');
    }
  };

  const handleDeprecate = async (wf: any) => {
    if (!window.confirm(`Deprecate "${wf.name}"? It will no longer be available for new applications.`)) return;
    setActionMsg(''); setActionErr('');
    try {
      await workflowDefinitionApi.deprecate(wf.id);
      setActionMsg(`"${wf.name}" deprecated.`);
      load();
    } catch (e: any) {
      setActionErr(e?.response?.data?.message ?? 'Deprecate failed');
    }
  };

  // ── Render: create/edit form ──
  if (view === 'create' || view === 'edit') {
    return (
      <div className="page-container">
        <WorkflowForm
          initial={view === 'edit' ? editTarget : undefined}
          onSave={handleSaved}
          onCancel={() => { setView('list'); setEditTarget(null); }}
        />
      </div>
    );
  }

  // ── Render: list ──
  return (
    <div className="page-container">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: '0 0 0.25rem' }}>Workflow Definitions</h1>
          <p style={{ color: 'var(--clr-text-3)', margin: 0, fontSize: '0.875rem' }}>
            Approval pipelines that auto-start when COO applications are submitted
          </p>
        </div>
        <button onClick={() => setView('create')} style={primaryBtnStyle}>+ New Workflow</button>
      </div>

      {/* Info box */}
      <div style={{ padding: '0.875rem 1.25rem', background: 'rgba(79,114,250,0.06)', border: '1px solid rgba(79,114,250,0.15)', borderRadius: 10, marginBottom: '1.5rem', fontSize: '0.82rem', color: 'var(--clr-text-2)' }}>
        <strong style={{ color: '#4f72fa' }}>How workflows work: </strong>
        Create a DRAFT → add steps with roles and SLA hours → Publish to activate.
        Only <strong>PUBLISHED</strong> workflows are used when applications are submitted.
        To edit a published workflow, create a <strong>New Version</strong> (safe copy) and publish it.
      </div>

      {actionMsg && <div style={{ padding: '0.75rem 1rem', background: 'rgba(16,217,160,0.08)', border: '1px solid rgba(16,217,160,0.25)', borderRadius: 8, color: '#10d9a0', marginBottom: '1rem', fontSize: '0.85rem' }}>✅ {actionMsg}</div>}
      {actionErr && <div style={{ padding: '0.75rem 1rem', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 8, color: '#ef4444', marginBottom: '1rem', fontSize: '0.85rem' }}>⚠️ {actionErr}</div>}
      {error    && <div style={{ padding: '0.75rem 1rem', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 8, color: '#ef4444', marginBottom: '1rem', fontSize: '0.85rem' }}>{error}</div>}

      {/* Definitions list */}
      {loading ? (
        <div style={{ padding: '4rem', textAlign: 'center', color: 'var(--clr-text-3)' }}>
          <div style={{ width: 32, height: 32, border: '3px solid rgba(79,114,250,0.2)', borderTopColor: 'var(--clr-primary)', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 1rem' }} />
          Loading…
        </div>
      ) : definitions.length === 0 ? (
        <div className="card" style={{ padding: '4rem', textAlign: 'center' }}>
          <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>⚙️</div>
          <div style={{ fontWeight: 700, fontSize: '1.1rem', marginBottom: '0.5rem' }}>No workflow definitions yet</div>
          <p style={{ color: 'var(--clr-text-3)', fontSize: '0.875rem', marginBottom: '1.5rem' }}>
            Create your first workflow to enable COO application approval.
          </p>
          <button onClick={() => setView('create')} style={primaryBtnStyle}>Create First Workflow</button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {definitions.map((wf: any) => {
            const sc = STATUS_BADGE[wf.status] ?? STATUS_BADGE.DRAFT;
            const isDraft = wf.status === 'DRAFT';
            const isPublished = wf.status === 'PUBLISHED';
            return (
              <div key={wf.id} className="card" style={{ padding: '1.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem' }}>
                  {/* Left: info */}
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.35rem' }}>
                      <h3 style={{ fontSize: '1rem', fontWeight: 800, margin: 0 }}>{wf.name}</h3>
                      <span style={{ padding: '0.18rem 0.6rem', borderRadius: 20, fontSize: '0.68rem', fontWeight: 700, color: sc.color, background: sc.bg }}>{wf.status}</span>
                      {wf.isDefault && <span style={{ padding: '0.18rem 0.6rem', borderRadius: 20, fontSize: '0.68rem', fontWeight: 700, color: '#4f72fa', background: 'rgba(79,114,250,0.1)' }}>DEFAULT</span>}
                    </div>
                    <div style={{ fontFamily: 'monospace', fontSize: '0.75rem', color: 'var(--clr-primary)', marginBottom: '0.4rem' }}>
                      {wf.code} · v{wf.version}  {wf.cooType ? `· ${wf.cooType}` : '· All types'}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--clr-text-3)', marginBottom: '0.75rem' }}>{wf.description ?? 'No description'}</div>

                    {/* Steps preview */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', flexWrap: 'wrap' }}>
                      {(wf.steps ?? []).map((s: any, i: number) => (
                        <React.Fragment key={s.id ?? i}>
                          <span style={{ padding: '0.15rem 0.5rem', borderRadius: 5, fontSize: '0.68rem', fontWeight: 700,
                            color: STEP_TYPE_COLORS[s.stepType] ?? '#94a3b8', background: `${STEP_TYPE_COLORS[s.stepType] ?? '#94a3b8'}18` }}>
                            {s.name}
                          </span>
                          {i < (wf.steps?.length ?? 0) - 1 && <span style={{ color: 'var(--clr-text-3)', fontSize: '0.7rem' }}>→</span>}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>

                  {/* Right: actions */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', minWidth: 140 }}>
                    {(isDraft) && (
                      <>
                        <button onClick={() => openEdit(wf)} style={secondaryBtnStyle}>✏️ Edit</button>
                        <button onClick={() => handlePublish(wf)} style={{ ...primaryBtnStyle, fontSize: '0.8rem', padding: '0.5rem 1rem' }}>🚀 Publish</button>
                      </>
                    )}
                    {isPublished && (
                      <>
                        <button onClick={() => openEdit(wf)} style={secondaryBtnStyle}>✏️ Edit</button>
                        <button onClick={() => handleNewVersion(wf)} style={secondaryBtnStyle}>📋 New Version</button>
                        <button onClick={() => handleDeprecate(wf)} style={dangerBtnStyle}>🗑️ Deprecate</button>
                      </>
                    )}
                    {wf.status === 'DEPRECATED' && (
                      <span style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)', textAlign: 'right' }}>Deprecated</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
