import React, { useState, useEffect, useRef, useCallback } from 'react';
import { FormSchema, FormSection, FormTemplateField, ValidationResult } from '../../api/application.api';
import { FieldRenderer } from './FieldRenderer';

// ============================================================
// FormRenderer — JSON-schema driven, conditional-logic aware
// ============================================================

interface Props {
  schema:          FormSchema;
  formData:        Record<string, any>;
  onChange:        (data: Record<string, any>) => void;
  validation?:     ValidationResult;
  signatories?:    any[];
  readOnly?:       boolean;
  currentSection:  number;
}

/** Evaluate a single conditional trigger */
function evalTrigger(trigger: any, data: Record<string, any>): boolean {
  const val = data[trigger.field];
  switch (trigger.operator) {
    case 'EQUALS':       return val === trigger.value;
    case 'NOT_EQUALS':   return val !== trigger.value;
    case 'IN':           return Array.isArray(trigger.value) && trigger.value.includes(val);
    case 'NOT_IN':       return Array.isArray(trigger.value) && !trigger.value.includes(val);
    case 'IS_EMPTY':     return val === undefined || val === null || val === '';
    case 'IS_NOT_EMPTY': return val !== undefined && val !== null && val !== '';
    default:             return false;
  }
}

/** Compute visibility map from schema + formData */
function computeVisibility(schema: FormSchema, data: Record<string, any>): Set<string> {
  const visible = new Set<string>();

  // Start with non-hidden fields
  for (const sec of schema.sections ?? []) {
    for (const f of sec.fields ?? []) {
      if (!f.isHidden) visible.add(f.key);
    }
  }

  // Apply top-level conditional logic
  for (const rule of schema.conditionalLogic ?? []) {
    const triggered = evalTrigger(rule.trigger, data);
    for (const action of rule.actions ?? []) {
      const targets: string[] = action.targets ?? [];
      if (action.type === 'SHOW' && triggered)  targets.forEach(t => visible.add(t));
      if (action.type === 'SHOW' && !triggered) targets.forEach(t => visible.delete(t));
      if (action.type === 'HIDE' && triggered)  targets.forEach(t => visible.delete(t));
    }
  }

  return visible;
}

export function FormRenderer({ schema, formData, onChange, validation, signatories, readOnly, currentSection }: Props) {
  const sections = [...(schema.sections ?? [])].sort((a, b) => a.order - b.order);
  const section  = sections[currentSection];
  const visible  = computeVisibility(schema, formData);

  if (!section) return null;

  const updateField = (key: string, val: any) => onChange({ ...formData, [key]: val });

  const sectionErrors: Record<string, string> = {};
  for (const err of validation?.errors ?? []) {
    sectionErrors[err.field] = err.message;
  }
  const sectionWarnings: Record<string, string> = {};
  for (const w of validation?.warnings ?? []) {
    sectionWarnings[w.field] = w.message;
  }

  const visibleFields = (section.fields ?? []).filter(f => visible.has(f.key));
  const hasErrors = visibleFields.some(f => sectionErrors[f.key]);

  return (
    <div>
      {/* Section header */}
      <div style={{ marginBottom: '1.5rem' }}>
        <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--clr-text)', margin: '0 0 0.25rem' }}>
          {typeof section.title === 'string' ? section.title : (section.title as any).en ?? ''}
        </h3>
        <div style={{ height: 2, width: '3rem', background: 'var(--clr-primary)', borderRadius: 1 }} />
      </div>

      {/* Section-level error summary */}
      {hasErrors && (
        <div style={{ marginBottom: '1.25rem', padding: '0.75rem 1rem',
          background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 8 }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#ef4444', marginBottom: '0.4rem' }}>Please fix the following errors:</div>
          {visibleFields.filter(f => sectionErrors[f.key]).map(f => (
            <div key={f.key} style={{ fontSize: '0.8rem', color: '#ef4444', marginBottom: '0.15rem' }}>
              • {sectionErrors[f.key]}
            </div>
          ))}
        </div>
      )}

      {/* Fields */}
      {visibleFields.map(field => (
        <FieldRenderer
          key={field.key}
          field={field}
          value={formData[field.key]}
          onChange={val => updateField(field.key, val)}
          error={sectionErrors[field.key] ?? sectionWarnings[field.key]}
          signatories={signatories}
        />
      ))}
    </div>
  );
}

// ============================================================
// FormStepper — horizontal step navigator
// ============================================================
export function FormStepper({ sections, currentStep, onStep, validatedUpTo }: {
  sections: FormSection[];
  currentStep: number;
  onStep: (idx: number) => void;
  validatedUpTo?: number;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 0, marginBottom: '2rem', overflowX: 'auto', padding: '0.5rem 0' }}>
      {sections.map((sec, idx) => {
        const isActive    = idx === currentStep;
        const isCompleted = idx < currentStep;
        const isClickable = idx <= (validatedUpTo ?? currentStep);

        return (
          <React.Fragment key={sec.id}>
            <div
              onClick={() => isClickable && onStep(idx)}
              style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.35rem',
                cursor: isClickable ? 'pointer' : 'default',
                minWidth: 80, flex: '0 0 auto',
              }}>
              <div style={{
                width: 36, height: 36, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontWeight: 700, fontSize: '0.85rem', transition: 'all 0.25s',
                background: isActive ? 'var(--clr-primary)' : isCompleted ? '#10d9a0' : 'var(--clr-surface)',
                color: isActive || isCompleted ? '#fff' : 'var(--clr-text-3)',
                border: `2px solid ${isActive ? 'var(--clr-primary)' : isCompleted ? '#10d9a0' : 'var(--clr-border)'}`,
                boxShadow: isActive ? '0 0 12px rgba(79,114,250,0.4)' : 'none',
              }}>
                {isCompleted ? '✓' : idx + 1}
              </div>
              <div style={{ fontSize: '0.7rem', color: isActive ? 'var(--clr-primary)' : isCompleted ? '#10d9a0' : 'var(--clr-text-3)', fontWeight: isActive ? 700 : 500, textAlign: 'center', maxWidth: 70, lineHeight: 1.2 }}>
                {typeof sec.title === 'string' ? sec.title : (sec.title as any).en ?? ''}
              </div>
            </div>
            {idx < sections.length - 1 && (
              <div style={{ flex: 1, height: 2, background: isCompleted ? '#10d9a0' : 'var(--clr-border)', minWidth: 24, transition: 'background 0.3s', marginBottom: '1.5rem' }} />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

// ============================================================
// AutoSaveIndicator
// ============================================================
export function AutoSaveIndicator({ lastSavedAt, isSaving }: { lastSavedAt?: string | null; isSaving: boolean }) {
  const [elapsed, setElapsed] = useState('');

  useEffect(() => {
    if (!lastSavedAt) return;
    const update = () => {
      const secs = Math.round((Date.now() - new Date(lastSavedAt).getTime()) / 1000);
      if (secs < 60) setElapsed(`${secs}s ago`);
      else setElapsed(`${Math.round(secs / 60)}m ago`);
    };
    update();
    const id = setInterval(update, 10000);
    return () => clearInterval(id);
  }, [lastSavedAt]);

  if (isSaving) return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', color: 'var(--clr-text-3)' }}>
      <div style={{ width: 12, height: 12, border: '2px solid rgba(79,114,250,0.3)', borderTopColor: 'var(--clr-primary)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
      Saving…
    </div>
  );

  if (!lastSavedAt) return <div style={{ fontSize: '0.78rem', color: 'var(--clr-text-3)' }}>Not saved yet</div>;

  return (
    <div style={{ fontSize: '0.78rem', color: 'var(--clr-text-3)', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
      <span style={{ color: '#10d9a0', fontSize: '0.7rem' }}>●</span> Saved {elapsed}
    </div>
  );
}
