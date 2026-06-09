import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  formTemplateApi, applicationApi, FormTemplate, FormSection,
  ValidationResult,
} from '../../api/application.api';
import { membershipApi } from '../../api/membership.api';
import { organizationApi } from '../../api/organization.api';
import { FormRenderer, FormStepper, AutoSaveIndicator } from '../../components/form-engine/FormRenderer';

// ============================================================
// CooApplicationPage — Multi-section COO form
// ============================================================

export default function CooApplicationPage() {
  const navigate     = useNavigate();
  const [params]     = useSearchParams();
  const templateId   = params.get('templateId') ?? '';
  const orgId        = params.get('orgId') ?? '';

  const [template,   setTemplate]   = useState<FormTemplate | null>(null);
  const [formData,   setFormData]   = useState<Record<string, any>>({});
  const [appId,      setAppId]      = useState<string | null>(null);
  const [appNo,      setAppNo]      = useState<string | null>(null);
  const [step,       setStep]       = useState(0);
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [isSaving,   setIsSaving]   = useState(false);
  const [lastSaved,  setLastSaved]  = useState<string | null>(null);
  const [isSubmitting, setSubmitting] = useState(false);
  const [error,      setError]      = useState('');
  const [membership, setMembership] = useState<any>(null);
  const [org,        setOrg]        = useState<any>(null);
  const [signatories, setSignatories] = useState<any[]>([]);
  const [lang,       setLang]       = useState('en');
  const autoSaveRef  = useRef<any>(null);

  const sections: FormSection[] = template ? [...(template.schema?.sections ?? [])].sort((a, b) => a.order - b.order) : [];
  const isLastStep = step === sections.length - 1;

  // ── Load template + org + membership ──────────────────────
  useEffect(() => {
    if (!templateId) return;  // No redirect — let SelectOrgAndTemplate render instead
    formTemplateApi.getById(templateId, lang)
      .then(r => {
        setTemplate(r.data.data);
        // Pre-fill auto-fill fields once org is loaded
      });
  }, [templateId, lang]);

  useEffect(() => {
    if (!orgId) return;
    // Load org data for auto-fill
    organizationApi.getById(orgId).then(r => {
      const o = r.data.data;
      setOrg(o);
    }).catch(() => {});

    // Load membership status
    membershipApi.list({ orgId, page: 1, limit: 1 }).then(r => {
      const m = r.data.data?.[0];
      setMembership(m);
    }).catch(() => {});

    // Load signatories
    organizationApi.getSignatories?.(orgId)?.then((r: any) => setSignatories(r.data.data ?? [])).catch(() => {});
  }, [orgId]);

  // Auto-fill when org + template are ready
  useEffect(() => {
    if (!org || !template) return;
    const autoFills: Record<string, any> = {};
    for (const sec of template.schema?.sections ?? []) {
      for (const field of sec.fields ?? []) {
        if (!field.autoFill) continue;
        const key = field.autoFill;
        if (key === 'org.legalName')     autoFills[field.key] = org.legalName;
        if (key === 'org.uen')           autoFills[field.key] = org.uen;
        if (key === 'org.primaryAddress') autoFills[field.key] = org.addresses?.[0] ?? {};
      }
    }
    setFormData(prev => ({ ...autoFills, ...prev }));
  }, [org, template]);

  // Auto-save every 30 seconds
  useEffect(() => {
    autoSaveRef.current = setInterval(() => { if (appId) doAutoSave(); }, 30000);
    return () => clearInterval(autoSaveRef.current);
  }, [appId, formData]);

  const doAutoSave = useCallback(async () => {
    if (!appId) return;
    setIsSaving(true);
    try {
      await applicationApi.saveDraft(appId, formData);
      setLastSaved(new Date().toISOString());
    } catch { /* silent */ }
    setIsSaving(false);
  }, [appId, formData]);

  // ── Navigation ─────────────────────────────────────────────
  const goNext = async () => {
    if (!isLastStep) { setStep(s => s + 1); return; }
    // Final step — submit
    await handleSubmit();
  };

  const goPrev = () => setStep(s => Math.max(0, s - 1));

  // ── Save draft ─────────────────────────────────────────────
  const handleSaveDraft = async () => {
    setIsSaving(true);
    setError('');
    try {
      if (!appId) {
        // First save — create the application
        const res = await applicationApi.create({
          orgId: orgId || Object.keys({})[0],
          templateId,
          cooType: template!.cooType,
          action: 'SAVE_DRAFT',
          formData,
        });
        setAppId(res.data.data.id);
        setAppNo(res.data.data.applicationNo);
        setLastSaved(new Date().toISOString());
      } else {
        await applicationApi.saveDraft(appId, formData);
        setLastSaved(new Date().toISOString());
      }
    } catch (e: any) {
      setError(e.response?.data?.message ?? 'Save failed');
    }
    setIsSaving(false);
  };

  // ── Submit ─────────────────────────────────────────────────
  const handleSubmit = async () => {
    if (!orgId || !template) { setError('Missing organization or template'); return; }
    setSubmitting(true);
    setError('');
    try {
      let id = appId;
      if (!id) {
        const res = await applicationApi.create({
          orgId, templateId, cooType: template.cooType,
          action: 'SAVE_DRAFT', formData,
        });
        id = res.data.data.id;
        setAppId(id!);
        setAppNo(res.data.data.applicationNo);
      }
      const res = await applicationApi.submit(id!, {
        formData,
        declarationAccepted: !!formData.declarant_declaration || !!formData.cert_declaration,
        priority: 'NORMAL',
        documents: [],
      });
      navigate(`/applications/${id}`, { state: { submitted: true } });
    } catch (e: any) {
      const data = e.response?.data;
      if (data?.errors) {
        setValidation({ isValid: false, errors: data.errors, warnings: [] });
        setError('Please fix the errors below before submitting.');
      } else {
        setError(data?.message ?? 'Submission failed');
      }
    }
    setSubmitting(false);
  };

  // ── No org selected — pick org first ──────────────────────
  if (!orgId || !templateId) {
    return <SelectOrgAndTemplate onSelect={(tid, oid) => navigate(`/applications/new?templateId=${tid}&orgId=${oid}`)} />;
  }

  if (!template) {
    return (
      <div className="page-container" style={{ textAlign: 'center', paddingTop: '6rem' }}>
        <div style={{ width: 40, height: 40, border: '3px solid rgba(79,114,250,0.2)', borderTopColor: 'var(--clr-primary)', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 1rem' }} />
        <p style={{ color: 'var(--clr-text-3)' }}>Loading form template…</p>
      </div>
    );
  }

  // Membership gate
  if (membership && membership.status !== 'ACTIVE') {
    return (
      <div className="page-container">
        <div style={{ maxWidth: 520, margin: '4rem auto', textAlign: 'center', padding: '3rem', background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 16 }}>
          <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🚫</div>
          <h2 style={{ fontWeight: 800, marginBottom: '0.75rem', fontSize: '1.25rem' }}>Active Membership Required</h2>
          <p style={{ color: 'var(--clr-text-3)', fontSize: '0.9rem', lineHeight: 1.6 }}>
            A COO application requires an <strong>ACTIVE</strong> membership. This organization's membership is currently <strong>{membership.status}</strong>.
          </p>
          <button className="btn btn-primary" style={{ marginTop: '1.5rem' }} onClick={() => navigate('/memberships')}>
            Manage Membership
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.25rem' }}>
            <button onClick={() => navigate('/applications')} style={{ background: 'none', border: 'none', color: 'var(--clr-text-3)', cursor: 'pointer', fontSize: '0.875rem' }}>
              ← Applications
            </button>
          </div>
          <h1 style={{ fontSize: '1.4rem', fontWeight: 800, margin: 0 }}>{template.name}</h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginTop: '0.35rem' }}>
            {appNo && <span style={{ fontFamily: 'monospace', fontSize: '0.8rem', color: 'var(--clr-primary)', fontWeight: 700 }}>{appNo}</span>}
            <span style={{ padding: '0.2rem 0.6rem', borderRadius: 6, fontSize: '0.7rem', fontWeight: 700, background: 'rgba(79,114,250,0.1)', color: 'var(--clr-primary)' }}>{template.cooType}</span>
            <AutoSaveIndicator lastSavedAt={lastSaved} isSaving={isSaving} />
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          {/* Language switcher */}
          <div style={{ display: 'flex', gap: '0.25rem' }}>
            {['en', 'zh', 'ms', 'th'].map(l => (
              <button key={l} onClick={() => setLang(l)}
                style={{ padding: '0.3rem 0.5rem', borderRadius: 6, fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer',
                  background: lang === l ? 'var(--clr-primary)' : 'var(--clr-surface)',
                  color: lang === l ? '#fff' : 'var(--clr-text-3)',
                  border: `1px solid ${lang === l ? 'var(--clr-primary)' : 'var(--clr-border)'}` }}>
                {l.toUpperCase()}
              </button>
            ))}
          </div>
          <button className="btn btn-ghost" onClick={handleSaveDraft} disabled={isSaving}>
            {isSaving ? '…' : '💾 Save Draft'}
          </button>
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div style={{ marginBottom: '1rem', padding: '0.75rem 1rem', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 8, fontSize: '0.875rem', color: '#ef4444' }}>
          {error}
        </div>
      )}

      {/* Stepper */}
      <FormStepper sections={sections} currentStep={step} onStep={setStep} validatedUpTo={step} />

      {/* Form area */}
      <div className="card" style={{ padding: '2rem' }}>
        <FormRenderer
          schema={template.schema}
          formData={formData}
          onChange={setFormData}
          validation={validation ?? undefined}
          signatories={signatories}
          currentSection={step}
        />
      </div>

      {/* Navigation */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1.5rem' }}>
        <button className="btn btn-ghost" onClick={goPrev} disabled={step === 0} style={{ minWidth: 120 }}>
          ← Previous
        </button>
        <div style={{ fontSize: '0.8rem', color: 'var(--clr-text-3)' }}>
          Step {step + 1} of {sections.length}
        </div>
        <button
          className={isLastStep ? 'btn btn-primary' : 'btn btn-primary'}
          onClick={goNext}
          disabled={isSubmitting}
          style={{ minWidth: 140 }}>
          {isSubmitting ? 'Submitting…' : isLastStep ? '🚀 Submit Application' : 'Next →'}
        </button>
      </div>
    </div>
  );
}

// ── Step 0: Pick org + template ───────────────────────────
function SelectOrgAndTemplate({ onSelect }: { onSelect: (templateId: string, orgId: string) => void }) {
  const navigate   = useNavigate();
  const [templates, setTemplates] = useState<FormTemplate[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [selectedOrg, setSelectedOrg] = useState('');
  const [orgs, setOrgs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    Promise.all([
      formTemplateApi.list({ status: 'PUBLISHED', limit: 50 }),
      organizationApi.list({ page: 1, limit: 100 }),
    ]).then(([tRes, oRes]: any[]) => {
      setTemplates(tRes.data.data ?? []);
      setOrgs(oRes.data.data ?? []);
    }).catch((e: any) => {
      setLoadError(e?.response?.data?.message ?? e?.message ?? 'Failed to load data');
    }).finally(() => setLoading(false));
  }, []);

  const canProceed = selectedTemplate && selectedOrg;

  return (
    <div className="page-container">
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        <button onClick={() => navigate('/applications')} style={{ background: 'none', border: 'none', color: 'var(--clr-text-3)', cursor: 'pointer', marginBottom: '1.5rem', fontSize: '0.875rem' }}>
          ← Back to Applications
        </button>
        <h1 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '0.5rem' }}>New COO Application</h1>
        <p style={{ color: 'var(--clr-text-3)', marginBottom: '2rem' }}>Select the COO type and exporting organization to begin.</p>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--clr-text-3)' }}>
            <div style={{ width: 32, height: 32, border: '3px solid rgba(79,114,250,0.2)', borderTopColor: 'var(--clr-primary)', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 1rem' }} />
            Loading templates and organizations…
          </div>
        ) : loadError ? (
          <div style={{ padding: '2rem', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 12, textAlign: 'center' }}>
            <div style={{ fontSize: '2rem', marginBottom: '0.75rem' }}>⚠️</div>
            <div style={{ color: '#ef4444', fontWeight: 600, marginBottom: '0.5rem' }}>Failed to load data</div>
            <div style={{ color: 'var(--clr-text-3)', fontSize: '0.875rem', marginBottom: '1.5rem' }}>{loadError}</div>
            <button className="btn btn-primary" onClick={() => window.location.reload()}>Retry</button>
          </div>
        ) : (
          <div className="card" style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {/* COO Type */}
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--clr-text-2)', marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                COO Form Type
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem' }}>
                {templates.map(t => (
                  <div key={t.id} onClick={() => setSelectedTemplate(t.id)}
                    style={{
                      padding: '1rem', borderRadius: 10, cursor: 'pointer', transition: 'all 0.2s',
                      border: `2px solid ${selectedTemplate === t.id ? 'var(--clr-primary)' : 'var(--clr-border)'}`,
                      background: selectedTemplate === t.id ? 'rgba(79,114,250,0.06)' : 'var(--clr-surface)',
                    }}>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem', color: selectedTemplate === t.id ? 'var(--clr-primary)' : 'var(--clr-text)' }}>{t.code}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--clr-text-3)', marginTop: '0.2rem', lineHeight: 1.4 }}>{t.name}</div>
                    {t.isDefault && <span style={{ marginTop: '0.4rem', display: 'inline-block', fontSize: '0.65rem', padding: '0.1rem 0.4rem', borderRadius: 4, background: 'rgba(16,217,160,0.1)', color: '#10d9a0', fontWeight: 700 }}>DEFAULT</span>}
                  </div>
                ))}
              </div>
            </div>

            {/* Organization */}
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--clr-text-2)', marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Exporting Organization
              </label>
              <select value={selectedOrg} onChange={e => setSelectedOrg(e.target.value)}
                style={{ width: '100%', padding: '0.65rem 0.75rem', background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 8, color: selectedOrg ? 'var(--clr-text)' : 'var(--clr-text-3)', fontSize: '0.875rem' }}>
                <option value="">Select organization…</option>
                {orgs.map((o: any) => <option key={o.id} value={o.id}>{o.legalName} ({o.uen})</option>)}
              </select>
            </div>

            <button className="btn btn-primary" disabled={!canProceed} onClick={() => onSelect(selectedTemplate, selectedOrg)} style={{ width: '100%', justifyContent: 'center' }}>
              Start Application →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
