import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/auth.store';
import { invoicesApi, Invoice, InvoiceStatus, InvoiceType } from '../../api/billing.api';

// ============================================================
// Helpers
// ============================================================

const STATUS_META: Record<InvoiceStatus, { color: string; bg: string; label: string }> = {
  PENDING:   { color: '#fbbf24', bg: 'rgba(251,191,36,0.12)',   label: 'Pending' },
  PAID:      { color: '#4ade80', bg: 'rgba(74,222,128,0.12)',   label: 'Paid' },
  OVERDUE:   { color: '#f87171', bg: 'rgba(248,113,113,0.12)',  label: 'Overdue' },
  CANCELLED: { color: '#94a3b8', bg: 'rgba(148,163,184,0.12)', label: 'Cancelled' },
  VOIDED:    { color: '#64748b', bg: 'rgba(100,116,139,0.12)',  label: 'Voided' },
};

const TYPE_LABELS: Record<InvoiceType, string> = {
  MEMBERSHIP:      'Membership',
  COO_APPLICATION: 'COO Application',
  AMENDMENT:       'Amendment',
  REINSTATEMENT:   'Reinstatement',
};

function StatusBadge({ status }: { status: InvoiceStatus }) {
  const m = STATUS_META[status] ?? { color: '#94a3b8', bg: 'rgba(148,163,184,0.1)', label: status };
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', padding: '0.2rem 0.6rem', borderRadius: 100, fontSize: '0.75rem', fontWeight: 700, color: m.color, background: m.bg, whiteSpace: 'nowrap' }}>
      {m.label}
    </span>
  );
}

function formatAmount(amount: string, currency = 'SGD') {
  return `${currency} ${Number(amount).toLocaleString('en-SG', { minimumFractionDigits: 2 })}`;
}

// ============================================================
// Main Page
// ============================================================

export default function InvoicesPage() {
  const { accessToken: token } = useAuthStore() as any;
  const navigate = useNavigate();

  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [filterStatus, setFilterStatus] = useState<InvoiceStatus | ''>('');
  const [filterType, setFilterType] = useState<InvoiceType | ''>('');
  const [filterFrom, setFilterFrom] = useState('');
  const [filterTo, setFilterTo] = useState('');

  const LIMIT = 20;

  const load = useCallback(async () => {
    
    setLoading(true); setError('');
    try {
      const res = await invoicesApi.list({
        status: filterStatus || undefined,
        type: filterType || undefined,
        from: filterFrom || undefined,
        to: filterTo || undefined,
        page,
        limit: LIMIT,
      });
      setInvoices(res.items);
      setTotal(res.total);
    } catch (e: any) {
      setError(e.message ?? 'Failed to load invoices');
    } finally {
      setLoading(false);
    }
  }, [token, page, filterStatus, filterType, filterFrom, filterTo]);

  useEffect(() => { load(); }, [load]);

  const pages = Math.ceil(total / LIMIT);

  return (
    <>
      <style>{`
        @keyframes fadeUp { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:translateY(0)} }
        @keyframes spin { to{transform:rotate(360deg)} }
        .inv-row { cursor:pointer; transition:background 0.15s; }
        .inv-row:hover { background:rgba(79,114,250,0.05) !important; }
        .filter-select, .filter-input { padding:0.5rem 0.75rem; background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.1); border-radius:8px; color:var(--clr-text,#e6edf3); font-size:0.8125rem; font-family:inherit; cursor:pointer; }
        .page-btn { width:34px; height:34px; border-radius:8px; border:1px solid rgba(255,255,255,0.1); background:rgba(255,255,255,0.04); color:rgba(230,237,243,0.7); font-size:0.8125rem; cursor:pointer; display:flex; align-items:center; justify-content:center; }
        .page-btn.active { background:rgba(79,114,250,0.25); border-color:rgba(79,114,250,0.5); color:#4f72fa; font-weight:700; }
        .page-btn:disabled { opacity:0.3; cursor:not-allowed; }
      `}</style>

      <div className="page-container" style={{ animation: 'fadeUp 0.3s ease' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
          <div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: '0 0 0.25rem' }}>🧾 Invoices</h1>
            <p style={{ margin: 0, color: 'rgba(230,237,243,0.5)', fontSize: '0.875rem' }}>Manage billing invoices and payment collection</p>
          </div>
          <button onClick={load} disabled={loading} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.625rem 1.25rem', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, color: 'rgba(230,237,243,0.7)', fontSize: '0.875rem', cursor: 'pointer', fontFamily: 'inherit' }}>
            {loading ? <span style={{ width: 14, height: 14, border: '2px solid rgba(255,255,255,0.2)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} /> : '↻'} Refresh
          </button>
        </div>

        {/* Filters */}
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1.25rem', alignItems: 'center' }}>
          <select id="filter-status" className="filter-select" value={filterStatus} onChange={e => { setFilterStatus(e.target.value as any); setPage(1); }}>
            <option value="">All Statuses</option>
            {Object.entries(STATUS_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
          <select id="filter-type" className="filter-select" value={filterType} onChange={e => { setFilterType(e.target.value as any); setPage(1); }}>
            <option value="">All Types</option>
            {Object.entries(TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <input type="date" className="filter-input" value={filterFrom} onChange={e => { setFilterFrom(e.target.value); setPage(1); }} placeholder="From date" style={{ width: 150 }} />
          <input type="date" className="filter-input" value={filterTo} onChange={e => { setFilterTo(e.target.value); setPage(1); }} placeholder="To date" style={{ width: 150 }} />
          {(filterStatus || filterType || filterFrom || filterTo) && (
            <button onClick={() => { setFilterStatus(''); setFilterType(''); setFilterFrom(''); setFilterTo(''); setPage(1); }} style={{ padding: '0.5rem 0.875rem', background: 'transparent', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, color: 'rgba(230,237,243,0.4)', fontSize: '0.8125rem', cursor: 'pointer', fontFamily: 'inherit' }}>Clear</button>
          )}
          <span style={{ marginLeft: 'auto', fontSize: '0.8125rem', color: 'rgba(230,237,243,0.4)' }}>{total} invoice{total !== 1 ? 's' : ''}</span>
        </div>

        {/* Error */}
        {error && <div style={{ padding: '0.875rem', background: 'rgba(220,53,69,0.1)', border: '1px solid rgba(220,53,69,0.25)', borderRadius: 10, color: '#f87171', fontSize: '0.875rem', marginBottom: '1rem' }}>⚠ {error}</div>}

        {/* Table */}
        <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 16, overflow: 'hidden' }}>
          {/* Header */}
          <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr 1fr 1fr 1fr 1fr', gap: '0.75rem', padding: '0.875rem 1.25rem', borderBottom: '1px solid rgba(255,255,255,0.07)', fontSize: '0.7rem', fontWeight: 700, color: 'rgba(230,237,243,0.4)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            <span>Invoice No</span>
            <span>Type</span>
            <span>Total</span>
            <span>Status</span>
            <span>Due Date</span>
            <span>Created</span>
          </div>

          {loading && (
            <div style={{ padding: '3rem', textAlign: 'center' }}>
              <div style={{ width: 36, height: 36, border: '3px solid rgba(79,114,250,0.2)', borderTopColor: '#4f72fa', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto' }} />
            </div>
          )}

          {!loading && invoices.length === 0 && (
            <div style={{ padding: '3rem', textAlign: 'center', color: 'rgba(230,237,243,0.3)', fontSize: '0.875rem' }}>No invoices found.</div>
          )}

          {!loading && invoices.map((inv, idx) => (
            <div
              key={inv.id}
              id={`invoice-row-${idx}`}
              className="inv-row"
              onClick={() => navigate(`/billing/invoices/${inv.id}`)}
              style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr 1fr 1fr 1fr 1fr', gap: '0.75rem', padding: '1rem 1.25rem', borderBottom: '1px solid rgba(255,255,255,0.04)', alignItems: 'center' }}
            >
              <div style={{ fontFamily: 'monospace', fontSize: '0.8125rem', color: 'var(--clr-primary, #4f72fa)', fontWeight: 600 }}>{inv.invoiceNo}</div>
              <div style={{ fontSize: '0.8125rem', color: 'rgba(230,237,243,0.7)' }}>{TYPE_LABELS[inv.type]}</div>
              <div style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--clr-text, #e6edf3)' }}>{formatAmount(inv.totalAmount, inv.currency)}</div>
              <div><StatusBadge status={inv.status} /></div>
              <div style={{ fontSize: '0.75rem', color: 'rgba(230,237,243,0.5)' }}>{new Date(inv.dueDate).toLocaleDateString()}</div>
              <div style={{ fontSize: '0.75rem', color: 'rgba(230,237,243,0.4)' }}>{new Date(inv.createdAt).toLocaleDateString()}</div>
            </div>
          ))}
        </div>

        {/* Pagination */}
        {pages > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', marginTop: '1.5rem', flexWrap: 'wrap' }}>
            <button className="page-btn" disabled={page === 1} onClick={() => setPage(page - 1)}>‹</button>
            {Array.from({ length: Math.min(pages, 7) }, (_, i) => i + 1).map(p => (
              <button key={p} className={`page-btn${p === page ? ' active' : ''}`} onClick={() => setPage(p)}>{p}</button>
            ))}
            <button className="page-btn" disabled={page === pages} onClick={() => setPage(page + 1)}>›</button>
          </div>
        )}
      </div>
    </>
  );
}
