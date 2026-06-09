import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { integrationApi, WebhookEndpoint } from '../../api/integration.api';

// ─── Event badge colours ──────────────────────────────────────
const EVENT_COLORS: Record<string, string> = {
  COO_ISSUED: '#4f72fa', COO_APPROVED: '#22c55e', COO_REJECTED: '#ef4444',
  COO_SUBMITTED: '#8b5cf6', PAYMENT_RECEIVED: '#f59e0b', PAYMENT_FAILED: '#ef4444',
  MEMBERSHIP_APPROVED: '#22c55e', MEMBERSHIP_EXPIRED: '#f97316',
  CERTIFICATE_REVOKED: '#dc2626', SLA_BREACHED: '#f97316',
};

// ─── Helpers ──────────────────────────────────────────────────
function StatusDot({ active }: { active: boolean }) {
  return (
    <span style={{
      display: 'inline-block', width: 8, height: 8, borderRadius: '50%',
      background: active ? '#22c55e' : '#6b7280', marginRight: 6,
      boxShadow: active ? '0 0 6px rgba(34,197,94,0.6)' : 'none',
    }} />
  );
}

function DeliveryBadge({ status }: { status: string }) {
  const color = status === 'DELIVERED' ? '#22c55e' : status === 'FAILED' ? '#ef4444' : '#f59e0b';
  return (
    <span style={{ fontSize: 11, fontWeight: 600, color, background: color + '22', padding: '2px 8px', borderRadius: 20 }}>
      {status}
    </span>
  );
}

const ALL_EVENTS = [
  'COO_ISSUED', 'COO_APPROVED', 'COO_REJECTED', 'COO_SUBMITTED', 'COO_REWORK_REQUIRED',
  'PAYMENT_RECEIVED', 'PAYMENT_FAILED', 'MEMBERSHIP_APPROVED', 'MEMBERSHIP_REJECTED',
  'MEMBERSHIP_EXPIRED', 'MEMBERSHIP_EXPIRY_REMINDER', 'CERTIFICATE_REVOKED',
  'SLA_BREACHED', 'KYC_APPROVED', 'KYC_REJECTED',
];

// ─── Modal ────────────────────────────────────────────────────
interface ModalProps {
  endpoint?: WebhookEndpoint | null;
  onClose: () => void;
  onSaved: () => void;
}

function WebhookModal({ endpoint, onClose, onSaved }: ModalProps) {
  const editing = !!endpoint;
  const [url, setUrl] = useState(endpoint?.url ?? '');
  const [events, setEvents] = useState<string[]>(endpoint?.events ?? []);
  const [description, setDescription] = useState(endpoint?.description ?? '');
  const [maxAttempts, setMaxAttempts] = useState(endpoint?.retryPolicy?.maxAttempts ?? 3);
  const [backoffSeconds, setBackoffSeconds] = useState(endpoint?.retryPolicy?.backoffSeconds ?? 60);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  function toggleEvent(e: string) {
    setEvents(prev => prev.includes(e) ? prev.filter(x => x !== e) : [...prev, e]);
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    if (!url || events.length === 0) { setErr('URL and at least one event are required.'); return; }
    setSaving(true);
    try {
      const payload = { url, events: events as any[], description, retryPolicy: { maxAttempts, backoffSeconds } };
      if (editing) await integrationApi.updateWebhook(endpoint!.id, payload);
      else await integrationApi.createWebhook(payload);
      onSaved();
    } catch (e: any) {
      setErr(e.response?.data?.message ?? 'Failed to save webhook.');
    } finally { setSaving(false); }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999, backdropFilter: 'blur(4px)' }}>
      <form onSubmit={submit} style={{ background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 16, width: '100%', maxWidth: 600, padding: 32, maxHeight: '90vh', overflowY: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700 }}>{editing ? 'Edit Webhook' : 'New Webhook Endpoint'}</h2>
          <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--clr-text-3)', fontSize: 20, cursor: 'pointer' }}>✕</button>
        </div>

        {err && <div style={{ background: '#ef444422', border: '1px solid #ef4444', borderRadius: 8, padding: '10px 14px', color: '#ef4444', fontSize: 13, marginBottom: 16 }}>{err}</div>}

        <label style={lbl}>Endpoint URL *</label>
        <input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://your-server.com/webhooks/coo" style={inp} />

        <label style={lbl}>Description</label>
        <input value={description} onChange={e => setDescription(e.target.value)} placeholder="e.g. ERP integration endpoint" style={inp} />

        <label style={lbl}>Subscribe to Events *</label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
          {ALL_EVENTS.map(ev => (
            <button key={ev} type="button" onClick={() => toggleEvent(ev)} style={{
              padding: '4px 12px', borderRadius: 20, fontSize: 12, fontWeight: 600, cursor: 'pointer',
              border: events.includes(ev) ? '1.5px solid #4f72fa' : '1.5px solid var(--clr-border)',
              background: events.includes(ev) ? '#4f72fa22' : 'transparent',
              color: events.includes(ev) ? '#4f72fa' : 'var(--clr-text-3)',
              transition: 'all 0.15s',
            }}>{ev}</button>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 24 }}>
          <div>
            <label style={lbl}>Max Retry Attempts</label>
            <input type="number" min={1} max={10} value={maxAttempts} onChange={e => setMaxAttempts(+e.target.value)} style={inp} />
          </div>
          <div>
            <label style={lbl}>Backoff (seconds)</label>
            <input type="number" min={10} max={3600} value={backoffSeconds} onChange={e => setBackoffSeconds(+e.target.value)} style={inp} />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
          <button type="button" onClick={onClose} style={{ ...btnGhost }}>Cancel</button>
          <button type="submit" disabled={saving} style={{ ...btnPrimary, opacity: saving ? 0.7 : 1 }}>{saving ? 'Saving…' : editing ? 'Save Changes' : 'Create Endpoint'}</button>
        </div>
      </form>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────
export default function WebhooksPage() {
  const [endpoints, setEndpoints] = useState<WebhookEndpoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<'new' | WebhookEndpoint | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [toast, setToast] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await integrationApi.listWebhooks();
      setEndpoints(data);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  }

  async function handleToggle(ep: WebhookEndpoint) {
    await integrationApi.updateWebhook(ep.id, { isActive: !ep.isActive } as any);
    load();
  }

  async function handleDelete(ep: WebhookEndpoint) {
    if (!confirm(`Delete webhook endpoint "${ep.url}"? All delivery history will be removed.`)) return;
    await integrationApi.deleteWebhook(ep.id);
    showToast('Endpoint deleted.');
    load();
  }

  async function handleTest(ep: WebhookEndpoint) {
    setTestingId(ep.id);
    try {
      await integrationApi.testWebhook(ep.id);
      showToast('Test payload sent! Check delivery history.');
    } catch { showToast('Failed to send test payload.'); }
    finally { setTestingId(null); }
  }

  async function handleRotate(ep: WebhookEndpoint) {
    if (!confirm('Rotate signing secret? The old secret will be invalidated immediately.')) return;
    const result = await integrationApi.rotateSecret(ep.id);
    alert(`New secret (save it — shown only once):\n\n${result.secret}`);
  }

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: '32px 24px' }}>
      {/* Toast */}
      {toast && (
        <div style={{ position: 'fixed', top: 24, right: 24, background: '#22c55e', color: '#fff', padding: '12px 20px', borderRadius: 10, fontWeight: 600, fontSize: 14, zIndex: 9999, boxShadow: '0 4px 20px rgba(0,0,0,0.3)', animation: 'fadeIn 0.2s ease' }}>
          {toast}
        </div>
      )}

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 32 }}>
        <div>
          <h1 style={{ margin: '0 0 6px', fontSize: '1.75rem', fontWeight: 800 }}>🔗 Webhooks</h1>
          <p style={{ margin: 0, color: 'var(--clr-text-3)', fontSize: 14 }}>Outbound event webhooks — push COO lifecycle events to your systems in real time.</p>
        </div>
        <button onClick={() => setModal('new')} style={btnPrimary}>+ New Endpoint</button>
      </div>

      {/* Info banner */}
      <div style={{ background: 'linear-gradient(135deg, #4f72fa18, #8b5cf618)', border: '1px solid #4f72fa33', borderRadius: 12, padding: '16px 20px', marginBottom: 28, display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <span style={{ fontSize: 20 }}>ℹ️</span>
        <div>
          <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 4 }}>HMAC Signature Verification</div>
          <div style={{ fontSize: 13, color: 'var(--clr-text-3)' }}>Every request includes an <code style={{ background: '#ffffff18', padding: '1px 6px', borderRadius: 4 }}>X-Webhook-Signature</code> header with format <code style={{ background: '#ffffff18', padding: '1px 6px', borderRadius: 4 }}>sha256=&lt;hmac&gt;</code>. Verify using your endpoint secret to ensure authenticity.</div>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div style={loadingBox}>Loading webhooks…</div>
      ) : endpoints.length === 0 ? (
        <div style={emptyBox}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>📡</div>
          <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 6 }}>No webhook endpoints</div>
          <div style={{ color: 'var(--clr-text-3)', fontSize: 14, marginBottom: 20 }}>Create your first endpoint to start receiving real-time events.</div>
          <button onClick={() => setModal('new')} style={btnPrimary}>Create Endpoint</button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {endpoints.map(ep => {
            const lastDel = ep.deliveries?.[0];
            return (
              <div key={ep.id} style={{ background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 14, padding: '20px 24px', transition: 'border-color 0.2s', borderLeft: `3px solid ${ep.isActive ? '#4f72fa' : '#374151'}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <StatusDot active={ep.isActive} />
                      <code style={{ fontSize: 14, fontWeight: 600, color: 'var(--clr-text)' }}>{ep.url}</code>
                    </div>
                    {ep.description && <div style={{ fontSize: 13, color: 'var(--clr-text-3)', marginBottom: 8 }}>{ep.description}</div>}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                      {ep.events.slice(0, 6).map(ev => (
                        <span key={ev} style={{ fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20, background: (EVENT_COLORS[ev] ?? '#6b7280') + '22', color: EVENT_COLORS[ev] ?? '#6b7280' }}>{ev}</span>
                      ))}
                      {ep.events.length > 6 && <span style={{ fontSize: 11, color: 'var(--clr-text-3)' }}>+{ep.events.length - 6} more</span>}
                    </div>
                    <div style={{ display: 'flex', gap: 16, fontSize: 12, color: 'var(--clr-text-3)' }}>
                      <span>Retry: {ep.retryPolicy.maxAttempts}× / {ep.retryPolicy.backoffSeconds}s</span>
                      {lastDel && <span>Last delivery: <DeliveryBadge status={lastDel.status} /></span>}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <Link to={`/admin/integration/webhooks/${ep.id}`} style={{ ...btnGhost, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', fontSize: 13 }}>📋 History</Link>
                    <button onClick={() => handleTest(ep)} disabled={testingId === ep.id} style={{ ...btnGhost, fontSize: 13 }}>{testingId === ep.id ? '⏳' : '🚀 Test'}</button>
                    <button onClick={() => setModal(ep)} style={{ ...btnGhost, fontSize: 13 }}>✏️ Edit</button>
                    <button onClick={() => handleRotate(ep)} style={{ ...btnGhost, fontSize: 13 }}>🔄 Secret</button>
                    <button onClick={() => handleToggle(ep)} style={{ ...btnGhost, fontSize: 13 }}>{ep.isActive ? '⏸ Disable' : '▶ Enable'}</button>
                    <button onClick={() => handleDelete(ep)} style={{ ...btnDanger, fontSize: 13 }}>🗑</button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modal && (
        <WebhookModal
          endpoint={modal === 'new' ? null : modal}
          onClose={() => setModal(null)}
          onSaved={() => { setModal(null); load(); showToast('Webhook saved!'); }}
        />
      )}
    </div>
  );
}

// ─── Shared styles ────────────────────────────────────────────
const lbl: React.CSSProperties = { display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--clr-text-2)', marginBottom: 6 };
const inp: React.CSSProperties = { width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--clr-border)', background: 'var(--clr-bg)', color: 'var(--clr-text)', fontSize: 14, marginBottom: 16, boxSizing: 'border-box' };
const btnPrimary: React.CSSProperties = { padding: '10px 20px', background: 'linear-gradient(135deg,#4f72fa,#8b5cf6)', color: '#fff', border: 'none', borderRadius: 10, fontWeight: 700, fontSize: 14, cursor: 'pointer' };
const btnGhost: React.CSSProperties = { padding: '8px 14px', background: 'transparent', color: 'var(--clr-text-2)', border: '1px solid var(--clr-border)', borderRadius: 8, fontWeight: 600, cursor: 'pointer' };
const btnDanger: React.CSSProperties = { padding: '8px 12px', background: '#ef444422', color: '#ef4444', border: '1px solid #ef444444', borderRadius: 8, fontWeight: 600, cursor: 'pointer' };
const loadingBox: React.CSSProperties = { textAlign: 'center', padding: '60px 0', color: 'var(--clr-text-3)' };
const emptyBox: React.CSSProperties = { textAlign: 'center', padding: '60px 24px', border: '2px dashed var(--clr-border)', borderRadius: 16 };
