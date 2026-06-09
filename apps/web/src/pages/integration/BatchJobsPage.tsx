import React, { useEffect, useState, useCallback } from 'react';
import { integrationApi, BatchJob } from '../../api/integration.api';

// ─── Job type meta ────────────────────────────────────────────
const JOB_META: Record<string, { icon: string; label: string; requiresFile: boolean; description: string }> = {
  IMPORT_APPLICATIONS: { icon: '📥', label: 'Import Applications', requiresFile: true, description: 'Bulk import COO applications from CSV/XML file.' },
  EXPORT_CERTIFICATES: { icon: '📤', label: 'Export Certificates', requiresFile: false, description: 'Export issued certificates as ISO 17715-compliant XML.' },
  IMPORT_HS_CODES:     { icon: '📋', label: 'Import HS Codes', requiresFile: true, description: 'Update the HS code database from a CSV file.' },
  EXPORT_REPORT:       { icon: '📊', label: 'Export Report', requiresFile: false, description: 'Generate and export a full data report.' },
};

// ─── Status badge ─────────────────────────────────────────────
function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { bg: string; color: string; label: string }> = {
    QUEUED:    { bg: '#f59e0b22', color: '#f59e0b', label: '⏳ Queued' },
    RUNNING:   { bg: '#4f72fa22', color: '#4f72fa', label: '▶ Running' },
    COMPLETED: { bg: '#22c55e22', color: '#22c55e', label: '✓ Completed' },
    FAILED:    { bg: '#ef444422', color: '#ef4444', label: '✕ Failed' },
    CANCELLED: { bg: '#6b728022', color: '#6b7280', label: '⊘ Cancelled' },
  };
  const s = map[status] ?? { bg: '#6b728022', color: '#6b7280', label: status };
  return <span style={{ fontSize: 12, fontWeight: 700, padding: '3px 10px', borderRadius: 20, background: s.bg, color: s.color }}>{s.label}</span>;
}

// ─── Progress bar ─────────────────────────────────────────────
function ProgressBar({ job }: { job: BatchJob }) {
  if (!job.totalRecords || job.totalRecords === 0) return null;
  const pct = Math.round((job.processed / job.totalRecords) * 100);
  const successPct = Math.round((job.succeeded / job.totalRecords) * 100);
  const failPct    = Math.round((job.failed    / job.totalRecords) * 100);
  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--clr-text-3)', marginBottom: 4 }}>
        <span>{pct}% processed ({job.processed.toLocaleString()} / {job.totalRecords.toLocaleString()})</span>
        <span style={{ color: '#22c55e' }}>✓ {job.succeeded.toLocaleString()}</span>
        {job.failed > 0 && <span style={{ color: '#ef4444' }}>✕ {job.failed.toLocaleString()}</span>}
      </div>
      <div style={{ height: 6, background: 'var(--clr-border)', borderRadius: 3, overflow: 'hidden', display: 'flex' }}>
        <div style={{ width: `${successPct}%`, background: '#22c55e', transition: 'width 0.5s' }} />
        <div style={{ width: `${failPct}%`, background: '#ef4444', transition: 'width 0.5s' }} />
      </div>
    </div>
  );
}

function fmtDate(iso?: string) {
  return iso ? new Date(iso).toLocaleString() : '—';
}
function fmtDuration(start?: string, end?: string) {
  if (!start || !end) return null;
  const ms = new Date(end).getTime() - new Date(start).getTime();
  const s = Math.floor(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

// ─── Create Job Modal ─────────────────────────────────────────
interface CreateModalProps { onClose: () => void; onCreated: () => void }
function CreateJobModal({ onClose, onCreated }: CreateModalProps) {
  const [type, setType] = useState('EXPORT_CERTIFICATES');
  const [inputKey, setInputKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const meta = JOB_META[type];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true); setErr('');
    try {
      await integrationApi.createBatchJob({ type, inputKey: meta.requiresFile ? inputKey : undefined });
      onCreated();
    } catch (ex: any) { setErr(ex.response?.data?.message ?? 'Failed to create job.'); }
    finally { setSaving(false); }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999, backdropFilter: 'blur(4px)' }}>
      <form onSubmit={submit} style={{ background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 16, width: '100%', maxWidth: 480, padding: 32 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 24 }}>
          <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700 }}>New Batch Job</h2>
          <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--clr-text-3)', fontSize: 20, cursor: 'pointer' }}>✕</button>
        </div>
        {err && <div style={{ background: '#ef444422', border: '1px solid #ef4444', borderRadius: 8, padding: '10px 14px', color: '#ef4444', fontSize: 13, marginBottom: 16 }}>{err}</div>}
        <label style={lbl}>Job Type</label>
        <select value={type} onChange={e => setType(e.target.value)} style={{ ...inp, marginBottom: 8 }}>
          {Object.entries(JOB_META).map(([k, v]) => <option key={k} value={k}>{v.icon} {v.label}</option>)}
        </select>
        <p style={{ fontSize: 13, color: 'var(--clr-text-3)', marginTop: 0, marginBottom: 16 }}>{meta.description}</p>
        {meta.requiresFile && (
          <>
            <label style={lbl}>Input File Key (S3/MinIO object path)</label>
            <input value={inputKey} onChange={e => setInputKey(e.target.value)} placeholder="uploads/batch/applications_20240101.csv" style={inp} />
          </>
        )}
        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
          <button type="button" onClick={onClose} style={btnGhost}>Cancel</button>
          <button type="submit" disabled={saving} style={{ ...btnPrimary, opacity: saving ? 0.7 : 1 }}>{saving ? 'Queuing…' : 'Queue Job'}</button>
        </div>
      </form>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────
export default function BatchJobsPage() {
  const [jobs, setJobs] = useState<BatchJob[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [offset, setOffset] = useState(0);
  const LIMIT = 20;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await integrationApi.listBatchJobs(LIMIT, offset);
      setJobs(result.jobs);
      setTotal(result.total);
    } finally { setLoading(false); }
  }, [offset]);

  useEffect(() => { load(); }, [load]);

  // Auto-refresh running jobs
  useEffect(() => {
    const running = jobs.some(j => j.status === 'RUNNING' || j.status === 'QUEUED');
    if (!running) return;
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [jobs, load]);

  function showToast(msg: string) { setToast(msg); setTimeout(() => setToast(''), 3000); }

  async function handleCancel(job: BatchJob) {
    if (!confirm(`Cancel job ${job.id.slice(0, 8)}…?`)) return;
    setCancelling(job.id);
    try { await integrationApi.cancelBatchJob(job.id); showToast('Job cancelled.'); load(); }
    catch { showToast('Failed to cancel.'); }
    finally { setCancelling(null); }
  }

  const runningCount   = jobs.filter(j => j.status === 'RUNNING').length;
  const completedCount = jobs.filter(j => j.status === 'COMPLETED').length;
  const failedCount    = jobs.filter(j => j.status === 'FAILED').length;

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto', padding: '32px 24px' }}>
      {toast && (
        <div style={{ position: 'fixed', top: 24, right: 24, background: '#22c55e', color: '#fff', padding: '12px 20px', borderRadius: 10, fontWeight: 600, fontSize: 14, zIndex: 9999, boxShadow: '0 4px 20px rgba(0,0,0,0.3)' }}>
          {toast}
        </div>
      )}

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 28 }}>
        <div>
          <h1 style={{ margin: '0 0 6px', fontSize: '1.75rem', fontWeight: 800 }}>⚙️ Batch Jobs</h1>
          <p style={{ margin: 0, color: 'var(--clr-text-3)', fontSize: 14 }}>Import/export large datasets — applications, certificates, HS codes, reports.</p>
        </div>
        <button onClick={() => setShowModal(true)} style={btnPrimary}>+ New Job</button>
      </div>

      {/* KPI row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 16, marginBottom: 28 }}>
        {[
          { label: 'Running',   val: runningCount,   color: '#4f72fa', icon: '▶' },
          { label: 'Completed', val: completedCount, color: '#22c55e', icon: '✓' },
          { label: 'Failed',    val: failedCount,    color: '#ef4444', icon: '✕' },
        ].map(s => (
          <div key={s.label} style={{ background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 12, padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 14 }}>
            <span style={{ fontSize: 28, fontWeight: 800, color: s.color }}>{s.icon}</span>
            <div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: s.color }}>{s.val}</div>
              <div style={{ fontSize: 12, color: 'var(--clr-text-3)', fontWeight: 600 }}>{s.label}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Job list */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--clr-text-3)' }}>Loading…</div>
      ) : jobs.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '60px 0', border: '2px dashed var(--clr-border)', borderRadius: 16 }}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>📦</div>
          <div style={{ fontWeight: 700, marginBottom: 6 }}>No batch jobs</div>
          <div style={{ color: 'var(--clr-text-3)', fontSize: 14, marginBottom: 20 }}>Queue your first import or export job.</div>
          <button onClick={() => setShowModal(true)} style={btnPrimary}>Queue a Job</button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {jobs.map(job => {
            const meta = JOB_META[job.type];
            const duration = fmtDuration(job.startedAt, job.completedAt);
            return (
              <div key={job.id} style={{ background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 14, padding: '18px 22px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                      <span style={{ fontSize: 20 }}>{meta?.icon ?? '📦'}</span>
                      <span style={{ fontWeight: 700, fontSize: 14 }}>{meta?.label ?? job.type}</span>
                      <StatusBadge status={job.status} />
                    </div>
                    <div style={{ display: 'flex', gap: 16, fontSize: 12, color: 'var(--clr-text-3)', flexWrap: 'wrap' }}>
                      <span>ID: <code style={{ fontSize: 11 }}>{job.id.slice(0, 12)}…</code></span>
                      {job.createdAt && <span>Created: {fmtDate(job.createdAt)}</span>}
                      {job.startedAt && <span>Started: {fmtDate(job.startedAt)}</span>}
                      {duration && <span>Duration: {duration}</span>}
                      {job.outputKey && (
                        <a href={`#download-${job.id}`} style={{ color: '#4f72fa', fontWeight: 600 }}>⬇ Download output</a>
                      )}
                    </div>
                    <ProgressBar job={job} />
                    {/* Error summary */}
                    {job.errors && (job.errors as any[]).length > 0 && (
                      <details style={{ marginTop: 8 }}>
                        <summary style={{ fontSize: 12, color: '#ef4444', cursor: 'pointer', fontWeight: 600 }}>
                          {(job.errors as any[]).length} error{(job.errors as any[]).length > 1 ? 's' : ''} — click to expand
                        </summary>
                        <div style={{ marginTop: 8, maxHeight: 140, overflowY: 'auto', background: 'var(--clr-bg)', border: '1px solid var(--clr-border)', borderRadius: 8, padding: '8px 12px' }}>
                          {(job.errors as any[]).slice(0, 20).map((e: any, i: number) => (
                            <div key={i} style={{ fontSize: 12, color: '#ef4444', marginBottom: 4 }}>
                              Row {e.row}: {e.message}
                            </div>
                          ))}
                        </div>
                      </details>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                    {['QUEUED', 'RUNNING'].includes(job.status) && (
                      <button onClick={() => handleCancel(job)} disabled={cancelling === job.id} style={{ padding: '6px 14px', background: '#ef444422', color: '#ef4444', border: '1px solid #ef444444', borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                        {cancelling === job.id ? '⏳' : '⊘ Cancel'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {total > LIMIT && (
        <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginTop: 24 }}>
          <button onClick={() => setOffset(o => Math.max(0, o - LIMIT))} disabled={offset === 0} style={{ padding: '8px 18px', borderRadius: 8, border: '1px solid var(--clr-border)', background: 'transparent', color: 'var(--clr-text-2)', cursor: 'pointer', fontWeight: 600, opacity: offset === 0 ? 0.4 : 1 }}>← Prev</button>
          <span style={{ display: 'flex', alignItems: 'center', color: 'var(--clr-text-3)', fontSize: 13 }}>{offset + 1}–{Math.min(offset + LIMIT, total)} of {total}</span>
          <button onClick={() => setOffset(o => o + LIMIT)} disabled={offset + LIMIT >= total} style={{ padding: '8px 18px', borderRadius: 8, border: '1px solid var(--clr-border)', background: 'transparent', color: 'var(--clr-text-2)', cursor: 'pointer', fontWeight: 600, opacity: offset + LIMIT >= total ? 0.4 : 1 }}>Next →</button>
        </div>
      )}

      {showModal && <CreateJobModal onClose={() => setShowModal(false)} onCreated={() => { setShowModal(false); showToast('Job queued!'); load(); }} />}
    </div>
  );
}

const lbl: React.CSSProperties = { display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--clr-text-2)', marginBottom: 6 };
const inp: React.CSSProperties = { width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--clr-border)', background: 'var(--clr-bg)', color: 'var(--clr-text)', fontSize: 14, marginBottom: 16, boxSizing: 'border-box' };
const btnPrimary: React.CSSProperties = { padding: '10px 20px', background: 'linear-gradient(135deg,#4f72fa,#8b5cf6)', color: '#fff', border: 'none', borderRadius: 10, fontWeight: 700, fontSize: 14, cursor: 'pointer' };
const btnGhost: React.CSSProperties = { padding: '8px 14px', background: 'transparent', color: 'var(--clr-text-2)', border: '1px solid var(--clr-border)', borderRadius: 8, fontWeight: 600, cursor: 'pointer', fontSize: 14 };
