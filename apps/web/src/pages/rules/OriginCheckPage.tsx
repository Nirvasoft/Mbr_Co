import React, { useState } from 'react';
import { rulesApi, EvaluateOriginRequest, GoodsItem, OriginEvalResult, ItemResult } from '../../api/rules.api';

// ── Trade agreement options ─────────────────────────────────────
const AGREEMENTS = [
  { value: 'ASEAN_ATIGA', label: 'ASEAN – ATIGA' },
  { value: 'RCEP',        label: 'RCEP' },
  { value: 'CSFTA',       label: 'SG-China FTA (CSFTA)' },
  { value: 'EUSFTA',      label: 'SG-EU FTA' },
  { value: 'USSFTA',      label: 'SG-US FTA' },
  { value: 'NON_PREF',    label: 'Non-Preferential' },
];

const COUNTRIES = [
  { value: 'SG', label: 'Singapore' },
  { value: 'MY', label: 'Malaysia' },
  { value: 'TH', label: 'Thailand' },
  { value: 'ID', label: 'Indonesia' },
  { value: 'PH', label: 'Philippines' },
  { value: 'VN', label: 'Vietnam' },
  { value: 'CN', label: 'China' },
  { value: 'JP', label: 'Japan' },
  { value: 'KR', label: 'South Korea' },
  { value: 'AU', label: 'Australia' },
  { value: 'NZ', label: 'New Zealand' },
  { value: 'IN', label: 'India' },
  { value: 'US', label: 'United States' },
];

const EMPTY_ITEM = (): GoodsItem => ({
  itemNo: 1, hsCode: '', description: '', fobValue: 0,
  currency: 'USD', nonOriginMaterials: 0,
  isWhollyObtained: false, ctcApplicable: false,
});

// ── Status colours ──────────────────────────────────────────────
const STATUS_COLOR: Record<string, string> = {
  PASS:    '#22c55e', FAIL: '#ef4444', PARTIAL: '#f97316',
  NO_RULE: '#a855f7', ERROR: '#6b7280',
};
const STATUS_BG: Record<string, string> = {
  PASS:    'rgba(34,197,94,0.1)', FAIL: 'rgba(239,68,68,0.1)',
  PARTIAL: 'rgba(249,115,22,0.1)', NO_RULE: 'rgba(168,85,247,0.1)',
  ERROR:   'rgba(107,114,128,0.1)',
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span style={{
      background: STATUS_BG[status] ?? 'rgba(107,114,128,0.1)',
      color:      STATUS_COLOR[status] ?? '#6b7280',
      border:     `1px solid ${STATUS_COLOR[status] ?? '#6b7280'}50`,
      padding:    '3px 10px', borderRadius: 20,
      fontWeight: 700, fontSize: '0.78rem', letterSpacing: '0.04em',
    }}>
      {status}
    </span>
  );
}

function RvcBar({ pct, required }: { pct: number; required: number }) {
  const capped = Math.min(pct, 100);
  const color  = pct >= required ? '#22c55e' : '#ef4444';
  return (
    <div style={{ marginTop: '0.5rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--clr-text-3)', marginBottom: 4 }}>
        <span>RVC: <strong style={{ color }}>{pct.toFixed(1)}%</strong></span>
        <span>Required: {required}%</span>
      </div>
      <div style={{ height: 8, borderRadius: 4, background: 'var(--clr-surface-2)', position: 'relative', overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${capped}%`, background: color, borderRadius: 4, transition: 'width 0.6s ease' }} />
        {/* Required threshold marker */}
        <div style={{ position: 'absolute', top: 0, left: `${required}%`, width: 2, height: '100%', background: '#94a3b8' }} />
      </div>
    </div>
  );
}

function ItemResultCard({ item, idx }: { item: ItemResult; idx: number }) {
  const [open, setOpen] = useState(false);
  const wo  = item.criteria.whollyObtained;
  const ctc = item.criteria.ctc;
  const rvc = item.criteria.rvc;
  const rvcDetail = rvc.detail as any;

  return (
    <div style={{ border: `1px solid ${STATUS_COLOR[item.status]}40`, borderRadius: 10, overflow: 'hidden' }}>
      {/* Header row */}
      <div
        style={{
          display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.875rem 1rem',
          background: STATUS_BG[item.status], cursor: 'pointer',
        }}
        onClick={() => setOpen(o => !o)}
      >
        <span style={{ fontWeight: 800, color: 'var(--clr-text-3)', minWidth: 28, fontSize: '0.875rem' }}>#{item.itemNo}</span>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--clr-text)' }}>
            {item.hsCode}
            {item.description && <span style={{ fontWeight: 400, color: 'var(--clr-text-3)', marginLeft: 8 }}>{item.description}</span>}
          </div>
          {item.applicableCriterion && (
            <div style={{ fontSize: '0.75rem', color: STATUS_COLOR[item.status], marginTop: 2 }}>
              ✓ Criterion: {item.applicableCriterion}
            </div>
          )}
        </div>
        <StatusBadge status={item.status} />
        <span style={{ color: 'var(--clr-text-3)', fontSize: '0.75rem' }}>{open ? '▲' : '▼'}</span>
      </div>

      {open && (
        <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {/* Message */}
          <div style={{ fontSize: '0.8125rem', color: 'var(--clr-text-3)', background: 'var(--clr-surface-2)', borderRadius: 6, padding: '0.5rem 0.75rem' }}>
            {item.message}
            {item.psrRule && <div style={{ marginTop: '0.35rem' }}><strong>PSR Rule:</strong> {item.psrRule}</div>}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
            {/* WO */}
            <div style={{ background: 'var(--clr-surface-2)', borderRadius: 8, padding: '0.875rem' }}>
              <div style={{ fontWeight: 700, marginBottom: '0.5rem', fontSize: '0.8rem' }}>
                🌱 Wholly Obtained
                {wo.applicable
                  ? <StatusBadge status={wo.passed ? 'PASS' : 'FAIL'} />
                  : <span style={{ marginLeft: 8, fontSize: '0.72rem', color: 'var(--clr-text-3)' }}>N/A</span>}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--clr-text-3)' }}>
                {(wo.detail as any).reason ?? (wo.detail as any).detail ?? '—'}
              </div>
            </div>

            {/* CTC */}
            <div style={{ background: 'var(--clr-surface-2)', borderRadius: 8, padding: '0.875rem' }}>
              <div style={{ fontWeight: 700, marginBottom: '0.5rem', fontSize: '0.8rem' }}>
                🔄 Change in Tariff Classification
                {ctc.applicable
                  ? <StatusBadge status={ctc.passed ? 'PASS' : 'FAIL'} />
                  : <span style={{ marginLeft: 8, fontSize: '0.72rem', color: 'var(--clr-text-3)' }}>N/A</span>}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--clr-text-3)' }}>
                {ctc.applicable && (ctc.detail as any).levelDesc && (
                  <div style={{ marginBottom: 4 }}>Level: {(ctc.detail as any).levelDesc}</div>
                )}
                {(ctc.detail as any).reason ?? (ctc.detail as any).detail ?? '—'}
              </div>
            </div>

            {/* RVC */}
            <div style={{ background: 'var(--clr-surface-2)', borderRadius: 8, padding: '0.875rem' }}>
              <div style={{ fontWeight: 700, marginBottom: '0.5rem', fontSize: '0.8rem' }}>
                📊 Regional Value Content
                {rvc.applicable
                  ? <StatusBadge status={rvc.passed ? 'PASS' : 'FAIL'} />
                  : <span style={{ marginLeft: 8, fontSize: '0.72rem', color: 'var(--clr-text-3)' }}>N/A</span>}
              </div>
              {rvc.applicable && rvcDetail.rvcPercentage != null ? (
                <>
                  <div style={{ fontSize: '0.78rem', color: 'var(--clr-text-3)', marginBottom: '0.25rem' }}>
                    Method: {rvcDetail.method} · FOB: {rvcDetail.fobValue?.toLocaleString()}
                  </div>
                  <RvcBar pct={Number(rvcDetail.rvcPercentage)} required={Number(rvcDetail.requiredRvc)} />
                  <div style={{ fontSize: '0.72rem', color: 'var(--clr-text-3)', marginTop: 4 }}>
                    Margin: {rvcDetail.margin > 0 ? '+' : ''}{rvcDetail.margin?.toFixed(1)}%
                  </div>
                </>
              ) : (
                <div style={{ fontSize: '0.78rem', color: 'var(--clr-text-3)' }}>
                  {rvcDetail.reason ?? '—'}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main Page ───────────────────────────────────────────────────
export default function OriginCheckPage() {
  const [form, setForm] = useState<EvaluateOriginRequest>({
    tradeAgreement:     'ASEAN_ATIGA',
    originCountry:      'SG',
    destinationCountry: 'MY',
    goods:              [{ ...EMPTY_ITEM(), itemNo: 1 }],
    persistResults:     false,
  });
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState('');
  const [result,   setResult]   = useState<OriginEvalResult | null>(null);

  // ── Goods table helpers ──────────────────────────────────────
  function addItem() {
    setForm(f => ({
      ...f,
      goods: [...f.goods, { ...EMPTY_ITEM(), itemNo: f.goods.length + 1 }],
    }));
  }

  function removeItem(idx: number) {
    setForm(f => ({
      ...f,
      goods: f.goods.filter((_, i) => i !== idx).map((g, i) => ({ ...g, itemNo: i + 1 })),
    }));
  }

  function updateItem(idx: number, field: keyof GoodsItem, value: any) {
    setForm(f => ({
      ...f,
      goods: f.goods.map((g, i) => i === idx ? { ...g, [field]: value } : g),
    }));
  }

  // ── Submit evaluation ─────────────────────────────────────────
  async function handleEvaluate(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setResult(null);
    setLoading(true);
    try {
      const res = await rulesApi.evaluateOrigin(form);
      setResult(res.data.data);
    } catch (err: any) {
      setError(err.response?.data?.message ?? 'Evaluation failed');
    } finally {
      setLoading(false);
    }
  }

  const overallColor = result ? STATUS_COLOR[result.overallStatus] : '#6b7280';

  return (
    <div className="page-container" style={{ maxWidth: 1100 }}>
      {/* Header */}
      <div style={{ marginBottom: '2rem' }}>
        <h1 style={{ margin: '0 0 0.4rem', fontSize: '1.75rem', fontWeight: 900 }}>
          🔍 Origin Compliance Checker
        </h1>
        <p style={{ margin: 0, color: 'var(--clr-text-3)', fontSize: '0.9375rem' }}>
          Evaluate goods against trade agreement origin criteria — WO, CTC, and RVC
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: result ? '1fr 1fr' : '1fr', gap: '1.5rem', alignItems: 'start' }}>
        {/* LEFT: Input Form */}
        <form onSubmit={handleEvaluate} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

          {/* Route & Agreement */}
          <div className="card" style={{ padding: '1.5rem' }}>
            <div style={{ fontWeight: 700, fontSize: '0.8125rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--clr-text-3)', marginBottom: '1rem' }}>
              Trade Route & Agreement
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label className="form-label">Trade Agreement *</label>
                <select
                  className="form-input"
                  value={form.tradeAgreement}
                  onChange={e => setForm(f => ({ ...f, tradeAgreement: e.target.value }))}
                >
                  {AGREEMENTS.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
                </select>
              </div>
              <div>
                <label className="form-label">Origin Country *</label>
                <select
                  className="form-input"
                  value={form.originCountry}
                  onChange={e => setForm(f => ({ ...f, originCountry: e.target.value }))}
                >
                  {COUNTRIES.map(c => <option key={c.value} value={c.value}>{c.label} ({c.value})</option>)}
                </select>
              </div>
              <div>
                <label className="form-label">Destination Country *</label>
                <select
                  className="form-input"
                  value={form.destinationCountry}
                  onChange={e => setForm(f => ({ ...f, destinationCountry: e.target.value }))}
                >
                  {COUNTRIES.map(c => <option key={c.value} value={c.value}>{c.label} ({c.value})</option>)}
                </select>
              </div>
            </div>
          </div>

          {/* Goods Table */}
          <div className="card" style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div style={{ fontWeight: 700, fontSize: '0.8125rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--clr-text-3)' }}>
                Goods Lines ({form.goods.length})
              </div>
              <button type="button" onClick={addItem} className="btn btn-ghost" style={{ fontSize: '0.8125rem', padding: '0.35rem 0.875rem' }}>
                + Add Item
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {form.goods.map((item, idx) => (
                <div key={idx} style={{ background: 'var(--clr-surface-2)', borderRadius: 10, padding: '1rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <span style={{ fontWeight: 700, fontSize: '0.875rem', color: 'var(--clr-primary)' }}>Item #{item.itemNo}</span>
                    {form.goods.length > 1 && (
                      <button type="button" onClick={() => removeItem(idx)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '1rem' }}>✕</button>
                    )}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem', marginBottom: '0.5rem' }}>
                    <div>
                      <label className="form-label" style={{ fontSize: '0.75rem' }}>HS Code *</label>
                      <input className="form-input" placeholder="e.g. 6110.20" value={item.hsCode}
                        onChange={e => updateItem(idx, 'hsCode', e.target.value)} required />
                    </div>
                    <div>
                      <label className="form-label" style={{ fontSize: '0.75rem' }}>Description</label>
                      <input className="form-input" placeholder="Goods description" value={item.description ?? ''}
                        onChange={e => updateItem(idx, 'description', e.target.value)} />
                    </div>
                    <div>
                      <label className="form-label" style={{ fontSize: '0.75rem' }}>FOB Value (USD) *</label>
                      <input className="form-input" type="number" min="0" step="0.01" value={item.fobValue}
                        onChange={e => updateItem(idx, 'fobValue', parseFloat(e.target.value) || 0)} required />
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '0.5rem' }}>
                    <div>
                      <label className="form-label" style={{ fontSize: '0.75rem' }}>Non-Origin Materials (RVC Build-Down)</label>
                      <input className="form-input" type="number" min="0" step="0.01" value={item.nonOriginMaterials ?? 0}
                        onChange={e => updateItem(idx, 'nonOriginMaterials', parseFloat(e.target.value) || 0)} />
                    </div>
                    <div>
                      <label className="form-label" style={{ fontSize: '0.75rem' }}>Origin Materials (RVC Build-Up)</label>
                      <input className="form-input" type="number" min="0" step="0.01" value={item.originMaterials ?? 0}
                        onChange={e => updateItem(idx, 'originMaterials', parseFloat(e.target.value) || 0)} />
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', cursor: 'pointer', color: 'var(--clr-text-3)' }}>
                      <input type="checkbox" checked={item.isWhollyObtained ?? false}
                        onChange={e => updateItem(idx, 'isWhollyObtained', e.target.checked)}
                        style={{ accentColor: 'var(--clr-primary)' }} />
                      Wholly Obtained
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', cursor: 'pointer', color: 'var(--clr-text-3)' }}>
                      <input type="checkbox" checked={item.ctcApplicable ?? false}
                        onChange={e => updateItem(idx, 'ctcApplicable', e.target.checked)}
                        style={{ accentColor: 'var(--clr-primary)' }} />
                      CTC Change Occurred
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', cursor: 'pointer', color: 'var(--clr-text-3)' }}>
                      <input type="checkbox" checked={form.persistResults ?? false}
                        onChange={e => setForm(f => ({ ...f, persistResults: e.target.checked }))}
                        style={{ accentColor: 'var(--clr-primary)' }} />
                      Save RVC calculation
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {error && <div className="alert alert-error">{error}</div>}

          <button
            type="submit"
            disabled={loading}
            className="btn btn-primary"
            style={{ height: 48, fontWeight: 700, fontSize: '0.9375rem' }}
          >
            {loading ? 'Evaluating…' : '⚡ Run Origin Check'}
          </button>
        </form>

        {/* RIGHT: Results */}
        {result && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {/* Overall verdict */}
            <div className="card" style={{
              padding: '1.5rem',
              borderTop: `3px solid ${overallColor}`,
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                <div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--clr-text-3)', marginBottom: '0.25rem' }}>Overall Result</div>
                  <div style={{ fontSize: '2rem', fontWeight: 900, color: overallColor }}>
                    {result.overallStatus === 'PASS' ? '✅' : result.overallStatus === 'PARTIAL' ? '⚠️' : '❌'} {result.overallStatus}
                  </div>
                </div>
                <div style={{ textAlign: 'right', fontSize: '0.8125rem', color: 'var(--clr-text-3)' }}>
                  <div>{result.tradeAgreement}</div>
                  <div>{result.originCountry} → {result.destinationCountry}</div>
                  <div>{new Date(result.evaluatedAt).toLocaleString()}</div>
                </div>
              </div>

              {/* Country check */}
              {result.countryCheck && (
                <div style={{ background: 'var(--clr-surface-2)', borderRadius: 6, padding: '0.5rem 0.75rem', fontSize: '0.8rem', color: 'var(--clr-text-3)' }}>
                  Trade route status: <strong style={{ color: STATUS_COLOR[result.countryCheck.status] ?? 'var(--clr-text)' }}>
                    {result.countryCheck.status}
                  </strong>
                  {result.countryCheck.preferentialRate != null && (
                    <span> · Preferential rate: {(Number(result.countryCheck.preferentialRate) * 100).toFixed(2)}%</span>
                  )}
                </div>
              )}

              {/* Quick summary bar */}
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.75rem' }}>
                {(['PASS', 'FAIL', 'NO_RULE', 'ERROR'] as const).map(s => {
                  const count = result.items.filter(i => i.status === s).length;
                  if (!count) return null;
                  return (
                    <span key={s} style={{ background: STATUS_BG[s], color: STATUS_COLOR[s], padding: '2px 10px', borderRadius: 12, fontSize: '0.78rem', fontWeight: 600 }}>
                      {count} {s}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Per-item results */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {result.items.map((item, idx) => (
                <ItemResultCard key={idx} item={item} idx={idx} />
              ))}
            </div>

            {/* Re-evaluate button */}
            <button
              onClick={() => setResult(null)}
              className="btn btn-ghost"
              style={{ fontSize: '0.875rem' }}
            >
              ← Modify & Re-evaluate
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
