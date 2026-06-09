import React, { useState, useRef, useCallback, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { formTemplateApi, FormTemplate, FormSection, FormTemplateField, FieldType, CooType } from '../../api/application.api';
import { FormRenderer } from '../../components/form-engine/FormRenderer';

// ============================================================
// Admin Form Builder — Drag-and-Drop Canvas
// ============================================================

// ── Field type library ─────────────────────────────────────
interface FieldDef { type: FieldType; label: string; icon: string; category: string }

const FIELD_LIBRARY: FieldDef[] = [
  { type: 'TEXT',           label: 'Text Input',      icon: '✏️', category: 'Basic' },
  { type: 'TEXTAREA',       label: 'Text Area',        icon: '📝', category: 'Basic' },
  { type: 'NUMBER',         label: 'Number',           icon: '#️⃣', category: 'Basic' },
  { type: 'EMAIL',          label: 'Email',            icon: '📧', category: 'Basic' },
  { type: 'PHONE',          label: 'Phone',            icon: '📞', category: 'Basic' },
  { type: 'DATE',           label: 'Date',             icon: '📅', category: 'Basic' },
  { type: 'DATETIME',       label: 'Date & Time',      icon: '🕐', category: 'Basic' },
  { type: 'DROPDOWN',       label: 'Dropdown',         icon: '▼', category: 'Selection' },
  { type: 'MULTI_SELECT',   label: 'Multi Select',     icon: '☑️', category: 'Selection' },
  { type: 'RADIO',          label: 'Radio Buttons',    icon: '🔘', category: 'Selection' },
  { type: 'CHECKBOX',       label: 'Checkbox',         icon: '✅', category: 'Selection' },
  { type: 'COUNTRY_SELECTOR', label: 'Country',       icon: '🌍', category: 'Special' },
  { type: 'CURRENCY',       label: 'Currency',         icon: '💱', category: 'Special' },
  { type: 'ADDRESS_BLOCK',  label: 'Address Block',    icon: '📍', category: 'Special' },
  { type: 'HS_CODE_SELECTOR', label: 'HS Code',       icon: '🔎', category: 'COO' },
  { type: 'TABLE_GRID',     label: 'Goods Table',      icon: '📊', category: 'COO' },
  { type: 'FILE_UPLOAD',    label: 'File Upload',      icon: '📎', category: 'COO' },
  { type: 'DECLARATION',    label: 'Declaration',      icon: '📜', category: 'COO' },
  { type: 'SIGNATURE',      label: 'Signature',        icon: '✍️', category: 'COO' },
  { type: 'STATIC_TEXT',    label: 'Static Text',      icon: 'ℹ️', category: 'Layout' },
  { type: 'DIVIDER',        label: 'Divider',          icon: '—', category: 'Layout' },
];

const CATEGORIES = ['Basic', 'Selection', 'Special', 'COO', 'Layout'];
const COO_TYPES: CooType[] = ['FORM_D', 'FORM_E', 'FORM_AK', 'RCEP_COO', 'NON_PREFERENTIAL', 'CHAMBER_CERT', 'BACK_TO_BACK', 'MOVEMENT_CERT'];

type BuilderSection = { id: string; title: Record<string, string>; order: number; fields: BuilderField[] };
type BuilderField   = FormTemplateField & { id: string };

function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2); }

function newField(type: FieldType): BuilderField {
  return { id: uid(), key: `field_${uid().slice(0,6)}`, type, label: { en: FIELD_LIBRARY.find(f => f.type === type)?.label ?? type }, required: false, isHidden: false, isReadOnly: false };
}

function newSection(order: number): BuilderSection {
  return { id: uid(), title: { en: `Section ${order}` }, order, fields: [] };
}

export default function FormBuilderPage() {
  const navigate  = useNavigate();
  const { id }    = useParams<{ id?: string }>();
  const [template, setTemplate] = useState<Partial<FormTemplate>>({
    code: '', cooType: 'NON_PREFERENTIAL', name: '', description: '',
    schema: { sections: [], conditionalLogic: [], validationRules: [] } as any,
    uiSchema: {}, validationRules: [],
  });
  const [sections, setSections]   = useState<BuilderSection[]>([newSection(1)]);
  const [selectedField, setSelected] = useState<{ sectionId: string; fieldId: string } | null>(null);
  const [catFilter, setCatFilter] = useState('Basic');
  const [showPreview, setPreview] = useState(false);   // P2-10: now a modal
  const [saving, setSaving]       = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError]         = useState('');
  const [success, setSuccess]     = useState('');
  // P2-5 + P2-6: top-level rules stored in schema
  const [condRules, setCondRules] = useState<any[]>([]);      // conditionalLogic
  const [valRules,  setValRules]  = useState<any[]>([]);       // validationRules

  // ── Load existing template ──────────────────────────────────
  useEffect(() => {
    if (!id) return;
    formTemplateApi.getById(id).then(r => {
      const t = r.data.data;
      setTemplate(t);
      const loadedSections: BuilderSection[] = (t.schema?.sections ?? []).map((sec: any) => ({
        ...sec,
        fields: (sec.fields ?? []).map((f: any) => ({ ...f, id: f.id ?? uid() })),
      }));
      setSections(loadedSections.length ? loadedSections : [newSection(1)]);
      setCondRules((t.schema as any)?.conditionalLogic ?? []);  // P2-5
      setValRules((t.schema as any)?.validationRules  ?? []);   // P2-6
    });
  }, [id]);

  // ── Drag state ─────────────────────────────────────────────
  const dragFieldType  = useRef<FieldType | null>(null);
  const dragFieldId    = useRef<string | null>(null);
  const dragSectionId  = useRef<string | null>(null);
  const dragOverTarget = useRef<{ sectionId: string; fieldIdx?: number } | null>(null);

  // ── Add section ─────────────────────────────────────────────
  const addSection = () => setSections(s => [...s, newSection(s.length + 1)]);

  const removeSection = (secId: string) => {
    setSections(s => s.filter(sec => sec.id !== secId));
    if (selectedField?.sectionId === secId) setSelected(null);
  };

  const updateSectionTitle = (secId: string, lang: string, val: string) => {
    setSections(s => s.map(sec => sec.id === secId ? { ...sec, title: { ...sec.title, [lang]: val } } : sec));
  };

  // ── Drop from library ───────────────────────────────────────
  const handleDropOnSection = (secId: string) => {
    if (!dragFieldType.current) return;
    const field = newField(dragFieldType.current);
    setSections(s => s.map(sec => sec.id === secId ? { ...sec, fields: [...sec.fields, field] } : sec));
    setSelected({ sectionId: secId, fieldId: field.id });
    dragFieldType.current = null;
  };

  const handleDropReorder = (secId: string, targetIdx: number) => {
    if (dragFieldId.current && dragSectionId.current) {
      // Move field within or across sections
      setSections(s => {
        let fieldToMove: BuilderField | null = null;
        const next = s.map(sec => {
          if (sec.id === dragSectionId.current) {
            const f = sec.fields.find(f => f.id === dragFieldId.current);
            if (f) fieldToMove = f;
            return { ...sec, fields: sec.fields.filter(f => f.id !== dragFieldId.current) };
          }
          return sec;
        });
        if (!fieldToMove) return s;
        return next.map(sec => {
          if (sec.id === secId) {
            const fields = [...sec.fields];
            fields.splice(targetIdx, 0, fieldToMove!);
            return { ...sec, fields };
          }
          return sec;
        });
      });
      dragFieldId.current = null;
      dragSectionId.current = null;
    } else if (dragFieldType.current) {
      const field = newField(dragFieldType.current);
      setSections(s => s.map(sec => {
        if (sec.id === secId) {
          const fields = [...sec.fields];
          fields.splice(targetIdx, 0, field);
          return { ...sec, fields };
        }
        return sec;
      }));
      setSelected({ sectionId: secId, fieldId: field.id });
      dragFieldType.current = null;
    }
  };

  // ── Delete field ────────────────────────────────────────────
  const deleteField = (secId: string, fieldId: string) => {
    setSections(s => s.map(sec => sec.id === secId ? { ...sec, fields: sec.fields.filter(f => f.id !== fieldId) } : sec));
    if (selectedField?.fieldId === fieldId) setSelected(null);
  };

  // ── Get/set selected field ──────────────────────────────────
  const getField = (): BuilderField | null => {
    if (!selectedField) return null;
    const sec = sections.find(s => s.id === selectedField.sectionId);
    return sec?.fields.find(f => f.id === selectedField.fieldId) ?? null;
  };

  const updateField = (patch: Partial<BuilderField>) => {
    if (!selectedField) return;
    setSections(s => s.map(sec => sec.id === selectedField.sectionId ? {
      ...sec,
      fields: sec.fields.map(f => f.id === selectedField.fieldId ? { ...f, ...patch } : f),
    } : sec));
  };

  // ── Build schema ────────────────────────────────────────────
  const buildSchema = () => ({
    sections: sections.sort((a, b) => a.order - b.order).map((sec, si) => ({
      id: sec.id, title: sec.title, order: si + 1,
      fields: sec.fields.map(f => {
        const { id: _id, ...rest } = f;
        return rest;
      }),
    })),
    conditionalLogic: condRules,   // P2-5: use state
    validationRules:  valRules,    // P2-6: use state
  });

  // ── Save ───────────────────────────────────────────────────
  const handleSave = async () => {
    setSaving(true); setError(''); setSuccess('');
    try {
      const payload = { ...template, schema: buildSchema(), uiSchema: template.uiSchema ?? {} };
      if (id) {
        await formTemplateApi.update(id, payload);
      } else {
        const r = await formTemplateApi.create(payload);
        navigate(`/admin/form-builder/${r.data.data.id}`, { replace: true });
      }
      setSuccess('Template saved!');
    } catch (e: any) {
      setError(e.response?.data?.message ?? 'Save failed');
    }
    setSaving(false);
  };

  // ── Publish ─────────────────────────────────────────────────
  const handlePublish = async () => {
    if (!id) { setError('Save first'); return; }
    if (!window.confirm('Publish this template? It will be available to applicants.')) return;
    setPublishing(true);
    try {
      await formTemplateApi.publish(id, {});
      setSuccess('Template published!');
      setTemplate(t => ({ ...t, status: 'PUBLISHED' }));
    } catch (e: any) {
      setError(e.response?.data?.message ?? 'Publish failed');
    }
    setPublishing(false);
  };

  const field = getField();
  const previewSchema = buildSchema();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden', background: 'var(--clr-bg)' }}>

      {/* ── Top Toolbar ─────────────────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.75rem 1.25rem',
        borderBottom: '1px solid var(--clr-border)', background: 'var(--clr-surface)', flexShrink: 0, gap: '1rem', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <button onClick={() => navigate('/admin/form-templates')} style={{ background: 'none', border: 'none', color: 'var(--clr-text-3)', cursor: 'pointer', fontSize: '0.875rem' }}>← Templates</button>
          <div>
            <input value={template.name ?? ''} onChange={e => setTemplate(t => ({ ...t, name: e.target.value }))}
              placeholder="Template name…"
              style={{ background: 'none', border: 'none', outline: 'none', fontSize: '1rem', fontWeight: 800, color: 'var(--clr-text)', width: 280 }} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ padding: '0.25rem 0.6rem', borderRadius: 6, fontSize: '0.72rem', fontWeight: 700,
              background: template.status === 'PUBLISHED' ? 'rgba(16,217,160,0.1)' : 'rgba(245,158,11,0.1)',
              color: template.status === 'PUBLISHED' ? '#10d9a0' : '#f59e0b' }}>
              {template.status === 'PUBLISHED' ? '✅ Published' : '📝 Draft'}
            </span>
            {template.version && <span style={{ fontSize: '0.72rem', color: 'var(--clr-text-3)' }}>v{template.version}</span>}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          {error   && <div style={{ fontSize: '0.78rem', color: '#ef4444' }}>{error}</div>}
          {success && <div style={{ fontSize: '0.78rem', color: '#10d9a0' }}>{success}</div>}
          {/* P2-10: Preview as modal button */}
          <button className="btn btn-ghost" onClick={() => setPreview(true)} style={{ fontSize: '0.82rem' }}>👁 Preview</button>
          <button className="btn btn-ghost" onClick={handleSave} disabled={saving} style={{ fontSize: '0.82rem' }}>
            {saving ? '…' : '💾 Save'}
          </button>
          <button className="btn btn-primary" onClick={handlePublish} disabled={publishing || template.status === 'PUBLISHED'} style={{ fontSize: '0.82rem' }}>
            {publishing ? '…' : '🚀 Publish'}
          </button>
        </div>
      </div>

      {/* ── Main 3-column layout ─────────────────────────────── */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>

        {/* ── LEFT: Field Library ────────────────────────────── */}
        <div style={{ width: 220, borderRight: '1px solid var(--clr-border)', display: 'flex', flexDirection: 'column', background: 'var(--clr-surface)', overflow: 'auto', flexShrink: 0 }}>
          <div style={{ padding: '0.75rem', borderBottom: '1px solid var(--clr-border)' }}>
            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--clr-text-3)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.5rem' }}>Field Library</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
              {CATEGORIES.map(cat => (
                <button key={cat} onClick={() => setCatFilter(cat)}
                  style={{ padding: '0.2rem 0.5rem', borderRadius: 4, fontSize: '0.68rem', fontWeight: 600, cursor: 'pointer', border: 'none',
                    background: catFilter === cat ? 'var(--clr-primary)' : 'rgba(255,255,255,0.05)',
                    color: catFilter === cat ? '#fff' : 'var(--clr-text-3)' }}>
                  {cat}
                </button>
              ))}
            </div>
          </div>
          <div style={{ padding: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            {FIELD_LIBRARY.filter(f => f.category === catFilter).map(f => (
              <div key={f.type}
                draggable
                onDragStart={() => { dragFieldType.current = f.type; dragFieldId.current = null; dragSectionId.current = null; }}
                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.55rem 0.6rem',
                  borderRadius: 8, cursor: 'grab', userSelect: 'none',
                  background: 'rgba(255,255,255,0.03)', border: '1px solid var(--clr-border)',
                  transition: 'all 0.15s', fontSize: '0.8rem', fontWeight: 600, color: 'var(--clr-text-2)' }}
                onMouseOver={e => (e.currentTarget.style.background = 'rgba(79,114,250,0.08)')}
                onMouseOut={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.03)')}>
                <span style={{ fontSize: '1rem' }}>{f.icon}</span> {f.label}
              </div>
            ))}
          </div>
        </div>

        {/* ── CENTER: Form Canvas ────────────────────────────── */}
        <div style={{ flex: 1, overflow: 'auto', padding: '1.25rem', background: 'var(--clr-bg)' }}>
          {/* Template meta bar */}
          <div className="card" style={{ padding: '0.75rem 1rem', marginBottom: '1rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <input value={template.code ?? ''} onChange={e => setTemplate(t => ({ ...t, code: e.target.value.toUpperCase() }))}
              placeholder="CODE (e.g. FORM_D)"
              style={{ padding: '0.4rem 0.6rem', background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 6, color: 'var(--clr-text)', fontSize: '0.8rem', fontFamily: 'monospace', width: 120 }} />
            <select value={template.cooType ?? 'NON_PREFERENTIAL'} onChange={e => setTemplate(t => ({ ...t, cooType: e.target.value as CooType }))}
              style={{ padding: '0.4rem 0.6rem', background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 6, color: 'var(--clr-text)', fontSize: '0.8rem' }}>
              {COO_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
            <input value={template.description ?? ''} onChange={e => setTemplate(t => ({ ...t, description: e.target.value }))}
              placeholder="Description…"
              style={{ flex: 1, padding: '0.4rem 0.6rem', background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 6, color: 'var(--clr-text)', fontSize: '0.8rem' }} />
          </div>

          {/* P2-10: Always show canvas; preview is now a modal */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {sections.sort((a, b) => a.order - b.order).map((sec, secIdx) => (
                <div key={sec.id} className="card" style={{ padding: '1rem', overflow: 'hidden' }}
                  onDragOver={e => { e.preventDefault(); dragOverTarget.current = { sectionId: sec.id }; }}
                  onDrop={() => handleDropOnSection(sec.id)}>
                  {/* Section header */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', gap: '0.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: 1 }}>
                      <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--clr-text-3)', background: 'rgba(79,114,250,0.1)', padding: '0.15rem 0.4rem', borderRadius: 4 }}>
                        §{secIdx + 1}
                      </span>
                      <input value={sec.title.en ?? ''} onChange={e => updateSectionTitle(sec.id, 'en', e.target.value)}
                        placeholder="Section title…"
                        style={{ flex: 1, background: 'none', border: 'none', outline: 'none', fontSize: '0.9rem', fontWeight: 700, color: 'var(--clr-text)' }} />
                    </div>
                    <button onClick={() => removeSection(sec.id)}
                      style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '0.8rem', opacity: 0.6 }}>🗑</button>
                  </div>

                  {/* Drop zone */}
                  <div style={{ minHeight: 80, display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    {sec.fields.map((f, fIdx) => (
                      <div key={f.id}
                        draggable
                        onDragStart={() => { dragFieldId.current = f.id; dragSectionId.current = sec.id; dragFieldType.current = null; }}
                        onDragOver={e => { e.preventDefault(); dragOverTarget.current = { sectionId: sec.id, fieldIdx: fIdx }; }}
                        onDrop={e => { e.stopPropagation(); handleDropReorder(sec.id, fIdx); }}
                        onClick={() => setSelected({ sectionId: sec.id, fieldId: f.id })}
                        style={{
                          display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.6rem 0.75rem',
                          borderRadius: 8, cursor: 'grab', userSelect: 'none',
                          border: `1px solid ${selectedField?.fieldId === f.id ? 'var(--clr-primary)' : 'var(--clr-border)'}`,
                          background: selectedField?.fieldId === f.id ? 'rgba(79,114,250,0.05)' : 'rgba(255,255,255,0.02)',
                          transition: 'all 0.15s',
                        }}
                        onMouseOver={e => { if (selectedField?.fieldId !== f.id) (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.04)'; }}
                        onMouseOut={e => { if (selectedField?.fieldId !== f.id) (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.02)'; }}>
                        <span style={{ color: 'var(--clr-text-3)', fontSize: '0.75rem', cursor: 'grab' }}>⠿</span>
                        <span style={{ fontSize: '0.9rem' }}>{FIELD_LIBRARY.find(l => l.type === f.type)?.icon ?? '⬜'}</span>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--clr-text)' }}>
                            {typeof f.label === 'string' ? f.label : (f.label as any).en ?? f.key}
                            {f.required && <span style={{ color: '#ef4444', marginLeft: 4 }}>*</span>}
                          </div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--clr-text-3)' }}>{f.key} · {f.type}</div>
                        </div>
                        <button onClick={e => { e.stopPropagation(); deleteField(sec.id, f.id); }}
                          style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', opacity: 0.5, fontSize: '0.85rem' }}>✕</button>
                      </div>
                    ))}
                    {sec.fields.length === 0 && (
                      <div style={{ border: '2px dashed var(--clr-border)', borderRadius: 10, padding: '1.5rem', textAlign: 'center',
                        color: 'var(--clr-text-3)', fontSize: '0.82rem' }}>
                        Drop fields here
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {/* Add section */}
              <button onClick={addSection}
                style={{ padding: '0.75rem', borderRadius: 10, border: '2px dashed var(--clr-border)', background: 'none',
                  color: 'var(--clr-text-3)', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600, transition: 'all 0.2s' }}
                onMouseOver={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--clr-primary)'; (e.currentTarget as HTMLElement).style.color = 'var(--clr-primary)'; }}
                onMouseOut={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--clr-border)'; (e.currentTarget as HTMLElement).style.color = 'var(--clr-text-3)'; }}>
                + Add Section
              </button>
            </div>
          </div>
        </div>

        {/* ── RIGHT: Field Property Panel ──────────────────────── */}
        <div style={{ width: 300, borderLeft: '1px solid var(--clr-border)', overflow: 'auto', background: 'var(--clr-surface)', flexShrink: 0 }}>
          {field ? (
            <FieldPropertyPanel
              field={field}
              onUpdate={updateField}
              allFields={sections.flatMap(s => s.fields)}
              condRules={condRules}
              setCondRules={setCondRules}
              valRules={valRules}
              setValRules={setValRules}
            />
          ) : (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--clr-text-3)', fontSize: '0.85rem' }}>
              <div style={{ fontSize: '2.5rem', marginBottom: '0.75rem' }}>👆</div>
              Click a field to edit its properties
              {(condRules.length > 0 || valRules.length > 0) && (
                <div style={{ marginTop: '1.5rem', textAlign: 'left', fontSize: '0.75rem' }}>
                  <div style={{ fontWeight: 700, marginBottom: '0.3rem', color: 'var(--clr-text-2)' }}>Template Rules</div>
                  <div>{condRules.length} conditional rule{condRules.length !== 1 ? 's' : ''}</div>
                  <div>{valRules.length} validation rule{valRules.length !== 1 ? 's' : ''}</div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* P2-10: Preview Modal ──────────────────────────────── */}
        {showPreview && (
          <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', paddingTop: '2rem', overflow: 'auto' }}
            onClick={e => { if (e.target === e.currentTarget) setPreview(false); }}>
            <div style={{ background: 'var(--clr-bg)', borderRadius: 16, width: '100%', maxWidth: 860, boxShadow: '0 24px 80px rgba(0,0,0,0.6)', border: '1px solid var(--clr-border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem 1.5rem', borderBottom: '1px solid var(--clr-border)' }}>
                <span style={{ fontWeight: 700, fontSize: '1rem' }}>Form Preview — {template.name || 'Untitled'}</span>
                <button onClick={() => setPreview(false)}
                  style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#ef4444', borderRadius: 8, padding: '0.3rem 0.75rem', cursor: 'pointer', fontWeight: 600, fontSize: '0.82rem' }}>✕ Close</button>
              </div>
              <div style={{ padding: '1.5rem 2rem', maxHeight: '80vh', overflowY: 'auto' }}>
                <FormRenderer schema={buildSchema() as any} formData={{}} onChange={() => {}} currentSection={0} />
              </div>
            </div>
          </div>
        )}
      </div>
  );
}

// ── Field Property Panel (P2-5, P2-6, P2-10) ─────────────────
function FieldPropertyPanel({ field, onUpdate, allFields, condRules, setCondRules, valRules, setValRules }: {
  field: BuilderField;
  onUpdate: (patch: Partial<BuilderField>) => void;
  allFields: BuilderField[];
  condRules: any[];
  setCondRules: (r: any[]) => void;
  valRules: any[];
  setValRules: (r: any[]) => void;
}) {
  const [tab, setTab] = useState<'props' | 'logic' | 'rules'>('props');
  const labelEn = typeof field.label === 'string' ? field.label : (field.label as any).en ?? '';
  const labelZh = typeof field.label === 'object' ? (field.label as any).zh ?? '' : '';
  const [optionsText, setOptionsText] = useState(
    Array.isArray(field.options) ? (field.options as any[]).map(o => `${o.value}=${o.label}`).join('\n') : '',
  );

  // Reset options text when field changes
  React.useEffect(() => {
    setOptionsText(Array.isArray(field.options) ? (field.options as any[]).map(o => `${o.value}=${o.label}`).join('\n') : '');
  }, [field.id]);

  const parseOptions = (text: string) =>
    text.split('\n').filter(l => l.trim()).map(l => {
      const [value, ...rest] = l.split('=');
      return { value: value.trim(), label: rest.join('=').trim() || value.trim() };
    });

  // ── P2-5: Conditional logic for this field ───────────────────
  const fieldRules = condRules.filter(r => r.targetField === field.key);
  const addCondRule = () => {
    const newRule = { id: uid(), triggerField: '', operator: 'EQUALS', value: '', action: 'SHOW', targetField: field.key };
    setCondRules([...condRules, newRule]);
  };
  const updateCondRule = (idx: number, patch: any) => {
    const updated = condRules.map(r => r.id === fieldRules[idx]?.id ? { ...r, ...patch } : r);
    setCondRules(updated);
  };
  const removeCondRule = (idx: number) => setCondRules(condRules.filter(r => r.id !== fieldRules[idx]?.id));

  // ── P2-6: Validation rules ───────────────────────────────────
  const addValRule = () => {
    const newRule = { id: uid(), type: 'CROSS_FIELD', rule: `formData.${field.key} !== ''`, message: '', targetField: field.key };
    setValRules([...valRules, newRule]);
  };
  const fieldValRules = valRules.filter(r => r.targetField === field.key);
  const updateValRule = (idx: number, patch: any) => {
    const updated = valRules.map(r => r.id === fieldValRules[idx]?.id ? { ...r, ...patch } : r);
    setValRules(updated);
  };
  const removeValRule = (idx: number) => setValRules(valRules.filter(r => r.id !== fieldValRules[idx]?.id));

  const tabStyle = (active: boolean): React.CSSProperties => ({
    flex: 1, padding: '0.4rem', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer', border: 'none',
    background: active ? 'var(--clr-primary)' : 'transparent',
    color: active ? '#fff' : 'var(--clr-text-3)', borderRadius: 6, transition: 'all 0.15s',
  });

  return (
    <div>
      <div style={{ padding: '0.75rem 1rem', borderBottom: '1px solid var(--clr-border)' }}>
        <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--clr-text-3)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.5rem' }}>
          {FIELD_LIBRARY.find(f => f.type === field.type)?.icon} {field.type}
        </div>
        {/* Tab bar */}
        <div style={{ display: 'flex', gap: '0.25rem', background: 'var(--clr-bg)', borderRadius: 8, padding: '0.2rem' }}>
          <button style={tabStyle(tab === 'props')} onClick={() => setTab('props')}>Properties</button>
          <button style={tabStyle(tab === 'logic')} onClick={() => setTab('logic')}>If/Show {fieldRules.length > 0 && `(${fieldRules.length})`}</button>
          <button style={tabStyle(tab === 'rules')} onClick={() => setTab('rules')}>Validate {fieldValRules.length > 0 && `(${fieldValRules.length})`}</button>
        </div>
      </div>

      <div style={{ padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        {/* ── Properties tab ───────────────────────────────────── */}
        {tab === 'props' && (<>
          <PropRow label="Field Key">
            <input value={field.key} onChange={e => onUpdate({ key: e.target.value })}
              style={{ ...propInput, fontFamily: 'monospace', fontSize: '0.78rem' }} />
          </PropRow>
          <PropRow label="Label (EN)">
            <input value={labelEn} onChange={e => onUpdate({ label: { ...field.label as any, en: e.target.value } })} style={propInput} />
          </PropRow>
          <PropRow label="Label (ZH)">
            <input value={labelZh} onChange={e => onUpdate({ label: { ...field.label as any, zh: e.target.value } })} style={propInput} />
          </PropRow>
          <PropRow label="Required"><ToggleSwitch checked={!!field.required} onChange={v => onUpdate({ required: v })} /></PropRow>
          <PropRow label="Read Only"><ToggleSwitch checked={!!field.isReadOnly} onChange={v => onUpdate({ isReadOnly: v })} /></PropRow>
          <PropRow label="Initially Hidden"><ToggleSwitch checked={!!field.isHidden} onChange={v => onUpdate({ isHidden: v })} /></PropRow>
          <PropRow label="Auto-Fill">
            <select value={field.autoFill ?? ''} onChange={e => onUpdate({ autoFill: e.target.value || undefined })} style={propInput}>
              <option value="">None</option>
              <option value="org.legalName">org.legalName</option>
              <option value="org.uen">org.uen</option>
              <option value="org.primaryAddress">org.primaryAddress</option>
              <option value="org.authorizedSignatories">org.authorizedSignatories</option>
            </select>
          </PropRow>
          {['TEXT','TEXTAREA','NUMBER','EMAIL','PHONE'].includes(field.type) && (
            <PropRow label="Placeholder">
              <input value={typeof field.placeholder === 'string' ? field.placeholder : (field.placeholder as any)?.en ?? ''}
                onChange={e => onUpdate({ placeholder: { en: e.target.value } })} style={propInput} />
            </PropRow>
          )}
          <PropRow label="Help Text">
            <input value={typeof field.helpText === 'string' ? field.helpText : (field.helpText as any)?.en ?? ''}
              onChange={e => onUpdate({ helpText: { en: e.target.value } })} style={propInput} />
          </PropRow>
          {['TEXT','TEXTAREA','EMAIL'].includes(field.type) && (<>
            <PropRow label="Max Length">
              <input type="number" value={(field.validation as any)?.maxLength ?? ''}
                onChange={e => onUpdate({ validation: { ...(field.validation as any), maxLength: Number(e.target.value) } })} style={propInput} />
            </PropRow>
            <PropRow label="Pattern (regex)">
              <input value={(field.validation as any)?.pattern ?? ''}
                onChange={e => onUpdate({ validation: { ...(field.validation as any), pattern: e.target.value } })}
                style={{ ...propInput, fontFamily: 'monospace', fontSize: '0.75rem' }} />
            </PropRow>
          </>)}
          {['DROPDOWN','MULTI_SELECT','RADIO','CHECKBOX'].includes(field.type) && (
            <PropRow label="Options (value=label)">
              <textarea value={optionsText} rows={5}
                onChange={e => { setOptionsText(e.target.value); onUpdate({ options: parseOptions(e.target.value) }); }}
                placeholder="SGD=Singapore Dollar&#10;USD=US Dollar"
                style={{ ...propInput, resize: 'vertical', fontFamily: 'monospace', fontSize: '0.75rem' }} />
            </PropRow>
          )}
          {field.type === 'DECLARATION' && (
            <PropRow label="Declaration Text (EN)">
              <textarea value={(field.content as any)?.en ?? ''} rows={6}
                onChange={e => onUpdate({ content: { ...(field.content as any), en: e.target.value } })}
                style={{ ...propInput, resize: 'vertical', fontSize: '0.8rem' }} />
            </PropRow>
          )}
        </>)}

        {/* ── P2-5: Conditional Logic tab ──────────────────────── */}
        {tab === 'logic' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            <div style={{ fontSize: '0.72rem', color: 'var(--clr-text-3)', lineHeight: 1.5 }}>
              Add rules that control when this field is <strong style={{ color: 'var(--clr-text-2)' }}>shown, hidden, or required</strong> based on another field's value.
            </div>
            {fieldRules.map((rule, idx) => (
              <div key={rule.id} style={{ background: 'var(--clr-bg)', border: '1px solid var(--clr-border)', borderRadius: 8, padding: '0.6rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--clr-primary)' }}>Rule {idx + 1}</span>
                  <button onClick={() => removeCondRule(idx)}
                    style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '0.75rem' }}>✕</button>
                </div>
                <div style={{ fontSize: '0.68rem', color: 'var(--clr-text-3)', marginBottom: '0.1rem' }}>When field:</div>
                <select value={rule.triggerField} onChange={e => updateCondRule(idx, { triggerField: e.target.value })} style={propInput}>
                  <option value="">— select field —</option>
                  {allFields.filter(f => f.key !== field.key).map(f => (
                    <option key={f.key} value={f.key}>{typeof f.label === 'string' ? f.label : (f.label as any).en ?? f.key} ({f.key})</option>
                  ))}
                </select>
                <select value={rule.operator} onChange={e => updateCondRule(idx, { operator: e.target.value })} style={propInput}>
                  <option value="EQUALS">equals</option>
                  <option value="NOT_EQUALS">does not equal</option>
                  <option value="CONTAINS">contains</option>
                  <option value="IS_EMPTY">is empty</option>
                  <option value="IS_NOT_EMPTY">is not empty</option>
                  <option value="GREATER_THAN">is greater than</option>
                  <option value="LESS_THAN">is less than</option>
                </select>
                {!['IS_EMPTY','IS_NOT_EMPTY'].includes(rule.operator) && (
                  <input placeholder="value…" value={rule.value ?? ''} onChange={e => updateCondRule(idx, { value: e.target.value })} style={propInput} />
                )}
                <div style={{ fontSize: '0.68rem', color: 'var(--clr-text-3)', marginTop: '0.2rem' }}>Then:</div>
                <select value={rule.action} onChange={e => updateCondRule(idx, { action: e.target.value })} style={propInput}>
                  <option value="SHOW">Show this field</option>
                  <option value="HIDE">Hide this field</option>
                  <option value="REQUIRE">Make required</option>
                  <option value="OPTIONAL">Make optional</option>
                </select>
              </div>
            ))}
            <button onClick={addCondRule}
              style={{ padding: '0.4rem', borderRadius: 8, border: '1px dashed rgba(79,114,250,0.4)', background: 'rgba(79,114,250,0.05)', color: 'var(--clr-primary)', cursor: 'pointer', fontSize: '0.78rem', fontWeight: 600 }}>
              + Add Condition
            </button>
          </div>
        )}

        {/* ── P2-6: Validation Rules tab ───────────────────────── */}
        {tab === 'rules' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            <div style={{ fontSize: '0.72rem', color: 'var(--clr-text-3)', lineHeight: 1.5 }}>
              Add cross-field validation rules. The <strong style={{ color: 'var(--clr-text-2)' }}>condition</strong> must evaluate to <code style={{ background: 'rgba(255,255,255,0.07)', padding: '0 3px', borderRadius: 3 }}>true</code> for the rule to pass.
            </div>
            {fieldValRules.map((rule, idx) => (
              <div key={rule.id} style={{ background: 'var(--clr-bg)', border: '1px solid var(--clr-border)', borderRadius: 8, padding: '0.6rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#f59e0b' }}>Validator {idx + 1}</span>
                  <button onClick={() => removeValRule(idx)}
                    style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '0.75rem' }}>✕</button>
                </div>
                <div style={{ fontSize: '0.68rem', color: 'var(--clr-text-3)' }}>JS condition (must return true to pass):</div>
                <textarea value={rule.rule} rows={2}
                  onChange={e => updateValRule(idx, { rule: e.target.value })}
                  placeholder={`formData.${field.key} !== ''`}
                  style={{ ...propInput, fontFamily: 'monospace', fontSize: '0.72rem', resize: 'vertical' }} />
                <div style={{ fontSize: '0.68rem', color: 'var(--clr-text-3)' }}>Error message if fails:</div>
                <input value={rule.message} onChange={e => updateValRule(idx, { message: e.target.value })}
                  placeholder="e.g. Invoice number must start with INV-"
                  style={propInput} />
              </div>
            ))}
            <button onClick={addValRule}
              style={{ padding: '0.4rem', borderRadius: 8, border: '1px dashed rgba(245,158,11,0.4)', background: 'rgba(245,158,11,0.05)', color: '#f59e0b', cursor: 'pointer', fontSize: '0.78rem', fontWeight: 600 }}>
              + Add Validation Rule
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const propInput: React.CSSProperties = {
  width: '100%', padding: '0.4rem 0.5rem', background: 'var(--clr-bg)',
  border: '1px solid var(--clr-border)', borderRadius: 6, color: 'var(--clr-text)', fontSize: '0.82rem',
};

function PropRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--clr-text-3)', marginBottom: '0.3rem' }}>{label}</div>
      {children}
    </div>
  );
}

function ToggleSwitch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" onClick={() => onChange(!checked)}
      style={{ width: 40, height: 22, borderRadius: 11, border: 'none', cursor: 'pointer',
        background: checked ? 'var(--clr-primary)' : 'var(--clr-border)', position: 'relative', transition: 'background 0.25s' }}>
      <div style={{ position: 'absolute', top: 3, left: checked ? 21 : 3, width: 16, height: 16, borderRadius: '50%', background: '#fff', transition: 'left 0.25s' }} />
    </button>
  );
}
