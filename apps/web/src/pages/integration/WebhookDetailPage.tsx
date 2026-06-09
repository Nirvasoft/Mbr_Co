import React, { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { integrationApi, WebhookDelivery, WebhookEndpoint } from '../../api/integration.api';

// ─── Helpers ──────────────────────────────────────────────────
function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { bg: string; color: string }> = {
    DELIVERED: { bg: '#22c55e22', color: '#22c55e' },
    FAILED:    { bg: '#ef444422', color: '#ef4444' },
    PENDING:   { bg: '#f59e0b22', color: '#f59e0b' },
  };
  const s = map[status] ?? { bg: '#6b728022', color: '#6b7280' };
  return (
    <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 20, background: s.bg, color: s.color }}>
      {status}
    </span>
  );
}

function HttpBadge({ code }: { code?: number }) {
  if (!code) return <span style={{ color: 'var(--clr-text-3)', fontSize: 12 }}>—</span>;
  const color = code < 300 ? '#22c55e' : code < 500 ? '#f59e0b' : '#ef4444';
  return <span style={{ fontWeight: 700, fontSize: 13, color }}>{code}</span>;
}

function fmtDate(iso?: string) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString();
}

function fmtMs(ms?: number) {
  if (ms === undefined || ms === null) return '—';
  return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`;
}

// ─── Payload viewer ───────────────────────────────────────────
function PayloadViewer({ label, data }: { label: string; data: unknown }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ marginTop: 8 }}>
      <button onClick={() => setOpen(o => !o)} style={{ background: 'none', border: '1px solid var(--clr-border)', color: 'var(--clr-text-3)', borderRadius: 6, padding: '4px 10px', fontSize: 12, cursor: 'pointer' }}>
        {open ? '▲' : '▼'} {label}
      </button>
      {open && (
        <pre style={{ background: 'var(--clr-bg)', border: '1px solid var(--clr-border)', borderRadius: 8, padding: 16, fontSize: 12, overflowX: 'auto', marginTop: 8, color: 'var(--clr-text-2)', lineHeight: 1.5 }}>
          {typeof data === 'string' ? data : JSON.stringify(data, null, 2)}
        </pre>
      )}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────
export default function WebhookDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [endpoint, setEndpoint] = useState<WebhookEndpoint | null>(null);
  const [deliveries, setDeliveries] = useState<WebhookDelivery[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [offset, setOffset] = useState(0);
  const LIMIT = 20;

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [ep, del] = await Promise.all([
        integrationApi.getWebhook(id),
        integrationApi.listDeliveries(id, LIMIT, offset),
      ]);
      setEndpoint(ep);
      setDeliveries(del.deliveries);
      setTotal(del.total);
    } finally { setLoading(false); }
  }, [id, offset]);

  useEffect(() => { load(); }, [load]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  }

  async function handleRetry(delivery: WebhookDelivery) {
    setRetrying(delivery.id);
    try {
      await integrationApi.retryDelivery(id!, delivery.id);
      showToast('Retry enqueued.');
      setTimeout(load, 1500);
    } catch { showToast('Retry failed.'); }
    finally { setRetrying(null); }
  }

  const delivered = deliveries.filter(d => d.status === 'DELIVERED').length;
  const failed    = deliveries.filter(d => d.status === 'FAILED').length;

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto', padding: '32px 24px' }}>
      {toast && (
        <div style={{ position: 'fixed', top: 24, right: 24, background: '#22c55e', color: '#fff', padding: '12px 20px', borderRadius: 10, fontWeight: 600, fontSize: 14, zIndex: 9999, boxShadow: '0 4px 20px rgba(0,0,0,0.3)' }}>
          {toast}
        </div>
      )}

      {/* Breadcrumb */}
      <div style={{ fontSize: 13, color: 'var(--clr-text-3)', marginBottom: 20, display: 'flex', gap: 6, alignItems: 'center' }}>
        <Link to="/admin/integration/webhooks" style={{ color: '#4f72fa', textDecoration: 'none' }}>← Webhooks</Link>
        <span>/</span>
        <span>Delivery History</span>
      </div>

      {/* Endpoint summary */}
      {endpoint && (
        <div style={{ background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 14, padding: '20px 24px', marginBottom: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '1.1rem', marginBottom: 4 }}>
                <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: endpoint.isActive ? '#22c55e' : '#6b7280', marginRight: 8 }} />
                {endpoint.url}
              </div>
              {endpoint.description && <div style={{ fontSize: 13, color: 'var(--clr-text-3)' }}>{endpoint.description}</div>}
            </div>
            <div style={{ display: 'flex', gap: 24, textAlign: 'center' }}>
              {[
                { label: 'Total', val: total, color: '#4f72fa' },
                { label: 'Delivered', val: delivered, color: '#22c55e' },
                { label: 'Failed', val: failed, color: '#ef4444' },
              ].map(s => (
                <div key={s.label}>
                  <div style={{ fontSize: '1.4rem', fontWeight: 800, color: s.color }}>{s.val}</div>
                  <div style={{ fontSize: 11, color: 'var(--clr-text-3)', fontWeight: 600 }}>{s.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <h2 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: 16 }}>Delivery History</h2>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--clr-text-3)' }}>Loading…</div>
      ) : deliveries.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '60px 0', border: '2px dashed var(--clr-border)', borderRadius: 14, color: 'var(--clr-text-3)' }}>
          <div style={{ fontSize: 40, marginBottom: 8 }}>📭</div>
          No deliveries recorded yet.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {deliveries.map(d => (
            <div key={d.id} style={{
              background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 12,
              borderLeft: `3px solid ${d.status === 'DELIVERED' ? '#22c55e' : d.status === 'FAILED' ? '#ef4444' : '#f59e0b'}`,
              overflow: 'hidden',
            }}>
              <div style={{ padding: '16px 20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <StatusBadge status={d.status} />
                    <span style={{ fontWeight: 600, fontSize: 13 }}>{d.event}</span>
                    <HttpBadge code={d.httpStatus} />
                  </div>
                  <div style={{ display: 'flex', gap: 16, fontSize: 12, color: 'var(--clr-text-3)', alignItems: 'center' }}>
                    <span>Attempt #{d.attempt}</span>
                    <span>{fmtMs(d.durationMs)}</span>
                    <span>{fmtDate(d.createdAt)}</span>
                    {d.status === 'FAILED' && (
                      <button
                        onClick={() => handleRetry(d)}
                        disabled={retrying === d.id}
                        style={{ padding: '4px 12px', background: '#4f72fa22', color: '#4f72fa', border: '1px solid #4f72fa44', borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                      >
                        {retrying === d.id ? '⏳' : '↺ Retry'}
                      </button>
                    )}
                    {d.status === 'DELIVERED' && d.deliveredAt && (
                      <span style={{ color: '#22c55e', fontSize: 12 }}>✓ {fmtDate(d.deliveredAt)}</span>
                    )}
                    {d.nextRetryAt && (
                      <span style={{ color: '#f59e0b' }}>Next retry: {fmtDate(d.nextRetryAt)}</span>
                    )}
                  </div>
                </div>
                <PayloadViewer label="Payload" data={d.payload} />
                {d.response && <PayloadViewer label="Response" data={d.response} />}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {total > LIMIT && (
        <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginTop: 24 }}>
          <button
            onClick={() => setOffset(o => Math.max(0, o - LIMIT))}
            disabled={offset === 0}
            style={{ padding: '8px 18px', borderRadius: 8, border: '1px solid var(--clr-border)', background: 'transparent', color: 'var(--clr-text-2)', cursor: 'pointer', fontWeight: 600, opacity: offset === 0 ? 0.4 : 1 }}
          >← Prev</button>
          <span style={{ display: 'flex', alignItems: 'center', color: 'var(--clr-text-3)', fontSize: 13 }}>
            {offset + 1}–{Math.min(offset + LIMIT, total)} of {total}
          </span>
          <button
            onClick={() => setOffset(o => o + LIMIT)}
            disabled={offset + LIMIT >= total}
            style={{ padding: '8px 18px', borderRadius: 8, border: '1px solid var(--clr-border)', background: 'transparent', color: 'var(--clr-text-2)', cursor: 'pointer', fontWeight: 600, opacity: offset + LIMIT >= total ? 0.4 : 1 }}
          >Next →</button>
        </div>
      )}
    </div>
  );
}
