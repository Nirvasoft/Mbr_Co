import React, { useState, useCallback } from 'react';
import { rulesApi, HsCodeSearchResult } from '../../api/rules.api';

const AGREEMENTS = ['ASEAN_ATIGA', 'RCEP', 'CSFTA', 'EUSFTA', 'USSFTA'];
const CRITERIA_COLOR: Record<string, string> = { WO: '#22c55e', CTC: '#4f72fa', RVC: '#f97316' };

function CriteriaBadge({ criterion }: { criterion: string }) {
  const color = CRITERIA_COLOR[criterion] ?? '#6b7280';
  return (
    <span style={{
      background: `${color}20`, color, border: `1px solid ${color}50`,
      padding: '1px 7px', borderRadius: 12, fontSize: '0.7rem', fontWeight: 700,
    }}>
      {criterion}
    </span>
  );
}

export default function HsCodeLookupPage() {
  const [query,      setQuery]      = useState('');
  const [chapter,   setChapter]    = useState('');
  const [agreement, setAgreement]  = useState('');
  const [results,   setResults]    = useState<HsCodeSearchResult[]>([]);
  const [loading,   setLoading]    = useState(false);
  const [error,     setError]      = useState('');
  const [searched,  setSearched]   = useState(false);

  const handleSearch = useCallback(async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!query && !chapter) return;
    setError('');
    setLoading(true);
    setSearched(true);
    try {
      const res = await rulesApi.searchHsCodes({
        q:              query   || undefined,
        chapter:        chapter || undefined,
        tradeAgreement: agreement || undefined,
        limit:          50,
      });
      setResults(res.data.data);
    } catch (err: any) {
      setError(err.response?.data?.message ?? 'Search failed');
    } finally {
      setLoading(false);
    }
  }, [query, chapter, agreement]);

  return (
    <div className="page-container" style={{ maxWidth: 1100 }}>
      {/* Header */}
      <div style={{ marginBottom: '2rem' }}>
        <h1 style={{ margin: '0 0 0.4rem', fontSize: '1.75rem', fontWeight: 900 }}>
          📋 HS Code Lookup
        </h1>
        <p style={{ margin: 0, color: 'var(--clr-text-3)', fontSize: '0.9375rem' }}>
          Search HS codes and view applicable origin criteria per trade agreement
        </p>
      </div>

      {/* Search form */}
      <div className="card" style={{ padding: '1.25rem 1.5rem', marginBottom: '1.5rem' }}>
        <form onSubmit={handleSearch}>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div style={{ flex: '2 1 200px' }}>
              <label className="form-label">Search HS Code or Description</label>
              <input
                id="hs-search-input"
                className="form-input"
                placeholder="e.g. 6110, cotton, sweater…"
                value={query}
                onChange={e => setQuery(e.target.value)}
              />
            </div>
            <div style={{ flex: '1 1 100px' }}>
              <label className="form-label">Chapter</label>
              <input
                className="form-input"
                placeholder="e.g. 61"
                maxLength={2}
                value={chapter}
                onChange={e => setChapter(e.target.value)}
              />
            </div>
            <div style={{ flex: '1 1 150px' }}>
              <label className="form-label">Trade Agreement</label>
              <select
                className="form-input"
                value={agreement}
                onChange={e => setAgreement(e.target.value)}
              >
                <option value="">All agreements</option>
                {AGREEMENTS.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
            <button
              type="submit"
              disabled={loading || (!query && !chapter)}
              className="btn btn-primary"
              style={{ height: 42, paddingInline: '1.5rem', fontWeight: 700 }}
            >
              {loading ? 'Searching…' : '🔍 Search'}
            </button>
          </div>
        </form>
      </div>

      {error && <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{error}</div>}

      {/* Loading skeleton */}
      {loading && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="card" style={{ padding: '1rem', height: 80, background: 'var(--clr-surface-2)', animation: 'pulse 1.5s infinite' }} />
          ))}
        </div>
      )}

      {/* Results */}
      {!loading && searched && results.length === 0 && (
        <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--clr-text-3)' }}>
          <div style={{ fontSize: '2.5rem', marginBottom: '0.75rem' }}>🔍</div>
          <div style={{ fontWeight: 600 }}>No HS code rules found</div>
          <div style={{ fontSize: '0.875rem', marginTop: '0.35rem' }}>
            Try a different code or ask your admin to add rules for this HS code
          </div>
        </div>
      )}

      {!loading && results.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ fontSize: '0.8125rem', color: 'var(--clr-text-3)', marginBottom: '0.25rem' }}>
            {results.length} result{results.length !== 1 ? 's' : ''} found
          </div>

          {results.map((r, idx) => (
            <div key={idx} className="card" style={{ padding: '1.25rem 1.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '1rem', flexWrap: 'wrap' }}>
                {/* HS Code badge */}
                <div style={{ flexShrink: 0 }}>
                  <div style={{
                    background: 'rgba(79,114,250,0.12)', color: 'var(--clr-primary)',
                    fontFamily: 'monospace', fontWeight: 800, fontSize: '1rem',
                    padding: '0.4rem 0.875rem', borderRadius: 8, letterSpacing: '0.04em',
                  }}>
                    {r.hsCode ?? `Chapter ${r.hsChapter}`}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--clr-text-3)', marginTop: 4, textAlign: 'center' }}>
                    Ch. {r.hsChapter}
                  </div>
                </div>

                {/* Description */}
                <div style={{ flex: 1, minWidth: 180 }}>
                  <div style={{ fontWeight: 600, fontSize: '0.9375rem', color: 'var(--clr-text)', marginBottom: '0.5rem' }}>
                    {r.description ?? '—'}
                  </div>

                  {/* Per-agreement rule rows */}
                  {Object.entries(r.rules).length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                      {Object.entries(r.rules).map(([agreement, rule]) => (
                        <div key={agreement} style={{
                          display: 'flex', alignItems: 'flex-start', gap: '0.75rem', flexWrap: 'wrap',
                          padding: '0.5rem 0.75rem', background: 'var(--clr-surface-2)', borderRadius: 6,
                        }}>
                          <span style={{
                            background: 'rgba(168,85,247,0.12)', color: '#a855f7',
                            padding: '1px 8px', borderRadius: 12, fontSize: '0.7rem', fontWeight: 700, flexShrink: 0,
                          }}>
                            {agreement}
                          </span>
                          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', alignItems: 'center', flex: 1 }}>
                            {rule.criteria.map(c => <CriteriaBadge key={c} criterion={c} />)}
                            {rule.rvcThreshold && (
                              <span style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)' }}>
                                RVC ≥ {rule.rvcThreshold}%
                              </span>
                            )}
                            {rule.ctcLevel && (
                              <span style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)' }}>
                                CTC: {rule.ctcLevel}
                              </span>
                            )}
                          </div>
                          {rule.psrRule && (
                            <div style={{ width: '100%', fontSize: '0.75rem', color: 'var(--clr-text-3)', marginTop: 2 }}>
                              PSR: {rule.psrRule}
                            </div>
                          )}
                          <div style={{ fontSize: '0.7rem', color: 'var(--clr-text-3)', flexShrink: 0 }}>
                            From {new Date(rule.effectiveFrom).toLocaleDateString()}
                            {rule.effectiveTo && ` – ${new Date(rule.effectiveTo).toLocaleDateString()}`}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ fontSize: '0.8rem', color: 'var(--clr-text-3)' }}>No trade agreement rules configured</div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
