import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { organizationApi, Organization } from '../../api/organization.api';
import { OrgStatusBadge, RiskLevelBadge } from '../../components/org/OrgStatusBadge';
import { RiskScoreMeter } from '../../components/org/RiskScoreMeter';
import { CreateOrganizationDrawer } from './CreateOrganizationDrawer';

const COUNTRY_NAMES: Record<string, string> = {
  MM: 'Myanmar', SG: 'Singapore', TH: 'Thailand', MY: 'Malaysia',
  ID: 'Indonesia', PH: 'Philippines', VN: 'Vietnam', CN: 'China',
  US: 'USA', GB: 'UK', AU: 'Australia', JP: 'Japan',
};

export default function OrganizationListPage() {
  const navigate = useNavigate();

  const [orgs, setOrgs]           = useState<Organization[]>([]);
  const [meta, setMeta]           = useState({ total: 0, totalPages: 1, page: 1 });
  const [loading, setLoading]     = useState(false);
  const [showCreate, setShowCreate] = useState(false);

  const [filters, setFilters] = useState({
    search: '', status: '', riskLevel: '',
    page: 1, limit: 20, sortBy: 'createdAt', order: 'desc',
  });

  const fetchOrgs = useCallback(async () => {
    setLoading(true);
    try {
      const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== ''));
      const res = await organizationApi.list(params);
      setOrgs(res.data.data || []);
      setMeta(res.data.meta);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => { fetchOrgs(); }, [fetchOrgs]);

  const handleFilterChange = (key: string, value: string | number) => {
    setFilters((f) => ({ ...f, [key]: value, page: 1 }));
  };

  const handleCreated = (org: Organization) => {
    setShowCreate(false);
    navigate(`/organizations/${org.id}`);
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--clr-bg)', color: 'var(--clr-text)' }}>
      {/* Header */}
      <div style={{
        padding: '2rem 2.5rem 1.5rem',
        borderBottom: '1px solid var(--clr-border)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        background: 'rgba(255,255,255,0.02)',
      }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, margin: 0, letterSpacing: '-0.03em' }}>
            Organizations
          </h1>
          <p style={{ margin: '0.25rem 0 0', color: 'var(--clr-text-3)', fontSize: '0.875rem' }}>
            {meta.total} organization{meta.total !== 1 ? 's' : ''} registered
          </p>
        </div>
        <button
          id="create-org-btn"
          onClick={() => setShowCreate(true)}
          style={{
            display: 'flex', alignItems: 'center', gap: '0.5rem',
            padding: '0.65rem 1.25rem', borderRadius: '10px',
            background: 'linear-gradient(135deg, var(--clr-primary), #6366f1)',
            color: '#fff', border: 'none', cursor: 'pointer',
            fontWeight: 600, fontSize: '0.9rem',
            boxShadow: '0 4px 16px rgba(79,114,250,0.35)',
            transition: 'transform 0.15s, box-shadow 0.15s',
          }}
          onMouseEnter={(e) => { (e.target as HTMLElement).style.transform = 'translateY(-1px)'; }}
          onMouseLeave={(e) => { (e.target as HTMLElement).style.transform = ''; }}
        >
          <span>+</span> Register Organization
        </button>
      </div>

      {/* Filters */}
      <div style={{
        padding: '1rem 2.5rem',
        display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center',
        borderBottom: '1px solid var(--clr-border)',
      }}>
        <div style={{ position: 'relative', flex: '1 1 280px' }}>
          <span style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)', fontSize: '0.9rem', pointerEvents: 'none' }}>🔍</span>
          <input
            id="org-search"
            placeholder="Search by name, UEN, registration…"
            value={filters.search}
            onChange={(e) => handleFilterChange('search', e.target.value)}
            style={{
              width: '100%', padding: '0.625rem 0.875rem 0.625rem 2.25rem',
              background: 'var(--clr-surface)', border: '1px solid var(--clr-border)',
              borderRadius: '8px', color: 'var(--clr-text)', fontSize: '0.875rem',
            }}
          />
        </div>

        {[
          { key: 'status', label: 'All Statuses', options: ['PENDING_KYC','ACTIVE','SUSPENDED','BLACKLISTED','DISSOLVED'] },
          { key: 'riskLevel', label: 'All Risk Levels', options: ['LOW','MEDIUM','HIGH','CRITICAL'] },
        ].map(({ key, label, options }) => (
          <select
            key={key}
            value={(filters as any)[key]}
            onChange={(e) => handleFilterChange(key, e.target.value)}
            style={{
              padding: '0.625rem 0.875rem', background: 'var(--clr-surface)',
              border: '1px solid var(--clr-border)', borderRadius: '8px',
              color: 'var(--clr-text)', fontSize: '0.875rem', cursor: 'pointer',
            }}
          >
            <option value="">{label}</option>
            {options.map((o) => <option key={o} value={o}>{o.replace('_', ' ')}</option>)}
          </select>
        ))}

        <select
          value={`${filters.sortBy}:${filters.order}`}
          onChange={(e) => {
            const [sortBy, order] = e.target.value.split(':');
            setFilters((f) => ({ ...f, sortBy, order, page: 1 }));
          }}
          style={{
            padding: '0.625rem 0.875rem', background: 'var(--clr-surface)',
            border: '1px solid var(--clr-border)', borderRadius: '8px',
            color: 'var(--clr-text)', fontSize: '0.875rem', cursor: 'pointer',
          }}
        >
          <option value="createdAt:desc">Newest First</option>
          <option value="createdAt:asc">Oldest First</option>
          <option value="legalName:asc">Name A→Z</option>
          <option value="riskScore:desc">Highest Risk First</option>
        </select>
      </div>

      {/* Table */}
      <div style={{ padding: '1.5rem 2.5rem' }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '4rem', color: 'var(--clr-text-3)' }}>
            <div style={{ fontSize: '2rem', marginBottom: '0.75rem' }}>⟳</div>
            Loading organizations…
          </div>
        ) : orgs.length === 0 ? (
          <div style={{
            textAlign: 'center', padding: '5rem 2rem',
            background: 'var(--clr-surface)', borderRadius: 16,
            border: '1px solid var(--clr-border)',
          }}>
            <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🏢</div>
            <h3 style={{ margin: '0 0 0.5rem', color: 'var(--clr-text)' }}>No organizations found</h3>
            <p style={{ color: 'var(--clr-text-3)', margin: '0 0 1.5rem' }}>
              {filters.search ? 'Try a different search term.' : 'Register your first organization to get started.'}
            </p>
            {!filters.search && (
              <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
                Register Organization
              </button>
            )}
          </div>
        ) : (
          <div style={{
            background: 'var(--clr-surface)', borderRadius: 16,
            border: '1px solid var(--clr-border)', overflow: 'hidden',
          }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--clr-border)' }}>
                  {['Organization', 'Country', 'Status', 'Risk', 'KYC', 'Registered'].map((h) => (
                    <th key={h} style={{
                      padding: '0.875rem 1rem', textAlign: 'left',
                      fontSize: '0.75rem', fontWeight: 600, color: 'var(--clr-text-3)',
                      textTransform: 'uppercase', letterSpacing: '0.05em',
                      background: 'rgba(255,255,255,0.02)',
                    }}>{h}</th>
                  ))}
                  <th style={{ padding: '0.875rem 1rem', background: 'rgba(255,255,255,0.02)' }} />
                </tr>
              </thead>
              <tbody>
                {orgs.map((org, idx) => {
                  const kyc = org.kycRecords?.[0];
                  return (
                    <tr
                      key={org.id}
                      id={`org-row-${org.id}`}
                      style={{
                        borderBottom: idx < orgs.length - 1 ? '1px solid var(--clr-border)' : 'none',
                        cursor: 'pointer',
                        transition: 'background 0.15s',
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.03)')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = '')}
                      onClick={() => navigate(`/organizations/${org.id}`)}
                    >
                      <td style={{ padding: '1rem' }}>
                        <div style={{ fontWeight: 600, color: 'var(--clr-text)' }}>{org.legalName}</div>
                        {org.tradeName && <div style={{ fontSize: '0.8rem', color: 'var(--clr-text-3)' }}>{org.tradeName}</div>}
                        {org.uen && <div style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)', fontFamily: 'monospace' }}>UEN: {org.uen}</div>}
                      </td>
                      <td style={{ padding: '1rem', fontSize: '0.875rem', color: 'var(--clr-text-2)' }}>
                        {COUNTRY_NAMES[org.countryCode] || org.countryCode}
                      </td>
                      <td style={{ padding: '1rem' }}>
                        <OrgStatusBadge status={org.status} size="sm" />
                      </td>
                      <td style={{ padding: '1rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <RiskLevelBadge level={org.riskLevel} />
                          {org.riskScore !== undefined && (
                            <span style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)' }}>
                              {Math.round(org.riskScore)}
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: '1rem' }}>
                        {kyc ? (
                          <span style={{
                            fontSize: '0.75rem', fontWeight: 600,
                            color: kyc.status === 'APPROVED' ? '#10d9a0' : kyc.status === 'REJECTED' ? '#ef4444' : '#f59e0b',
                          }}>
                            {kyc.status.replace('_', ' ')}
                          </span>
                        ) : (
                          <span style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)' }}>—</span>
                        )}
                      </td>
                      <td style={{ padding: '1rem', fontSize: '0.8rem', color: 'var(--clr-text-3)' }}>
                        {new Date(org.createdAt).toLocaleDateString()}
                      </td>
                      <td style={{ padding: '1rem' }}>
                        <button
                          className="btn btn-ghost"
                          style={{ fontSize: '0.8rem', padding: '0.35rem 0.75rem' }}
                          onClick={(e) => { e.stopPropagation(); navigate(`/organizations/${org.id}`); }}
                        >
                          View →
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {meta.totalPages > 1 && (
          <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem', marginTop: '1.5rem' }}>
            <button
              className="btn btn-ghost"
              disabled={filters.page <= 1}
              onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}
            >
              ← Prev
            </button>
            <span style={{ padding: '0.5rem 1rem', color: 'var(--clr-text-2)', fontSize: '0.875rem' }}>
              Page {filters.page} of {meta.totalPages}
            </span>
            <button
              className="btn btn-ghost"
              disabled={filters.page >= meta.totalPages}
              onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}
            >
              Next →
            </button>
          </div>
        )}
      </div>

      {/* Create Drawer */}
      {showCreate && (
        <CreateOrganizationDrawer
          onClose={() => setShowCreate(false)}
          onCreated={handleCreated}
        />
      )}
    </div>
  );
}
