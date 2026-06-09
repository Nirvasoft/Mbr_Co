import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { formTemplateApi, FormTemplate, FormStatus, CooType } from '../../api/application.api';

const STATUS_STYLES: Record<FormStatus, { label: string; color: string; bg: string }> = {
  DRAFT:      { label: 'Draft',      color: '#f59e0b', bg: 'rgba(245,158,11,0.1)'  },
  PUBLISHED:  { label: 'Published',  color: '#10d9a0', bg: 'rgba(16,217,160,0.1)'  },
  DEPRECATED: { label: 'Deprecated', color: '#64748b', bg: 'rgba(100,116,139,0.1)' },
};

export default function FormTemplatesAdminPage() {
  const navigate = useNavigate();
  const [templates, setTemplates] = useState<FormTemplate[]>([]);
  const [total, setTotal]         = useState(0);
  const [loading, setLoading]     = useState(true);
  const [statusFilter, setStatus] = useState('');
  const [cooTypeFilter, setCooType] = useState('');
  const [page, setPage]           = useState(1);

  const load = () => {
    setLoading(true);
    formTemplateApi.list({
      page, limit: 20,
      ...(statusFilter  ? { status: statusFilter }   : {}),
      ...(cooTypeFilter ? { cooType: cooTypeFilter } : {}),
    }).then(r => {
      setTemplates(r.data.data ?? []);
      setTotal(r.data.meta?.total ?? 0);
    }).finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [page, statusFilter, cooTypeFilter]);

  const handlePublish = async (t: FormTemplate, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm(`Publish "${t.name}"?`)) return;
    await formTemplateApi.publish(t.id, {});
    load();
  };

  const handleDeprecate = async (t: FormTemplate, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm(`Deprecate "${t.name}"? It will no longer be available to applicants.`)) return;
    await formTemplateApi.deprecate(t.id);
    load();
  };

  return (
    <div className="page-container">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: '0 0 0.25rem' }}>Form Templates</h1>
          <p style={{ color: 'var(--clr-text-3)', margin: 0, fontSize: '0.875rem' }}>
            Manage COO form templates — {total} total
          </p>
        </div>
        <button className="btn btn-primary" id="new-form-template-btn"
          onClick={() => navigate('/admin/form-builder/new')}
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          + New Template
        </button>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
        <select value={statusFilter} onChange={e => { setStatus(e.target.value); setPage(1); }}
          style={{ padding: '0.55rem 0.75rem', background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 8, color: 'var(--clr-text)', fontSize: '0.875rem' }}>
          <option value="">All Statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="PUBLISHED">Published</option>
          <option value="DEPRECATED">Deprecated</option>
        </select>
        <select value={cooTypeFilter} onChange={e => { setCooType(e.target.value); setPage(1); }}
          style={{ padding: '0.55rem 0.75rem', background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 8, color: 'var(--clr-text)', fontSize: '0.875rem' }}>
          <option value="">All COO Types</option>
          {['FORM_D','FORM_E','FORM_AK','RCEP_COO','NON_PREFERENTIAL','CHAMBER_CERT','BACK_TO_BACK','MOVEMENT_CERT'].map(t => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
      </div>

      {/* Grid of template cards */}
      {loading ? (
        <div style={{ padding: '4rem', textAlign: 'center', color: 'var(--clr-text-3)' }}>
          <div style={{ width: 36, height: 36, border: '3px solid rgba(79,114,250,0.2)', borderTopColor: 'var(--clr-primary)', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 1rem' }} />
          Loading templates…
        </div>
      ) : templates.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '5rem 2rem' }}>
          <div style={{ fontSize: '3.5rem', marginBottom: '1rem' }}>📋</div>
          <div style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.5rem' }}>No templates yet</div>
          <div style={{ color: 'var(--clr-text-3)', fontSize: '0.875rem', marginBottom: '1.5rem' }}>
            Create your first COO form template to get started
          </div>
          <button className="btn btn-primary" onClick={() => navigate('/admin/form-builder/new')}>
            + Create Template
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1rem' }}>
          {templates.map(t => {
            const sc = STATUS_STYLES[t.status] ?? STATUS_STYLES.DRAFT;
            return (
              <div key={t.id} className="card" style={{ padding: '1.25rem', cursor: 'pointer', transition: 'all 0.2s', position: 'relative' }}
                onClick={() => navigate(`/admin/form-builder/${t.id}`)}
                onMouseOver={e => (e.currentTarget.style.transform = 'translateY(-2px)')}
                onMouseOut={e => (e.currentTarget.style.transform = 'none')}>
                {/* Header row */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
                  <div>
                    <div style={{ fontFamily: 'monospace', fontSize: '0.7rem', fontWeight: 700, color: 'var(--clr-primary)', marginBottom: '0.2rem' }}>
                      {t.code} · v{t.version}
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '0.95rem', lineHeight: 1.3 }}>{t.name}</div>
                  </div>
                  <span style={{ padding: '0.25rem 0.6rem', borderRadius: 20, fontSize: '0.68rem', fontWeight: 700, background: sc.bg, color: sc.color, whiteSpace: 'nowrap', marginLeft: '0.5rem' }}>
                    {sc.label}
                  </span>
                </div>

                {/* COO type badge */}
                <div style={{ marginBottom: '0.75rem' }}>
                  <span style={{ padding: '0.2rem 0.6rem', borderRadius: 6, fontSize: '0.68rem', fontWeight: 700, background: 'rgba(79,114,250,0.1)', color: 'var(--clr-primary)' }}>
                    {t.cooType}
                  </span>
                  {t.isDefault && (
                    <span style={{ marginLeft: '0.4rem', padding: '0.2rem 0.5rem', borderRadius: 6, fontSize: '0.65rem', fontWeight: 700, background: 'rgba(16,217,160,0.1)', color: '#10d9a0' }}>
                      DEFAULT
                    </span>
                  )}
                </div>

                {/* Stats */}
                <div style={{ display: 'flex', gap: '1rem', fontSize: '0.75rem', color: 'var(--clr-text-3)', marginBottom: '1rem' }}>
                  <span>{t.fieldCount ?? 0} fields</span>
                  {t.publishedAt && <span>Published {new Date(t.publishedAt).toLocaleDateString()}</span>}
                </div>

                {/* Action buttons */}
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  <button className="btn btn-ghost" style={{ fontSize: '0.75rem', padding: '0.3rem 0.75rem' }}
                    onClick={e => { e.stopPropagation(); navigate(`/admin/form-builder/${t.id}`); }}>
                    ✏️ Edit
                  </button>
                  {t.status === 'DRAFT' && (
                    <button className="btn btn-primary" style={{ fontSize: '0.75rem', padding: '0.3rem 0.75rem' }}
                      onClick={e => handlePublish(t, e)}>
                      🚀 Publish
                    </button>
                  )}
                  {t.status === 'PUBLISHED' && (
                    <button className="btn btn-ghost" style={{ fontSize: '0.75rem', padding: '0.3rem 0.75rem', color: '#64748b' }}
                      onClick={e => handleDeprecate(t, e)}>
                      Deprecate
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {total > 20 && (
        <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem', marginTop: '1.5rem' }}>
          <button className="btn btn-ghost" disabled={page === 1} onClick={() => setPage(p => p - 1)}>← Prev</button>
          <span style={{ display: 'flex', alignItems: 'center', fontSize: '0.875rem', color: 'var(--clr-text-3)', padding: '0 0.75rem' }}>
            Page {page} of {Math.ceil(total / 20)}
          </span>
          <button className="btn btn-ghost" disabled={page * 20 >= total} onClick={() => setPage(p => p + 1)}>Next →</button>
        </div>
      )}
    </div>
  );
}
