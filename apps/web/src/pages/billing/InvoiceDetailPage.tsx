import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/auth.store';
import { invoicesApi, paymentsApi, Invoice, InvoiceStatus, Payment, LineItem } from '../../api/billing.api';

// ============================================================
// Helpers
// ============================================================

const STATUS_META: Record<InvoiceStatus, { color: string; bg: string; label: string }> = {
  PENDING:   { color: '#fbbf24', bg: 'rgba(251,191,36,0.12)',  label: 'Pending' },
  PAID:      { color: '#4ade80', bg: 'rgba(74,222,128,0.12)', label: 'Paid' },
  OVERDUE:   { color: '#f87171', bg: 'rgba(248,113,113,0.12)', label: 'Overdue' },
  CANCELLED: { color: '#94a3b8', bg: 'rgba(148,163,184,0.1)', label: 'Cancelled' },
  VOIDED:    { color: '#64748b', bg: 'rgba(100,116,139,0.1)', label: 'Voided' },
};

function fmt(amount: string | number, currency = 'SGD') {
  return `${currency} ${Number(amount).toLocaleString('en-SG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 14, overflow: 'hidden', marginBottom: '1.25rem' }}>
      <div style={{ padding: '0.875rem 1.25rem', borderBottom: '1px solid rgba(255,255,255,0.06)', fontSize: '0.75rem', fontWeight: 700, color: 'rgba(230,237,243,0.45)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>{title}</div>
      <div style={{ padding: '1.25rem' }}>{children}</div>
    </div>
  );
}

// ============================================================
// Pay Now Modal
// ============================================================

function PayNowModal({ invoice, onClose, onSuccess }: { invoice: Invoice; onClose: () => void; onSuccess: () => void }) {
  const [method, setMethod] = useState<string>('CARD');
  const [gateway, setGateway] = useState<string>('STRIPE');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ checkoutUrl: string | null; paymentId: string } | null>(null);

  const methodOptions = [
    { value: 'CARD', label: '💳 Credit / Debit Card (Stripe)' },
    { value: 'PAYNOW', label: '📱 PayNow' },
    { value: 'GIRO', label: '🏦 GIRO / Bank Transfer' },
    { value: 'CREDIT_ACCOUNT', label: '💰 Credit Account Balance' },
  ];

  async function handlePay() {
    setLoading(true); setError('');
    try {
      const res = await paymentsApi.initiate({
        invoiceId: invoice.id,
        paymentMethod: method as any,
        gateway: method === 'CARD' ? 'STRIPE' : method === 'PAYNOW' ? 'PAYNOW' : method === 'CREDIT_ACCOUNT' ? 'CREDIT_ACCOUNT' : 'GIRO',
        returnUrl: `${window.location.origin}/payment/return`,
        cancelUrl: `${window.location.origin}/payment/cancel`,
      });
      setResult(res);
      if (method === 'CREDIT_ACCOUNT') { onSuccess(); onClose(); }
      else if (res.checkoutUrl) window.location.href = res.checkoutUrl;
    } catch (e: any) {
      setError(e.message ?? 'Payment initiation failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 500, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
      <div style={{ background: 'var(--clr-surface, #161b2e)', borderRadius: 20, border: '1px solid rgba(255,255,255,0.1)', padding: '2rem', width: '100%', maxWidth: 460, position: 'relative' }}>
        <button onClick={onClose} style={{ position: 'absolute', top: 16, right: 16, background: 'none', border: 'none', color: 'rgba(230,237,243,0.4)', fontSize: '1.25rem', cursor: 'pointer' }}>✕</button>
        <h2 style={{ fontWeight: 800, fontSize: '1.125rem', marginBottom: '0.25rem' }}>Pay Invoice</h2>
        <p style={{ color: 'rgba(230,237,243,0.5)', fontSize: '0.875rem', marginBottom: '1.5rem' }}>{invoice.invoiceNo} · {fmt(invoice.totalAmount, invoice.currency)}</p>

        {error && <div style={{ marginBottom: '1rem', padding: '0.75rem', background: 'rgba(220,53,69,0.1)', border: '1px solid rgba(220,53,69,0.25)', borderRadius: 8, color: '#f87171', fontSize: '0.8125rem' }}>{error}</div>}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1.5rem' }}>
          {methodOptions.map(opt => (
            <label key={opt.value} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.875rem 1rem', borderRadius: 10, border: `1px solid ${method === opt.value ? 'rgba(79,114,250,0.5)' : 'rgba(255,255,255,0.07)'}`, background: method === opt.value ? 'rgba(79,114,250,0.1)' : 'rgba(255,255,255,0.02)', cursor: 'pointer' }}>
              <input type="radio" value={opt.value} checked={method === opt.value} onChange={() => setMethod(opt.value)} style={{ accentColor: '#4f72fa' }} />
              <span style={{ fontSize: '0.875rem', color: 'rgba(230,237,243,0.9)' }}>{opt.label}</span>
            </label>
          ))}
        </div>

        <button id="pay-now-confirm" onClick={handlePay} disabled={loading} style={{ width: '100%', padding: '0.875rem', background: 'linear-gradient(135deg,#4f72fa,#7c5cfc)', border: 'none', borderRadius: 12, color: '#fff', fontWeight: 700, fontSize: '0.9375rem', cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.7 : 1, fontFamily: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
          {loading ? <span style={{ width: 16, height: 16, border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} /> : null}
          {loading ? 'Processing…' : 'Pay Now'}
        </button>
      </div>
    </div>
  );
}

// ============================================================
// Main Page
// ============================================================

export default function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { accessToken: token } = useAuthStore() as any;

  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showPay, setShowPay] = useState(false);
  const [voidLoading, setVoidLoading] = useState(false);

  const load = useCallback(async () => {
    
    setLoading(true);
    try {
      const data = await invoicesApi.getById(id!);
      setInvoice(data);
    } catch (e: any) {
      setError(e.message ?? 'Failed to load invoice');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  async function handleVoid() {
    if (!invoice || !window.confirm('Void this invoice? This cannot be undone.')) return;
    setVoidLoading(true);
    try {
      const updated = await invoicesApi.void(invoice.id);
      setInvoice(updated);
    } catch (e: any) {
      alert(e.message ?? 'Failed to void invoice');
    } finally {
      setVoidLoading(false);
    }
  }

  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 300 }}>
      <div style={{ width: 36, height: 36, border: '3px solid rgba(79,114,250,0.2)', borderTopColor: '#4f72fa', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
    </div>
  );

  if (error || !invoice) return (
    <div style={{ padding: '2rem', textAlign: 'center', color: '#f87171' }}>{error || 'Invoice not found.'}</div>
  );

  const sm = STATUS_META[invoice.status] ?? { color: '#94a3b8', bg: 'rgba(148,163,184,0.1)', label: invoice.status };
  const lineItems: LineItem[] = Array.isArray(invoice.lineItems) ? invoice.lineItems : [];
  const canPay = invoice.status === 'PENDING' || invoice.status === 'OVERDUE';
  const canVoid = invoice.status === 'PENDING' || invoice.status === 'OVERDUE';

  return (
    <>
      <style>{`
        @keyframes spin { to{transform:rotate(360deg)} }
        @keyframes fadeUp { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:translateY(0)} }
      `}</style>

      <div className="page-container" style={{ animation: 'fadeUp 0.3s ease', maxWidth: 900, margin: '0 auto' }}>
        {/* Breadcrumb + header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'rgba(230,237,243,0.4)', fontSize: '0.8125rem', marginBottom: '1.25rem' }}>
          <button onClick={() => navigate('/billing/invoices')} style={{ background: 'none', border: 'none', color: 'rgba(230,237,243,0.4)', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.8125rem' }}>Invoices</button>
          <span>/</span>
          <span style={{ color: 'rgba(230,237,243,0.7)' }}>{invoice.invoiceNo}</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.875rem', flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>{invoice.invoiceNo}</h1>
              <span style={{ padding: '0.25rem 0.75rem', borderRadius: 100, fontSize: '0.8125rem', fontWeight: 700, color: sm.color, background: sm.bg }}>{sm.label}</span>
            </div>
            <p style={{ margin: '0.25rem 0 0', color: 'rgba(230,237,243,0.45)', fontSize: '0.875rem' }}>Due {new Date(invoice.dueDate).toLocaleDateString('en-SG', { dateStyle: 'long' })}</p>
          </div>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            {canPay && (
              <button id="pay-invoice-btn" onClick={() => setShowPay(true)} style={{ padding: '0.75rem 1.5rem', background: 'linear-gradient(135deg,#4f72fa,#7c5cfc)', border: 'none', borderRadius: 10, color: '#fff', fontWeight: 700, fontSize: '0.875rem', cursor: 'pointer', fontFamily: 'inherit' }}>
                💳 Pay Now
              </button>
            )}
            {canVoid && (
              <button id="void-invoice-btn" onClick={handleVoid} disabled={voidLoading} style={{ padding: '0.75rem 1.25rem', background: 'transparent', border: '1px solid rgba(220,53,69,0.35)', borderRadius: 10, color: 'rgba(220,53,69,0.8)', fontWeight: 600, fontSize: '0.875rem', cursor: voidLoading ? 'not-allowed' : 'pointer', fontFamily: 'inherit' }}>
                {voidLoading ? 'Voiding…' : '✕ Void'}
              </button>
            )}
          </div>
        </div>

        {/* Summary cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.875rem', marginBottom: '1.5rem' }}>
          {[
            { label: 'Subtotal', value: fmt(invoice.subtotal, invoice.currency) },
            { label: 'Discount', value: fmt(invoice.discountAmount, invoice.currency) },
            { label: 'Tax (GST)', value: fmt(invoice.taxAmount, invoice.currency) },
            { label: 'Total', value: fmt(invoice.totalAmount, invoice.currency), highlight: true },
          ].map(c => (
            <div key={c.label} style={{ background: c.highlight ? 'rgba(79,114,250,0.1)' : 'rgba(255,255,255,0.03)', border: `1px solid ${c.highlight ? 'rgba(79,114,250,0.3)' : 'rgba(255,255,255,0.07)'}`, borderRadius: 12, padding: '1rem 1.25rem' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'rgba(230,237,243,0.4)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '0.4rem' }}>{c.label}</div>
              <div style={{ fontSize: c.highlight ? '1.125rem' : '0.9375rem', fontWeight: c.highlight ? 800 : 600, color: c.highlight ? 'var(--clr-primary, #4f72fa)' : 'var(--clr-text, #e6edf3)' }}>{c.value}</div>
            </div>
          ))}
        </div>

        {/* Line Items */}
        <Section title="Line Items">
          {lineItems.length === 0 ? (
            <p style={{ color: 'rgba(230,237,243,0.3)', margin: 0, fontSize: '0.875rem' }}>No line items.</p>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
                  {['Description', 'Qty', 'Unit Price', 'Amount'].map(h => (
                    <th key={h} style={{ padding: '0.5rem 0.75rem', textAlign: h === 'Description' ? 'left' : 'right', color: 'rgba(230,237,243,0.4)', fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lineItems.map((li, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                    <td style={{ padding: '0.75rem', color: 'rgba(230,237,243,0.85)' }}>{li.description}</td>
                    <td style={{ padding: '0.75rem', textAlign: 'right', color: 'rgba(230,237,243,0.6)' }}>{li.qty}</td>
                    <td style={{ padding: '0.75rem', textAlign: 'right', color: 'rgba(230,237,243,0.6)' }}>{fmt(li.unitPrice, invoice.currency)}</td>
                    <td style={{ padding: '0.75rem', textAlign: 'right', fontWeight: 600, color: li.amount < 0 ? '#4ade80' : 'var(--clr-text, #e6edf3)' }}>{fmt(li.amount, invoice.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Section>

        {/* Payment History */}
        {invoice.payments && invoice.payments.length > 0 && (
          <Section title="Payment History">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
              {invoice.payments.map((p: Payment) => (
                <div key={p.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.875rem 1rem', background: 'rgba(255,255,255,0.03)', borderRadius: 10, gap: '1rem', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontFamily: 'monospace', fontSize: '0.8125rem', color: 'var(--clr-primary, #4f72fa)', fontWeight: 600 }}>{p.paymentNo}</div>
                    <div style={{ fontSize: '0.75rem', color: 'rgba(230,237,243,0.4)', marginTop: 2 }}>{p.method} · {p.gateway} · {new Date(p.createdAt).toLocaleString()}</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.875rem' }}>
                    <span style={{ fontWeight: 700, color: 'var(--clr-text, #e6edf3)' }}>{fmt(p.amount, p.currency)}</span>
                    <span style={{ padding: '0.2rem 0.5rem', borderRadius: 100, fontSize: '0.7rem', fontWeight: 700, background: p.status === 'COMPLETED' || p.status === 'PAID' ? 'rgba(74,222,128,0.12)' : p.status === 'FAILED' ? 'rgba(248,113,113,0.12)' : 'rgba(251,191,36,0.12)', color: p.status === 'COMPLETED' || p.status === 'PAID' ? '#4ade80' : p.status === 'FAILED' ? '#f87171' : '#fbbf24' }}>
                      {p.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </Section>
        )}

        {/* Credit Notes */}
        {invoice.creditNotes && invoice.creditNotes.length > 0 && (
          <Section title="Credit Notes">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {invoice.creditNotes.map(cn => (
                <div key={cn.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem', background: 'rgba(255,255,255,0.02)', borderRadius: 8 }}>
                  <div>
                    <div style={{ fontFamily: 'monospace', fontSize: '0.8125rem', color: 'rgba(230,237,243,0.7)' }}>{cn.creditNoteNo}</div>
                    <div style={{ fontSize: '0.75rem', color: 'rgba(230,237,243,0.4)', marginTop: 2 }}>{cn.reason}</div>
                  </div>
                  <div style={{ fontWeight: 700, color: '#4ade80', fontSize: '0.9375rem' }}>{fmt(cn.amount, invoice.currency)}</div>
                </div>
              ))}
            </div>
          </Section>
        )}

        {/* Notes */}
        {invoice.notes && (
          <Section title="Notes">
            <p style={{ margin: 0, fontSize: '0.875rem', color: 'rgba(230,237,243,0.6)', lineHeight: 1.6 }}>{invoice.notes}</p>
          </Section>
        )}
      </div>

      {showPay && (
        <PayNowModal
          invoice={invoice}
          
          onClose={() => setShowPay(false)}
          onSuccess={load}
        />
      )}
    </>
  );
}
