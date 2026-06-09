import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { applicationApi, CooApplication, CooStatus } from '../../api/application.api';
import { workflowHistoryApi, WorkflowHistory } from '../../api/workflow.api';
import { FormRenderer } from '../../components/form-engine/FormRenderer';
import DocumentPanel from './components/DocumentPanel';
import { certificatesApi } from '../../api/certificates.api';

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string; icon: string }> = {
  DRAFT:            { label: 'Draft',            color: '#94a3b8', bg: 'rgba(148,163,184,0.1)', icon: '📝' },
  SUBMITTED:        { label: 'Submitted',         color: '#3b82f6', bg: 'rgba(59,130,246,0.1)',  icon: '📤' },
  PENDING_DOCS:     { label: 'Pending Docs',      color: '#f59e0b', bg: 'rgba(245,158,11,0.1)',  icon: '📄' },
  UNDER_REVIEW:     { label: 'Under Review',      color: '#8b5cf6', bg: 'rgba(139,92,246,0.1)',  icon: '🔍' },
  PENDING_APPROVAL: { label: 'Pending Approval',  color: '#ec4899', bg: 'rgba(236,72,153,0.1)',  icon: '⏳' },
  APPROVED:         { label: 'Approved',          color: '#10d9a0', bg: 'rgba(16,217,160,0.1)',  icon: '✅' },
  REJECTED:         { label: 'Rejected',          color: '#ef4444', bg: 'rgba(239,68,68,0.1)',   icon: '❌' },
  REWORK_REQUIRED:  { label: 'Rework Required',   color: '#f97316', bg: 'rgba(249,115,22,0.1)',  icon: '🔧' },
  ISSUED:           { label: 'Issued',            color: '#10d9a0', bg: 'rgba(16,217,160,0.15)', icon: '🏆' },
  CANCELLED:        { label: 'Cancelled',         color: '#64748b', bg: 'rgba(100,116,139,0.1)', icon: '🚫' },
};

const STATUS_FLOW: CooStatus[] = ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'ISSUED'];

export default function CooApplicationDetailPage() {
  const { id }    = useParams<{ id: string }>();
  const navigate  = useNavigate();
  const location  = useLocation();
  const [app, setApp]         = useState<CooApplication | null>(null);
  const [loading, setLoading]  = useState(true);
  const [activeTab, setTab]    = useState<'details' | 'documents' | 'history'>('details');
  const [cancelling,   setCancelling]   = useState(false);
  const [wfHistory,    setWfHistory]    = useState<WorkflowHistory | null>(null);
  const [wfLoading,    setWfLoading]    = useState(false);
  const [generating,   setGenerating]   = useState(false);
  const [certId,       setCertId]       = useState<string | null>(null);
  const [certError,    setCertError]    = useState('');
  const justSubmitted = (location.state as any)?.submitted;

  useEffect(() => {
    if (!id) return;
    applicationApi.getById(id).then(r => setApp(r.data.data)).finally(() => setLoading(false));
  }, [id]);

  // Load workflow history when switching to history tab
  useEffect(() => {
    if (activeTab !== 'history' || !id || wfHistory) return;
    setWfLoading(true);
    workflowHistoryApi.getByApplication(id)
      .then(r => setWfHistory(r.data.data))
      .catch(() => {})
      .finally(() => setWfLoading(false));
  }, [activeTab, id]);

  const handleCancel = async () => {
    if (!id || !window.confirm('Cancel this application?')) return;
    setCancelling(true);
    await applicationApi.cancel(id, 'User cancelled');
    const r = await applicationApi.getById(id);
    setApp(r.data.data);
    setCancelling(false);
  };

  const handleGenerateCert = async () => {
    if (!id) return;
    setGenerating(true); setCertError('');
    try {
      const res = await certificatesApi.generate(id);
      setCertId(res.data.data.id);
      const r = await applicationApi.getById(id);
      setApp(r.data.data);
    } catch (e: any) {
      setCertError(e.response?.data?.message ?? 'Certificate generation failed');
    } finally { setGenerating(false); }
  };

  if (loading) return (
    <div className="page-container" style={{ textAlign: 'center', paddingTop: '6rem' }}>
      <div style={{ width: 36, height: 36, border: '3px solid rgba(79,114,250,0.2)', borderTopColor: 'var(--clr-primary)', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 1rem' }} />
      <p style={{ color: 'var(--clr-text-3)' }}>Loading application…</p>
    </div>
  );

  if (!app) return (
    <div className="page-container" style={{ textAlign: 'center', paddingTop: '6rem' }}>
      <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>😕</div>
      <h2>Application not found</h2>
      <button className="btn btn-ghost" onClick={() => navigate('/applications')}>← Back</button>
    </div>
  );

  const sc = STATUS_CONFIG[app.status] ?? STATUS_CONFIG.DRAFT;
  const currentFlowIdx = STATUS_FLOW.indexOf(app.status as CooStatus);

  return (
    <div className="page-container">
      {/* Success banner */}
      {justSubmitted && (
        <div style={{ marginBottom: '1.25rem', padding: '1rem 1.25rem', background: 'rgba(16,217,160,0.08)', border: '1px solid rgba(16,217,160,0.3)', borderRadius: 10, display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <span style={{ fontSize: '1.5rem' }}>🎉</span>
          <div>
            <div style={{ fontWeight: 700, color: '#10d9a0' }}>Application Submitted Successfully!</div>
            <div style={{ fontSize: '0.85rem', color: 'var(--clr-text-3)' }}>Your application <strong>{app.applicationNo}</strong> has been submitted for review.</div>
          </div>
        </div>
      )}

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <button onClick={() => navigate('/applications')} style={{ background: 'none', border: 'none', color: 'var(--clr-text-3)', cursor: 'pointer', marginBottom: '0.5rem', fontSize: '0.875rem' }}>
            ← Applications
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <h1 style={{ fontSize: '1.4rem', fontWeight: 800, margin: 0, fontFamily: 'monospace' }}>{app.applicationNo}</h1>
            <span style={{ padding: '0.3rem 0.75rem', borderRadius: 20, fontSize: '0.78rem', fontWeight: 700, background: sc.bg, color: sc.color }}>
              {sc.icon} {sc.label}
            </span>
            <span style={{ padding: '0.2rem 0.6rem', borderRadius: 6, fontSize: '0.7rem', fontWeight: 700, background: 'rgba(79,114,250,0.1)', color: 'var(--clr-primary)' }}>
              {app.cooType}
            </span>
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--clr-text-3)', marginTop: '0.35rem' }}>
            {app.organization?.legalName} · Created {new Date(app.createdAt).toLocaleString()}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {app.status === 'DRAFT' && (
            <button className="btn btn-primary" onClick={() => navigate(`/applications/new?templateId=${app.template?.id}&orgId=${app.organization?.id}`)}>
              Continue Editing
            </button>
          )}
          {app.status === 'APPROVED' && !certId && app.certificate == null && (
            <button
              className="btn btn-primary"
              style={{ background: 'linear-gradient(135deg,#10d9a0,#059669)', boxShadow: '0 2px 12px rgba(16,217,160,0.35)' }}
              onClick={handleGenerateCert}
              disabled={generating}
            >
              {generating ? '⏳ Generating…' : '🏆 Generate Certificate'}
            </button>
          )}
          {(app.status === 'ISSUED' || certId) && (
            <button
              className="btn btn-primary"
              style={{ background: 'linear-gradient(135deg,#10d9a0,#059669)' }}
              onClick={() => navigate(certId ? `/certificates/${certId}` : '/certificates')}
            >
              🏆 View Certificate
            </button>
          )}
          {['DRAFT', 'SUBMITTED'].includes(app.status) && (
            <button className="btn btn-ghost" style={{ color: '#ef4444' }} onClick={handleCancel} disabled={cancelling}>
              {cancelling ? '…' : 'Cancel Application'}
            </button>
          )}
        </div>
      </div>
      {certError && (
        <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{certError}</div>
      )}
      {certId && (
        <div style={{ marginBottom: '1rem', padding: '0.875rem 1.25rem', background: 'rgba(16,217,160,0.08)', border: '1px solid rgba(16,217,160,0.3)', borderRadius: 10, display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <span style={{ fontSize: '1.25rem' }}>🏆</span>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700 }}>Certificate generated successfully!</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--clr-text-3)' }}>The COO certificate has been issued and is ready to download.</div>
          </div>
          <button className="btn btn-primary" style={{ fontSize: '0.8rem' }} onClick={() => navigate(`/certificates/${certId}`)}>View →</button>
        </div>
      )}

      {/* Status timeline */}
      <div className="card" style={{ marginBottom: '1.5rem', padding: '1.25rem 2rem' }}>
        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--clr-text-3)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '1rem' }}>Application Progress</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 0 }}>
          {STATUS_FLOW.map((s, i) => {
            const cfg = STATUS_CONFIG[s];
            const done   = i < currentFlowIdx;
            const active = i === currentFlowIdx;
            return (
              <React.Fragment key={s}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.35rem', minWidth: 72 }}>
                  <div style={{
                    width: 32, height: 32, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: active ? cfg.bg : done ? 'rgba(16,217,160,0.15)' : 'var(--clr-surface)',
                    border: `2px solid ${active ? cfg.color : done ? '#10d9a0' : 'var(--clr-border)'}`,
                    fontSize: '0.85rem',
                  }}>
                    {done ? '✓' : cfg.icon}
                  </div>
                  <div style={{ fontSize: '0.65rem', color: active ? cfg.color : done ? '#10d9a0' : 'var(--clr-text-3)', fontWeight: active ? 700 : 500, textAlign: 'center', lineHeight: 1.2 }}>
                    {cfg.label}
                  </div>
                </div>
                {i < STATUS_FLOW.length - 1 && (
                  <div style={{ flex: 1, height: 2, background: done ? '#10d9a0' : 'var(--clr-border)', marginBottom: '1.25rem', transition: 'background 0.3s' }} />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Info grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem', marginBottom: '1.5rem' }}>
        {[
          { label: 'Organization', value: app.organization?.legalName ?? '—' },
          { label: 'Priority', value: app.priority },
          { label: 'Submitted', value: app.submittedAt ? new Date(app.submittedAt).toLocaleDateString() : '—' },
          { label: 'Documents', value: `${app.documents?.length ?? 0} attached` },
        ].map(item => (
          <div key={item.label} className="card" style={{ padding: '1rem' }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--clr-text-3)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.3rem' }}>{item.label}</div>
            <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{item.value}</div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '0.25rem', borderBottom: '1px solid var(--clr-border)', marginBottom: '1.5rem' }}>
        {(['details', 'documents', 'history'] as const).map(tab => (
          <button key={tab} onClick={() => setTab(tab)}
            style={{ padding: '0.6rem 1.25rem', background: 'none', border: 'none', cursor: 'pointer',
              borderBottom: `2px solid ${activeTab === tab ? 'var(--clr-primary)' : 'transparent'}`,
              color: activeTab === tab ? 'var(--clr-primary)' : 'var(--clr-text-3)',
              fontWeight: activeTab === tab ? 700 : 500, fontSize: '0.875rem', textTransform: 'capitalize', transition: 'all 0.2s' }}>
            {tab}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {activeTab === 'details' && app.template && (
        <div className="card" style={{ padding: '2rem' }}>
          <div style={{ pointerEvents: 'none', opacity: 0.85 }}>
            {(app.template.schema?.sections ?? []).map(sec => (
              <div key={sec.id} style={{ marginBottom: '2rem' }}>
                <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--clr-text-2)', marginBottom: '1rem', paddingBottom: '0.5rem', borderBottom: '1px solid var(--clr-border)' }}>
                  {typeof sec.title === 'string' ? sec.title : (sec.title as any).en}
                </h3>
                {(sec.fields ?? []).map((field: any) => {
                  const val = (app.formData as any)[field.key];
                  if (val === undefined || val === null) return null;
                  const label = typeof field.label === 'string' ? field.label : field.label?.en ?? field.key;
                  return (
                    <div key={field.key} style={{ marginBottom: '0.75rem' }}>
                      <div style={{ fontSize: '0.72rem', color: 'var(--clr-text-3)', fontWeight: 600, marginBottom: '0.2rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</div>
                      <div style={{ fontSize: '0.875rem', color: 'var(--clr-text)' }}>
                        {field.type === 'TABLE_GRID' ? (
                          <span style={{ color: 'var(--clr-text-3)' }}>{Array.isArray(val) ? `${val.length} row(s)` : '—'}</span>
                        ) : typeof val === 'boolean' ? (
                          <span>{val ? '✅ Yes' : '❌ No'}</span>
                        ) : typeof val === 'object' ? (
                          <span style={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>{JSON.stringify(val)}</span>
                        ) : (
                          String(val)
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'documents' && (
        <div className="card" style={{ padding: '1.5rem' }}>
          <DocumentPanel applicationId={app.id} orgId={app.orgId} />
        </div>
      )}

      {activeTab === 'history' && (
        <div>
          {wfLoading && (
            <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--clr-text-3)' }}>
              <div style={{ width: 32, height: 32, border: '3px solid rgba(79,114,250,0.2)', borderTopColor: 'var(--clr-primary)', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 1rem' }} />
              Loading workflow history…
            </div>
          )}
          {!wfLoading && (!wfHistory || wfHistory.timeline.length === 0) && (
            <div className="card" style={{ padding: '3rem', textAlign: 'center', color: 'var(--clr-text-3)' }}>
              <div style={{ fontSize: '2.5rem', marginBottom: '0.75rem' }}>🕐</div>
              <div style={{ fontWeight: 600, marginBottom: '0.35rem' }}>No workflow history yet</div>
              <div style={{ fontSize: '0.85rem' }}>Workflow will start automatically after submission.</div>
            </div>
          )}
          {!wfLoading && wfHistory && wfHistory.timeline.length > 0 && (
            <div>
              {/* WF meta card */}
              <div className="card" style={{ padding: '1rem 1.5rem', marginBottom: '1.25rem', display: 'flex', gap: '2rem', flexWrap: 'wrap' }}>
                {[
                  { label: 'Workflow',        value: `${wfHistory.workflowDefinition} v${wfHistory.workflowVersion}` },
                  { label: 'Instance Status', value: wfHistory.instanceStatus },
                  { label: 'Started',         value: new Date(wfHistory.startedAt).toLocaleString() },
                  { label: 'Duration',        value: wfHistory.duration != null ? `${wfHistory.duration} min` : '—' },
                ].map(m => (
                  <div key={m.label}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--clr-text-3)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{m.label}</div>
                    <div style={{ fontWeight: 700, fontSize: '0.875rem', color: 'var(--clr-text)' }}>{m.value}</div>
                  </div>
                ))}
              </div>

              {/* Timeline */}
              <div style={{ position: 'relative', paddingLeft: '2.5rem' }}>
                {/* Vertical line */}
                <div style={{ position: 'absolute', left: '0.875rem', top: 0, bottom: 0, width: 2, background: 'var(--clr-border)', borderRadius: 2 }} />

                {wfHistory.timeline.map((step, i) => {
                  const actionColors: Record<string, string> = {
                    APPROVE: '#22c55e', REJECT: '#ef4444', REWORK: '#f97316',
                    REQUEST_INFO: '#4f72fa', DELEGATE: '#a855f7', ESCALATE: '#ef4444',
                  };
                  const stepIcons: Record<string, string> = {
                    REVIEW: '🔍', APPROVAL: '✅', START: '▶️', END: '🏁',
                    SYSTEM_TASK: '⚙️', NOTIFICATION: '📣', REJECTION: '❌',
                  };
                  const actionColor = step.action ? (actionColors[step.action] ?? 'var(--clr-primary)') : 'var(--clr-primary)';
                  const isCompleted = step.status === 'COMPLETED';
                  const isPending   = step.status === 'PENDING' || step.status === 'ACTIVE' || step.status === 'IN_PROGRESS';

                  return (
                    <div key={i} style={{ position: 'relative', marginBottom: '1.25rem', paddingBottom: '0.25rem' }}>
                      {/* Dot */}
                      <div style={{
                        position: 'absolute', left: '-1.75rem', top: '0.25rem',
                        width: 20, height: 20, borderRadius: '50%',
                        background: isCompleted ? actionColor : isPending ? 'var(--clr-primary)' : 'var(--clr-border)',
                        border: `2px solid ${isCompleted ? actionColor : isPending ? 'var(--clr-primary)' : 'var(--clr-border)'}`,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: '0.55rem', color: '#fff', zIndex: 1,
                        boxShadow: isPending ? `0 0 0 4px rgba(79,114,250,0.15)` : 'none',
                      }}>
                        {isCompleted ? '✓' : ''}
                      </div>

                      <div className="card" style={{ padding: '1rem 1.25rem' }}>
                        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.3rem' }}>
                              <span style={{ fontSize: '1rem' }}>{stepIcons[step.stepType] ?? '📋'}</span>
                              <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>{step.stepName}</span>
                              {isPending && (
                                <span style={{ background: 'rgba(79,114,250,0.1)', color: 'var(--clr-primary)', padding: '1px 6px', borderRadius: 4, fontSize: '0.7rem', fontWeight: 700 }}>
                                  {step.status}
                                </span>
                              )}
                              {step.action && (
                                <span style={{ background: `${actionColor}18`, color: actionColor, padding: '1px 8px', borderRadius: 4, fontSize: '0.75rem', fontWeight: 700 }}>
                                  {step.action}
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--clr-text-3)', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                              {step.performedBy
                                ? <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                                    👤 <strong style={{ color: 'var(--clr-text-2)' }}>{step.performedBy.name}</strong>
                                    <span style={{ background: 'rgba(79,114,250,0.1)', color: 'var(--clr-primary)', padding: '0 5px', borderRadius: 4, fontSize: '0.68rem', fontWeight: 600 }}>{step.performedBy.role}</span>
                                  </span>
                                : step.completedBy
                                  ? <span>By: {step.completedBy.slice(0, 8)}…</span>
                                  : null
                              }
                              {step.completedAt && <span>{new Date(step.completedAt).toLocaleString()}</span>}
                              {step.duration != null && <span>⏱ {step.duration} min</span>}
                            </div>
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.25rem' }}>
                            {step.isSlaBreached && (
                              <span style={{ background: 'rgba(239,68,68,0.1)', color: '#ef4444', padding: '2px 7px', borderRadius: 4, fontSize: '0.7rem', fontWeight: 700 }}>🔴 SLA Breached</span>
                            )}
                            {step.slaMet === true && !step.isSlaBreached && (
                              <span style={{ background: 'rgba(34,197,94,0.1)', color: '#22c55e', padding: '2px 7px', borderRadius: 4, fontSize: '0.7rem', fontWeight: 700 }}>✅ SLA Met</span>
                            )}
                          </div>
                        </div>
                        {step.remarks && (
                          <div style={{ marginTop: '0.65rem', padding: '0.5rem 0.75rem', background: 'rgba(255,255,255,0.03)', borderRadius: 6, border: '1px solid var(--clr-border)', fontSize: '0.8125rem', color: 'var(--clr-text-2)', fontStyle: 'italic' }}>
                            "{step.remarks}"
                          </div>
                        )}
                        {step.roleIds?.length > 0 && (
                          <div style={{ marginTop: '0.5rem', display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                            {step.roleIds.map((r: string) => (
                              <span key={r} style={{ background: 'rgba(79,114,250,0.1)', color: 'var(--clr-primary)', padding: '1px 6px', borderRadius: 4, fontSize: '0.68rem', fontWeight: 600 }}>
                                {r}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
