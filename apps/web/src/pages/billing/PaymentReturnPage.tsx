import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../../store/auth.store';
import { paymentsApi, Payment } from '../../api/billing.api';

export default function PaymentReturnPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { accessToken: token } = useAuthStore() as any;

  const paymentId = searchParams.get('paymentId') ?? '';
  const urlStatus = searchParams.get('status'); // 'cancelled' from cancelUrl

  const [payment, setPayment] = useState<Payment | null>(null);
  const [loading, setLoading] = useState(true);
  const [polls, setPolls] = useState(0);

  const isCancelled = urlStatus === 'cancelled';

  useEffect(() => {
    if (isCancelled || !paymentId) { setLoading(false); return; }

    let attempts = 0;
    const MAX = 10;

    async function poll() {
      try {
        const p = await paymentsApi.getById(paymentId);
        setPayment(p);
        if (p.status === 'COMPLETED' || p.status === 'PAID' || p.status === 'FAILED') {
          setLoading(false);
          return;
        }
        attempts++;
        setPolls(attempts);
        if (attempts < MAX) {
          setTimeout(poll, 2000);
        } else {
          setLoading(false);
        }
      } catch {
        setLoading(false);
      }
    }

    poll();
  }, [paymentId, token, isCancelled]);

  const isSuccess = payment?.status === 'COMPLETED' || payment?.status === 'PAID';
  const isFailed  = payment?.status === 'FAILED';
  const isPending = !isCancelled && !isSuccess && !isFailed;

  return (
    <>
      <style>{`
        @keyframes spin { to{transform:rotate(360deg)} }
        @keyframes fadeScale { from{opacity:0;transform:scale(0.9)} to{opacity:1;transform:scale(1)} }
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }
        @keyframes checkDraw {
          0%   { stroke-dashoffset: 50; }
          100% { stroke-dashoffset: 0; }
        }
      `}</style>

      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem', background: 'linear-gradient(135deg,#0d1117 0%,#161b2e 60%,#0d1117 100%)', fontFamily: "'Inter', -apple-system, sans-serif" }}>
        <div style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 24, padding: '3rem 2rem', maxWidth: 440, width: '100%', textAlign: 'center', animation: 'fadeScale 0.4s ease' }}>

          {/* Status Icon */}
          {loading ? (
            <>
              <div style={{ width: 72, height: 72, border: '4px solid rgba(79,114,250,0.2)', borderTopColor: '#4f72fa', borderRadius: '50%', animation: 'spin 1s linear infinite', margin: '0 auto 1.5rem' }} />
              <h2 style={{ color: '#e6edf3', fontWeight: 800, fontSize: '1.375rem', marginBottom: '0.5rem' }}>Confirming Payment…</h2>
              <p style={{ color: 'rgba(230,237,243,0.45)', fontSize: '0.875rem' }}>
                {polls > 0 ? `Checking payment status (${polls}/10)…` : 'Please wait while we confirm your payment with the gateway.'}
              </p>
            </>
          ) : isSuccess ? (
            <>
              <div style={{ width: 80, height: 80, background: 'linear-gradient(135deg,#0f5132,#198754)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem', boxShadow: '0 12px 40px rgba(25,135,84,0.35)' }}>
                <svg viewBox="0 0 48 48" width={36} height={36} fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="10,24 20,34 38,14" strokeDasharray="50" strokeDashoffset="0" style={{ animation: 'checkDraw 0.5s ease forwards' }} />
                </svg>
              </div>
              <h2 style={{ color: '#4ade80', fontWeight: 900, fontSize: '1.5rem', marginBottom: '0.5rem' }}>Payment Successful</h2>
              <p style={{ color: 'rgba(230,237,243,0.55)', fontSize: '0.9375rem', marginBottom: '1.5rem' }}>
                Your payment of{' '}
                <strong style={{ color: '#e6edf3' }}>
                  {payment ? `${payment.currency} ${Number(payment.amount).toLocaleString('en-SG', { minimumFractionDigits: 2 })}` : '—'}
                </strong>{' '}
                has been received.
              </p>
              {payment?.paymentNo && (
                <div style={{ background: 'rgba(74,222,128,0.08)', border: '1px solid rgba(74,222,128,0.2)', borderRadius: 12, padding: '0.875rem', marginBottom: '1.5rem' }}>
                  <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'rgba(230,237,243,0.4)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.25rem' }}>Payment Reference</div>
                  <div style={{ fontFamily: 'monospace', fontSize: '0.9375rem', fontWeight: 700, color: '#4ade80' }}>{payment.paymentNo}</div>
                </div>
              )}
              <div style={{ display: 'flex', gap: '0.75rem', flexDirection: 'column' }}>
                {payment?.invoiceId && (
                  <button id="view-invoice-btn" onClick={() => navigate(`/billing/invoices/${payment.invoiceId}`)} style={{ width: '100%', padding: '0.875rem', background: 'linear-gradient(135deg,#4f72fa,#7c5cfc)', border: 'none', borderRadius: 10, color: '#fff', fontWeight: 700, fontSize: '0.9375rem', cursor: 'pointer', fontFamily: 'inherit' }}>
                    View Invoice
                  </button>
                )}
                <button id="go-dashboard-btn" onClick={() => navigate('/')} style={{ width: '100%', padding: '0.875rem', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, color: 'rgba(230,237,243,0.8)', fontWeight: 600, fontSize: '0.9375rem', cursor: 'pointer', fontFamily: 'inherit' }}>
                  Return to Dashboard
                </button>
              </div>
            </>
          ) : isFailed ? (
            <>
              <div style={{ width: 80, height: 80, background: 'linear-gradient(135deg,#842029,#dc3545)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem', boxShadow: '0 12px 40px rgba(220,53,69,0.3)' }}>
                <span style={{ color: '#fff', fontSize: '2rem', fontWeight: 900 }}>✕</span>
              </div>
              <h2 style={{ color: '#f87171', fontWeight: 900, fontSize: '1.5rem', marginBottom: '0.5rem' }}>Payment Failed</h2>
              <p style={{ color: 'rgba(230,237,243,0.5)', fontSize: '0.9375rem', marginBottom: '1.5rem' }}>
                {payment?.failureReason ?? 'Your payment could not be processed. Please try again or use a different payment method.'}
              </p>
              <div style={{ display: 'flex', gap: '0.75rem', flexDirection: 'column' }}>
                {payment?.invoiceId && (
                  <button id="retry-payment-btn" onClick={() => navigate(`/billing/invoices/${payment.invoiceId}`)} style={{ width: '100%', padding: '0.875rem', background: 'linear-gradient(135deg,#4f72fa,#7c5cfc)', border: 'none', borderRadius: 10, color: '#fff', fontWeight: 700, fontSize: '0.9375rem', cursor: 'pointer', fontFamily: 'inherit' }}>
                    Try Again
                  </button>
                )}
                <button onClick={() => navigate('/billing/invoices')} style={{ width: '100%', padding: '0.875rem', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, color: 'rgba(230,237,243,0.8)', fontWeight: 600, fontSize: '0.9375rem', cursor: 'pointer', fontFamily: 'inherit' }}>
                  Back to Invoices
                </button>
              </div>
            </>
          ) : isCancelled ? (
            <>
              <div style={{ width: 80, height: 80, background: 'rgba(100,116,139,0.2)', border: '2px solid rgba(100,116,139,0.35)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem' }}>
                <span style={{ color: '#94a3b8', fontSize: '1.75rem' }}>✕</span>
              </div>
              <h2 style={{ color: '#94a3b8', fontWeight: 800, fontSize: '1.375rem', marginBottom: '0.5rem' }}>Payment Cancelled</h2>
              <p style={{ color: 'rgba(230,237,243,0.45)', fontSize: '0.9375rem', marginBottom: '1.5rem' }}>You cancelled the payment process. Your invoice remains unpaid.</p>
              <button id="back-invoices-btn" onClick={() => navigate('/billing/invoices')} style={{ width: '100%', padding: '0.875rem', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, color: 'rgba(230,237,243,0.8)', fontWeight: 600, fontSize: '0.9375rem', cursor: 'pointer', fontFamily: 'inherit' }}>
                Back to Invoices
              </button>
            </>
          ) : (
            <>
              <div style={{ width: 72, height: 72, borderRadius: '50%', background: 'rgba(251,191,36,0.15)', border: '2px solid rgba(251,191,36,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem', animation: 'pulse 2s infinite' }}>
                <span style={{ fontSize: '1.75rem' }}>⏳</span>
              </div>
              <h2 style={{ color: '#fbbf24', fontWeight: 800, fontSize: '1.375rem', marginBottom: '0.5rem' }}>Payment Pending</h2>
              <p style={{ color: 'rgba(230,237,243,0.45)', fontSize: '0.9375rem', marginBottom: '1.5rem' }}>Your payment is being processed. You'll receive confirmation shortly.</p>
              <button id="back-invoices-btn" onClick={() => navigate('/billing/invoices')} style={{ width: '100%', padding: '0.875rem', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, color: 'rgba(230,237,243,0.8)', fontWeight: 600, fontSize: '0.9375rem', cursor: 'pointer', fontFamily: 'inherit' }}>
                Back to Invoices
              </button>
            </>
          )}
        </div>
      </div>
    </>
  );
}
