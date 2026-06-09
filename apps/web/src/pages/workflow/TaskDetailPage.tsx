import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { taskApi, WorkflowTask, TaskAction, TaskActionResponse } from '../../api/workflow.api';

// ── Helpers ───────────────────────────────────────────────────

const ACTION_META: Record<string, { label: string; icon: string; color: string; bg: string; border: string }> = {
  APPROVE:      { label: 'Approve',      icon: '✅', color: '#22c55e', bg: 'rgba(34,197,94,0.08)',   border: 'rgba(34,197,94,0.3)' },
  REJECT:       { label: 'Reject',       icon: '❌', color: '#ef4444', bg: 'rgba(239,68,68,0.08)',   border: 'rgba(239,68,68,0.3)' },
  REWORK:       { label: 'Request Rework',icon: '🔄', color: '#f97316', bg: 'rgba(249,115,22,0.08)', border: 'rgba(249,115,22,0.3)' },
  REQUEST_INFO: { label: 'Request Info', icon: '💬', color: '#4f72fa', bg: 'rgba(79,114,250,0.08)', border: 'rgba(79,114,250,0.3)' },
  DELEGATE:     { label: 'Delegate',     icon: '👥', color: '#a855f7', bg: 'rgba(168,85,247,0.08)', border: 'rgba(168,85,247,0.3)' },
  ESCALATE:     { label: 'Escalate',     icon: '🚨', color: '#ef4444', bg: 'rgba(239,68,68,0.08)',  border: 'rgba(239,68,68,0.3)' },
};

const COO_TYPE_LABEL: Record<string, string> = {
  FORM_D:'Form D', FORM_E:'Form E', FORM_AK:'Form AK',
  RCEP_COO:'RCEP COO', NON_PREFERENTIAL:'Non-Preferential',
  CHAMBER_CERT:'Chamber Cert', BACK_TO_BACK:'Back-to-Back', MOVEMENT_CERT:'Movement Cert',
};

function SlaTimer({ task }: { task: WorkflowTask }) {
  const [remaining, setRemaining] = useState(task.slaRemainingMinutes);

  useEffect(() => {
    if (task.isSlaBreached || remaining === null) return;
    const id = setInterval(() => setRemaining(r => r !== null ? Math.max(0, r - 1) : r), 60000);
    return () => clearInterval(id);
  }, [task.isSlaBreached]);

  if (task.isSlaBreached) {
    return (
      <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 8, padding: '0.75rem 1rem', display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontSize: '1.25rem' }}>🔴</span>
        <div>
          <div style={{ fontWeight: 700, color: '#ef4444', fontSize: '0.9rem' }}>SLA Breached</div>
          {task.slaBreachedAt && (
            <div style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)' }}>
              Since {new Date(task.slaBreachedAt).toLocaleString()}
            </div>
          )}
        </div>
      </div>
    );
  }
  if (remaining === null) return null;
  const hrs  = Math.floor(remaining / 60);
  const mins = remaining % 60;
  const isWarning = remaining < 60;
  return (
    <div style={{ background: isWarning ? 'rgba(249,115,22,0.08)' : 'rgba(34,197,94,0.08)', border: `1px solid ${isWarning ? 'rgba(249,115,22,0.3)' : 'rgba(34,197,94,0.25)'}`, borderRadius: 8, padding: '0.75rem 1rem', display: 'flex', alignItems: 'center', gap: 8 }}>
      <span style={{ fontSize: '1.25rem' }}>⏱</span>
      <div>
        <div style={{ fontWeight: 700, color: isWarning ? '#f97316' : '#22c55e', fontSize: '0.9rem' }}>
          SLA: {hrs > 0 ? `${hrs}h ` : ''}{mins}m remaining
        </div>
        {task.dueAt && (
          <div style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)' }}>
            Due {new Date(task.dueAt).toLocaleString()}
          </div>
        )}
      </div>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', gap: '0.5rem', padding: '0.5rem 0', borderBottom: '1px solid var(--clr-border)' }}>
      <span style={{ color: 'var(--clr-text-3)', fontSize: '0.8125rem', width: 140, flexShrink: 0, paddingTop: 1 }}>{label}</span>
      <span style={{ color: 'var(--clr-text)', fontSize: '0.875rem', fontWeight: 500, flex: 1 }}>{value ?? '—'}</span>
    </div>
  );
}

// ── Component ─────────────────────────────────────────────────

export default function TaskDetailPage() {
  const { id }    = useParams<{ id: string }>();
  const navigate  = useNavigate();

  const [task, setTask]             = useState<WorkflowTask | null>(null);
  const [loading, setLoading]       = useState(true);
  const [error, setError]           = useState('');
  const [submitting, setSubmitting]       = useState(false);
  const [submitError, setSubmitError]     = useState('');
  const [actionResult, setActionResult]   = useState<TaskActionResponse | null>(null);

  // Action form state
  const [selectedAction, setSelectedAction] = useState<TaskAction | ''>('');
  const [remarks, setRemarks]               = useState('');
  const [delegateTo, setDelegateTo]         = useState('');
  const [delegateReason, setDelegateReason] = useState('');

  useEffect(() => {
    if (!id) return;
    loadTask();
  }, [id]);

  async function loadTask() {
    try {
      setLoading(true);
      setError('');
      const res = await taskApi.getById(id!);
      setTask(res.data.data);
      // Auto-start task if PENDING
      if (res.data.data.status === 'PENDING') {
        try { await taskApi.start(id!); } catch { /* ignore */ }
      }
    } catch (err: any) {
      setError(err.response?.data?.message ?? 'Failed to load task');
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedAction || !task) return;
    setSubmitError('');
    setActionResult(null);

    if (!remarks.trim() && ['REJECT','REWORK','REQUEST_INFO'].includes(selectedAction)) {
      setSubmitError('Remarks are required for this action.');
      return;
    }

    setSubmitting(true);
    try {
      if (selectedAction === 'DELEGATE') {
        if (!delegateTo.trim()) { setSubmitError('Please enter a user ID to delegate to.'); setSubmitting(false); return; }
        await taskApi.delegate(task.id, { delegateToUserId: delegateTo, reason: delegateReason || remarks });
        setActionResult({ taskId: task.id, action: 'DELEGATE' as TaskAction, applicationStatus: '', nextStep: null });
      } else {
        const res = await taskApi.action(task.id, { action: selectedAction as TaskAction, remarks });
        setActionResult(res.data.data);
      }
      // Redirect after short pause so the user sees the result
      setTimeout(() => navigate('/tasks'), 2800);
    } catch (err: any) {
      setSubmitError(err.response?.data?.message ?? 'Failed to submit action');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return (
    <div className="page-container" style={{ textAlign: 'center', paddingTop: '6rem' }}>
      <div className="spinner" style={{ width: 40, height: 40, margin: '0 auto 1rem' }} />
      <p style={{ color: 'var(--clr-text-3)' }}>Loading task…</p>
    </div>
  );

  if (error || !task) return (
    <div className="page-container">
      <button onClick={() => navigate('/tasks')} className="btn btn-ghost" style={{ marginBottom: '1.5rem' }}>
        ← Back to Queue
      </button>
      <div className="alert alert-error">{error || 'Task not found'}</div>
    </div>
  );

  const isActionable = ['PENDING', 'ACTIVE', 'IN_PROGRESS', 'ESCALATED'].includes(task.status);
  const availableActions = (task.availableActions ?? []).filter(a => a !== 'REASSIGN');
  const app = (task as any).application;

  return (
    <div className="page-container" style={{ maxWidth: 960 }}>
      {/* Back */}
      <button onClick={() => navigate('/tasks')} className="btn btn-ghost" style={{ marginBottom: '1.5rem', gap: 6 }}>
        ← Back to Queue
      </button>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 380px', gap: '1.5rem', alignItems: 'start' }}>

        {/* Left: Application Details */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

          {/* Step Header */}
          <div className="card" style={{ padding: '1.5rem', borderTop: `3px solid ${task.isSlaBreached ? '#ef4444' : 'var(--clr-primary)'}` }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem' }}>
              <div style={{ width: 48, height: 48, borderRadius: '50%', background: 'rgba(79,114,250,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.5rem', flexShrink: 0 }}>
                {task.stepType === 'REVIEW' ? '🔍' : task.stepType === 'APPROVAL' ? '✅' : '📋'}
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>{task.stepName}</h2>
                <span style={{ fontSize: '0.8rem', color: 'var(--clr-text-3)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  {task.stepType.replace('_', ' ')}
                </span>
              </div>
            </div>
            <SlaTimer task={task} />
          </div>

          {/* Application Summary */}
          {app && (
            <div className="card" style={{ padding: '1.5rem' }}>
              <div style={{ fontWeight: 700, fontSize: '0.8125rem', color: 'var(--clr-text-3)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '0.75rem' }}>
                Application Summary
              </div>
              <InfoRow label="Application No." value={
                <span style={{ fontFamily: 'monospace', color: 'var(--clr-primary)', fontWeight: 700 }}>
                  {app.applicationNo}
                </span>
              } />
              <InfoRow label="COO Type"    value={COO_TYPE_LABEL[app.cooType] ?? app.cooType} />
              <InfoRow label="Status"      value={app.status} />
              <InfoRow label="Organisation" value={app.organization?.legalName} />
              <InfoRow label="UEN"          value={app.organization?.uen} />
              <InfoRow label="Membership"   value={app.membership?.memberNo} />
              <InfoRow label="Priority"     value={app.priority} />
              <InfoRow label="Submitted"    value={app.submittedAt ? new Date(app.submittedAt).toLocaleString() : '—'} />

              <button
                onClick={() => navigate(`/applications/${app.id}`)}
                className="btn btn-ghost"
                style={{ marginTop: '1rem', fontSize: '0.875rem', width: '100%' }}
              >
                View Full Application →
              </button>
            </div>
          )}

          {/* Documents */}
          {app?.documents?.length > 0 && (
            <div className="card" style={{ padding: '1.5rem' }}>
              <div style={{ fontWeight: 700, fontSize: '0.8125rem', color: 'var(--clr-text-3)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '0.75rem' }}>
                Supporting Documents ({app.documents.length})
              </div>
              {app.documents.map((doc: any) => (
                <div key={doc.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 0', borderBottom: '1px solid var(--clr-border)' }}>
                  <span>📄</span>
                  <span style={{ flex: 1, fontSize: '0.875rem', color: 'var(--clr-text)' }}>{doc.fileName}</span>
                  <span style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)', background: 'rgba(79,114,250,0.1)', padding: '2px 6px', borderRadius: 4 }}>{doc.docType}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Action Panel */}
        <div style={{ position: 'sticky', top: '1rem' }}>
          <div className="card" style={{ padding: '1.5rem' }}>
            <h3 style={{ margin: '0 0 1.25rem', fontSize: '1rem', fontWeight: 700 }}>
              {isActionable ? '⚡ Take Action' : '✅ Task Completed'}
            </h3>

            {!isActionable && (
              <div style={{ textAlign: 'center', padding: '1rem', color: 'var(--clr-text-3)', fontSize: '0.9rem' }}>
                <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>✅</div>
                This task has been <strong style={{ color: 'var(--clr-text)' }}>{task.action ?? task.status}</strong>
                {(task as any).assigneeInfo
                  ? <div style={{ fontSize: '0.8rem', marginTop: '0.35rem' }}>by <strong>{(task as any).assigneeInfo.name}</strong> · {(task as any).assigneeInfo.role}</div>
                  : task.completedBy && <div style={{ fontSize: '0.8rem', marginTop: '0.35rem' }}>by {task.completedBy.slice(0,8)}…</div>
                }
                {task.completedAt && <div style={{ fontSize: '0.8rem' }}>{new Date(task.completedAt).toLocaleString()}</div>}
                {task.remarks && (
                  <div style={{ marginTop: '0.75rem', background: 'var(--clr-surface-2)', borderRadius: 8, padding: '0.75rem', textAlign: 'left', fontSize: '0.8125rem' }}>
                    <strong>Remarks:</strong> {task.remarks}
                  </div>
                )}
              </div>
            )}

            {isActionable && (
              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>

                {/* Action selector */}
                <div>
                  <label style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--clr-text-3)', marginBottom: '0.5rem', display: 'block' }}>
                    Select Action *
                  </label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {availableActions.map(action => {
                      const m = ACTION_META[action];
                      if (!m) return null;
                      const isSelected = selectedAction === action;
                      return (
                        <label
                          key={action}
                          style={{
                            display: 'flex', alignItems: 'center', gap: '0.75rem',
                            padding: '0.65rem 0.875rem', borderRadius: 8, cursor: 'pointer',
                            background: isSelected ? m.bg : 'transparent',
                            border: `1px solid ${isSelected ? m.border : 'var(--clr-border)'}`,
                            transition: 'all 0.15s',
                          }}
                        >
                          <input
                            type="radio"
                            name="action"
                            value={action}
                            checked={isSelected}
                            onChange={() => setSelectedAction(action as TaskAction)}
                            style={{ accentColor: m.color }}
                          />
                          <span style={{ fontSize: '1rem' }}>{m.icon}</span>
                          <span style={{ fontWeight: 600, color: isSelected ? m.color : 'var(--clr-text)', fontSize: '0.9rem' }}>{m.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Delegate fields */}
                {selectedAction === 'DELEGATE' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', padding: '0.875rem', background: 'rgba(168,85,247,0.05)', borderRadius: 8, border: '1px solid rgba(168,85,247,0.2)' }}>
                    <div>
                      <label className="form-label">Delegate to User ID *</label>
                      <input
                        type="text"
                        className="form-input"
                        value={delegateTo}
                        onChange={e => setDelegateTo(e.target.value)}
                        placeholder="Enter user UUID"
                      />
                    </div>
                    <div>
                      <label className="form-label">Reason for delegation</label>
                      <input
                        type="text"
                        className="form-input"
                        value={delegateReason}
                        onChange={e => setDelegateReason(e.target.value)}
                        placeholder="e.g. Out of office"
                      />
                    </div>
                  </div>
                )}

                {/* Remarks */}
                <div>
                  <label className="form-label">
                    Remarks {['REJECT','REWORK','REQUEST_INFO'].includes(selectedAction) ? '*' : '(optional)'}
                  </label>
                  <textarea
                    className="form-input"
                    value={remarks}
                    onChange={e => setRemarks(e.target.value)}
                    rows={4}
                    placeholder={
                      selectedAction === 'APPROVE'      ? 'Any notes for this approval…' :
                      selectedAction === 'REJECT'       ? 'Reason for rejection (required)…' :
                      selectedAction === 'REWORK'       ? 'What needs to be corrected…' :
                      selectedAction === 'REQUEST_INFO' ? 'Specify what additional information is needed…' :
                      'Add remarks…'
                    }
                    style={{ resize: 'vertical', minHeight: 90 }}
                  />
                </div>

                {/* Submit feedback */}
                {submitError && <div className="alert alert-error" style={{ fontSize: '0.85rem' }}>{submitError}</div>}

                {/* Action result — spec-aligned next-step card */}
                {actionResult && (
                  <div style={{ background: 'rgba(34,197,94,0.07)', border: '1px solid rgba(34,197,94,0.3)', borderRadius: 8, padding: '1rem' }}>
                    <div style={{ fontWeight: 700, color: '#22c55e', marginBottom: '0.4rem' }}>
                      ✅ {ACTION_META[actionResult.action]?.label ?? actionResult.action} submitted
                    </div>
                    {actionResult.applicationStatus && (
                      <div style={{ fontSize: '0.8rem', color: 'var(--clr-text-3)', marginBottom: '0.3rem' }}>
                        Application status → <strong style={{ color: 'var(--clr-text)' }}>{actionResult.applicationStatus}</strong>
                      </div>
                    )}
                    {actionResult.nextStep && (
                      <div style={{ fontSize: '0.8rem', color: 'var(--clr-text-2)', background: 'rgba(255,255,255,0.04)', borderRadius: 6, padding: '0.5rem 0.75rem', marginTop: '0.5rem' }}>
                        <div style={{ fontWeight: 600, marginBottom: '0.2rem' }}>Next step: {actionResult.nextStep.stepName}</div>
                        {actionResult.nextStep.assignedTo && <div>Assigned to: {actionResult.nextStep.assignedTo}</div>}
                        {actionResult.nextStep.dueAt && <div>Due: {new Date(actionResult.nextStep.dueAt).toLocaleString()}</div>}
                      </div>
                    )}
                    <div style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)', marginTop: '0.5rem' }}>Redirecting to queue…</div>
                  </div>
                )}

                {/* Submit */}
                <button
                  type="submit"
                  disabled={!selectedAction || submitting}
                  className="btn btn-primary"
                  style={{
                    background: selectedAction ? ACTION_META[selectedAction]?.color : undefined,
                    opacity: !selectedAction ? 0.5 : 1,
                    fontWeight: 700,
                  }}
                >
                  {submitting ? 'Submitting…' : selectedAction ? `${ACTION_META[selectedAction]?.icon} ${ACTION_META[selectedAction]?.label}` : 'Select an action'}
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/tasks')}
                  className="btn btn-ghost"
                  style={{ fontSize: '0.875rem' }}
                >
                  Cancel
                </button>
              </form>
            )}
          </div>

          {/* Task meta */}
          <div className="card" style={{ padding: '1rem 1.25rem', marginTop: '0.75rem' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)', lineHeight: 2 }}>
              <div><strong>Task ID:</strong> <span style={{ fontFamily: 'monospace' }}>{task.id.slice(0,8)}…</span></div>
              <div><strong>Step:</strong> {task.stepKey}</div>
              <div><strong>Status:</strong> {task.status}</div>
              <div><strong>Created:</strong> {new Date(task.createdAt).toLocaleString()}</div>
              {(task as any).assigneeInfo
                ? <div><strong>Assigned To:</strong> {(task as any).assigneeInfo.name} <span style={{ color: 'var(--clr-primary)', fontStyle: 'italic' }}>({(task as any).assigneeInfo.role})</span></div>
                : task.assigneeId
                  ? <div><strong>Assigned To:</strong> {task.assigneeId.slice(0,8)}…</div>
                  : null
              }
              {task.roleIds.length > 0 && (
                <div><strong>Roles:</strong> {task.roleIds.join(', ')}</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
