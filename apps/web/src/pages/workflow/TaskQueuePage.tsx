import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { taskApi, WorkflowTask } from '../../api/workflow.api';

// ── Helpers ───────────────────────────────────────────────────

const PRIORITY_META: Record<string, { label: string; color: string; bg: string }> = {
  URGENT: { label: 'Urgent',  color: '#ef4444', bg: 'rgba(239,68,68,0.12)' },
  HIGH:   { label: 'High',    color: '#f97316', bg: 'rgba(249,115,22,0.12)' },
  NORMAL: { label: 'Normal',  color: '#4f72fa', bg: 'rgba(79,114,250,0.12)' },
  LOW:    { label: 'Low',     color: 'var(--clr-text-3)', bg: 'rgba(100,116,139,0.1)' },
};

const COO_TYPE_LABEL: Record<string, string> = {
  FORM_D:          'Form D',
  FORM_E:          'Form E',
  FORM_AK:         'Form AK',
  RCEP_COO:        'RCEP COO',
  NON_PREFERENTIAL:'Non-Preferential',
  CHAMBER_CERT:    'Chamber Cert',
  BACK_TO_BACK:    'Back-to-Back',
  MOVEMENT_CERT:   'Movement Cert',
};

function slaBadge(task: WorkflowTask) {
  if (task.isSlaBreached) {
    return (
      <span style={{ background: 'rgba(239,68,68,0.15)', color: '#ef4444', padding: '2px 8px', borderRadius: 6, fontSize: '0.75rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
        🔴 SLA Breached
      </span>
    );
  }
  if (task.slaRemainingMinutes === null) return null;
  const hrs  = Math.floor(task.slaRemainingMinutes / 60);
  const mins = task.slaRemainingMinutes % 60;
  const isWarning = task.slaRemainingMinutes < 60;
  const color = isWarning ? '#f97316' : '#22c55e';
  const bg    = isWarning ? 'rgba(249,115,22,0.1)' : 'rgba(34,197,94,0.1)';
  return (
    <span style={{ background: bg, color, padding: '2px 8px', borderRadius: 6, fontSize: '0.75rem', fontWeight: 700 }}>
      ⏱ {hrs > 0 ? `${hrs}h ` : ''}{mins}m left
    </span>
  );
}

function PriorityBadge({ priority }: { priority: string }) {
  const m = PRIORITY_META[priority] ?? PRIORITY_META.NORMAL;
  return (
    <span style={{ background: m.bg, color: m.color, padding: '2px 8px', borderRadius: 6, fontSize: '0.75rem', fontWeight: 600 }}>
      {m.label}
    </span>
  );
}

function EmptyState() {
  return (
    <div style={{ textAlign: 'center', padding: '4rem 2rem' }}>
      <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>✅</div>
      <h3 style={{ color: 'var(--clr-text)', fontWeight: 700, marginBottom: '0.5rem' }}>All caught up!</h3>
      <p style={{ color: 'var(--clr-text-3)', fontSize: '0.9rem' }}>No pending tasks in your queue right now.</p>
    </div>
  );
}

// ── Component ─────────────────────────────────────────────────

export default function TaskQueuePage() {
  const navigate = useNavigate();
  const [tasks, setTasks]       = useState<WorkflowTask[]>([]);
  const [meta, setMeta]         = useState<any>(null);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState('');
  const [filters, setFilters]   = useState({ priority: '', isSlaBreached: '', stepKey: '', cooType: '', search: '', page: 1 });
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (showRefresh = false) => {
    try {
      showRefresh ? setRefreshing(true) : setLoading(true);
      setError('');
      const params: Record<string, any> = { page: filters.page, limit: 20 };
      if (filters.priority)      params.priority      = filters.priority;
      if (filters.isSlaBreached) params.isSlaBreached = filters.isSlaBreached;
      if (filters.stepKey)       params.stepKey       = filters.stepKey;
      if ((filters as any).cooType) params.cooType    = (filters as any).cooType;
      if ((filters as any).search)  params.search     = (filters as any).search;
      const res = await taskApi.myQueue(params);
      // Spec-aligned envelope: res.data.data.items
      const payload = res.data.data;
      setTasks(payload.items);
      setMeta(payload);
    } catch (err: any) {
      setError(err.response?.data?.message ?? 'Failed to load task queue');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filters]);

  useEffect(() => { load(); }, [load]);

  // Auto-refresh every 60 seconds
  useEffect(() => {
    const id = setInterval(() => load(true), 60000);
    return () => clearInterval(id);
  }, [load]);

  const breachedCount = tasks.filter(t => t.isSlaBreached).length;
  const urgentCount   = tasks.filter(t => t.priority === 'URGENT' && !t.isSlaBreached).length;

  return (
    <div className="page-container" style={{ maxWidth: 1200 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '2rem', gap: '1rem', flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, margin: 0 }}>
            📋 My Task Queue
          </h1>
          <p style={{ color: 'var(--clr-text-3)', marginTop: '0.35rem', fontSize: '0.9rem' }}>
            Review and action pending COO applications assigned to your role.
          </p>
        </div>
        <button
          onClick={() => load(true)}
          disabled={refreshing}
          className="btn btn-ghost"
          style={{ gap: 6, minWidth: 110 }}
        >
          {refreshing ? '⟳ Refreshing…' : '↻ Refresh'}
        </button>
      </div>

      {/* Stats bar */}
      {!loading && (
        <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
          {[
            { label: 'Total Tasks',     value: meta?.total ?? tasks.length, icon: '📋', color: 'var(--clr-primary)' },
            { label: 'SLA Breached',    value: breachedCount,                icon: '🔴', color: '#ef4444' },
            { label: 'Urgent',          value: urgentCount,                  icon: '🟠', color: '#f97316' },
          ].map(stat => (
            <div key={stat.label} className="card" style={{ flex: '1 1 140px', padding: '1rem 1.25rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <span style={{ fontSize: '1.5rem' }}>{stat.icon}</span>
              <div>
                <div style={{ fontSize: '1.5rem', fontWeight: 800, color: stat.color, lineHeight: 1 }}>{stat.value}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)', marginTop: 2 }}>{stat.label}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Filters */}
      <div className="card" style={{ padding: '1rem 1.25rem', marginBottom: '1.5rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--clr-text-3)', marginRight: 4 }}>Filter:</span>

        {/* Search */}
        <input
          type="text"
          placeholder="Search app no. or org…"
          value={(filters as any).search ?? ''}
          onChange={e => setFilters(prev => ({ ...prev, search: e.target.value, page: 1 }))}
          className="form-input"
          style={{ width: 180 }}
        />

        {[
          { key: 'priority', label: 'All Priorities', options: [
            { value: '', label: 'All Priorities' },
            { value: 'URGENT', label: 'Urgent' },
            { value: 'HIGH',   label: 'High' },
            { value: 'NORMAL', label: 'Normal' },
            { value: 'LOW',    label: 'Low' },
          ]},
          { key: 'isSlaBreached', label: 'SLA Status', options: [
            { value: '',     label: 'All SLA Status' },
            { value: 'true', label: 'SLA Breached' },
            { value: 'false',label: 'Within SLA' },
          ]},
          { key: 'cooType', label: 'All COO Types', options: [
            { value: '',                label: 'All COO Types' },
            { value: 'FORM_D',          label: 'Form D' },
            { value: 'FORM_E',          label: 'Form E' },
            { value: 'FORM_AK',         label: 'Form AK' },
            { value: 'RCEP_COO',        label: 'RCEP COO' },
            { value: 'NON_PREFERENTIAL',label: 'Non-Preferential' },
            { value: 'CHAMBER_CERT',    label: 'Chamber Cert' },
          ]},
        ].map(f => (
          <select
            key={f.key}
            value={(filters as any)[f.key]}
            onChange={e => setFilters(prev => ({ ...prev, [f.key]: e.target.value, page: 1 }))}
            className="form-input"
            style={{ width: 'auto', minWidth: 140 }}
          >
            {f.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        ))}

        {((filters as any).priority || (filters as any).isSlaBreached || (filters as any).cooType || (filters as any).search) && (
          <button
            onClick={() => setFilters({ priority: '', isSlaBreached: '', stepKey: '', cooType: '', search: '', page: 1 })}
            className="btn btn-ghost"
            style={{ fontSize: '0.8125rem', padding: '0.35rem 0.75rem' }}
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Error */}
      {error && (
        <div className="alert alert-error" style={{ marginBottom: '1.5rem' }}>{error}</div>
      )}

      {/* Loading skeleton */}
      {loading && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {[1,2,3].map(i => (
            <div key={i} className="card" style={{ padding: '1.25rem', background: 'var(--clr-surface-2)', animation: 'pulse 1.5s ease-in-out infinite' }}>
              <div style={{ height: 16, background: 'rgba(255,255,255,0.06)', borderRadius: 4, width: '40%', marginBottom: 12 }} />
              <div style={{ height: 12, background: 'rgba(255,255,255,0.04)', borderRadius: 4, width: '70%' }} />
            </div>
          ))}
        </div>
      )}

      {/* Task list */}
      {!loading && tasks.length === 0 && <EmptyState />}

      {!loading && tasks.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {tasks.map(task => (
            <div
              key={task.id}
              className="card"
              onClick={() => navigate(`/tasks/${task.id}`)}
              style={{
                padding: '1.25rem 1.5rem',
                cursor: 'pointer',
                transition: 'transform 0.15s, box-shadow 0.15s, border-color 0.15s',
                borderLeft: task.isSlaBreached
                  ? '3px solid #ef4444'
                  : task.priority === 'URGENT' ? '3px solid #f97316'
                  : '3px solid transparent',
              }}
              onMouseEnter={e => {
                (e.currentTarget as HTMLElement).style.transform = 'translateY(-1px)';
                (e.currentTarget as HTMLElement).style.boxShadow = '0 8px 24px rgba(0,0,0,0.3)';
              }}
              onMouseLeave={e => {
                (e.currentTarget as HTMLElement).style.transform = '';
                (e.currentTarget as HTMLElement).style.boxShadow = '';
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '1rem', flexWrap: 'wrap' }}>
                {/* Left: step icon */}
                <div style={{
                  width: 44, height: 44, borderRadius: '50%',
                  background: task.isSlaBreached ? 'rgba(239,68,68,0.15)' : 'rgba(79,114,250,0.15)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '1.25rem', flexShrink: 0,
                }}>
                  {task.stepType === 'REVIEW' ? '🔍' : task.stepType === 'APPROVAL' ? '✅' : task.stepType === 'SYSTEM_TASK' ? '⚙️' : '📋'}
                </div>

                {/* Middle: details */}
                <div style={{ flex: 1, minWidth: 200 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.35rem' }}>
                    <span style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--clr-text)' }}>{task.stepName}</span>
                    <PriorityBadge priority={task.priority} />
                  </div>
                  <div style={{ color: 'var(--clr-text-3)', fontSize: '0.875rem', display: 'flex', gap: '0.5rem 1rem', flexWrap: 'wrap' }}>
                    {task.applicationNo && (
                      <span style={{ fontFamily: 'monospace', color: 'var(--clr-primary)', fontWeight: 600 }}>
                        {task.applicationNo}
                      </span>
                    )}
                    {task.cooType && <span>{COO_TYPE_LABEL[task.cooType] ?? task.cooType}</span>}
                    {task.orgName && <span>🏢 {task.orgName}</span>}
                    {task.assignedAt && (
                      <span style={{ color: 'var(--clr-text-3)', fontSize: '0.8rem' }}>
                        Assigned {new Date(task.assignedAt).toLocaleString()}
                      </span>
                    )}
                  </div>
                  {task.roleIds.length > 0 && (
                    <div style={{ marginTop: '0.35rem', display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                      {task.roleIds.map(r => (
                        <span key={r} style={{ background: 'rgba(79,114,250,0.1)', color: 'var(--clr-primary)', padding: '1px 6px', borderRadius: 4, fontSize: '0.7rem', fontWeight: 600 }}>
                          {r}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Right: SLA + arrow */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.35rem', flexShrink: 0 }}>
                  {slaBadge(task)}
                  {task.dueAt && (
                    <span style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)' }}>
                      Due: {new Date(task.dueAt).toLocaleString()}
                    </span>
                  )}
                  <span style={{ color: 'var(--clr-text-3)', fontSize: '1rem', marginTop: 4 }}>→</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {meta && meta.totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.75rem', marginTop: '2rem' }}>
          <button
            className="btn btn-ghost"
            disabled={filters.page <= 1}
            onClick={() => setFilters(f => ({ ...f, page: f.page - 1 }))}
            style={{ padding: '0.5rem 1rem' }}
          >
            ← Prev
          </button>
          <span style={{ color: 'var(--clr-text-3)', fontSize: '0.875rem' }}>
            Page {filters.page} of {meta.totalPages}
          </span>
          <button
            className="btn btn-ghost"
            disabled={filters.page >= meta.totalPages}
            onClick={() => setFilters(f => ({ ...f, page: f.page + 1 }))}
            style={{ padding: '0.5rem 1rem' }}
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
