import React, { useState, useEffect, useCallback } from 'react';
import { useAuthStore } from '../../store/auth.store';
import {
  notificationsApi, Notification, NotifChannel, NotifStatus,
} from '../../api/notifications.api';

// ============================================================
// Helpers
// ============================================================

const CHANNEL_ICONS: Record<NotifChannel, string> = {
  EMAIL: '📧', SMS: '💬', PUSH: '🔔', IN_APP: '🖥️', WHATSAPP: '📱',
};

const EVENT_LABELS: Record<string, string> = {
  USER_REGISTERED: 'User Registered', USER_MFA_OTP: 'MFA Code', PASSWORD_RESET: 'Password Reset',
  MEMBERSHIP_APPLIED: 'Membership Applied', MEMBERSHIP_APPROVED: 'Membership Approved',
  MEMBERSHIP_REJECTED: 'Membership Rejected', MEMBERSHIP_EXPIRY_REMINDER: 'Membership Expiry Reminder',
  MEMBERSHIP_EXPIRED: 'Membership Expired',
  COO_SUBMITTED: 'COO Submitted', COO_APPROVED: 'COO Approved', COO_REJECTED: 'COO Rejected',
  COO_ISSUED: 'COO Issued', COO_REWORK_REQUIRED: 'Rework Required',
  PAYMENT_RECEIVED: 'Payment Received', PAYMENT_FAILED: 'Payment Failed',
  DOCUMENT_REQUIRED: 'Document Required', SLA_BREACHED: 'SLA Breached',
  TASK_ASSIGNED: 'Task Assigned', CERTIFICATE_REVOKED: 'Certificate Revoked',
  KYC_APPROVED: 'KYC Approved', KYC_REJECTED: 'KYC Rejected',
};

const STATUS_STYLES: Record<NotifStatus, { bg: string; color: string }> = {
  PENDING: { bg: 'rgba(251,191,36,0.12)', color: '#fbbf24' },
  SENT:    { bg: 'rgba(79,114,250,0.12)', color: '#4f72fa' },
  READ:    { bg: 'rgba(100,116,139,0.12)', color: '#64748b' },
  FAILED:  { bg: 'rgba(239,68,68,0.12)', color: '#f87171' },
  CANCELLED: { bg: 'rgba(100,116,139,0.12)', color: '#64748b' },
};

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

const CHANNEL_TABS: (NotifChannel | 'ALL')[] = ['ALL', 'IN_APP', 'EMAIL', 'SMS', 'PUSH', 'WHATSAPP'];

// ============================================================
// Notification Row
// ============================================================

function NotifRow({ notif, onMarkRead }: { notif: Notification; onMarkRead: (id: string) => void }) {
  const isUnread = notif.status === 'PENDING' || notif.status === 'SENT';
  const s = STATUS_STYLES[notif.status];

  return (
    <div
      id={`notif-${notif.id}`}
      onClick={() => isUnread && onMarkRead(notif.id)}
      style={{
        display: 'flex', gap: '1rem', padding: '1rem 1.25rem',
        borderBottom: '1px solid rgba(255,255,255,0.05)',
        cursor: isUnread ? 'pointer' : 'default',
        background: isUnread ? 'rgba(79,114,250,0.04)' : 'transparent',
        transition: 'background 0.15s',
        alignItems: 'flex-start',
      }}
    >
      {/* Unread dot */}
      <div style={{ paddingTop: 4, width: 8, flexShrink: 0 }}>
        {isUnread && <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#4f72fa' }} />}
      </div>

      {/* Channel icon */}
      <div style={{ fontSize: '1.25rem', flexShrink: 0 }}>{CHANNEL_ICONS[notif.channel]}</div>

      {/* Content */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', marginBottom: '0.25rem' }}>
          <div style={{ fontWeight: isUnread ? 700 : 500, fontSize: '0.875rem', color: 'var(--clr-text, #e6edf3)' }}>
            {notif.subject || EVENT_LABELS[notif.event] || notif.event}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'rgba(230,237,243,0.35)', flexShrink: 0 }}>
            {timeAgo(notif.createdAt)}
          </div>
        </div>
        <div style={{ fontSize: '0.8125rem', color: 'rgba(230,237,243,0.5)', lineHeight: 1.5, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' as any }}>
          {notif.body.replace(/<[^>]+>/g, '')}
        </div>
        <div style={{ marginTop: '0.375rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'rgba(230,237,243,0.4)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            {EVENT_LABELS[notif.event] || notif.event}
          </span>
          <span style={{ padding: '0.1rem 0.45rem', borderRadius: 100, fontSize: '0.65rem', fontWeight: 700, background: s.bg, color: s.color }}>
            {notif.status}
          </span>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// Main Page
// ============================================================

export default function NotificationsPage() {
  const { accessToken: token } = useAuthStore() as any;

  const [notifs, setNotifs] = useState<Notification[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [channelTab, setChannelTab] = useState<NotifChannel | 'ALL'>('ALL');
  const [unreadCount, setUnreadCount] = useState(0);
  const [markingAll, setMarkingAll] = useState(false);

  const load = useCallback(async (p = 1) => {
    
    setLoading(true); setError('');
    try {
      const result = await notificationsApi.list({
        channel: channelTab === 'ALL' ? undefined : channelTab,
        page: p, limit: 20,
      });
      setNotifs(result.items);
      setTotal(result.total);
      setPages(result.pages);
      setPage(p);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [channelTab]);

  const loadUnread = useCallback(async () => {
    
    try {
      const r = await notificationsApi.getUnreadCount();
      setUnreadCount(r.count);
    } catch {}
  }, []);

  useEffect(() => { load(1); loadUnread(); }, [load, loadUnread]);

  const handleMarkRead = useCallback(async (id: string) => {
    try {
      await notificationsApi.markRead(id);
      setNotifs(prev => prev.map(n => n.id === id ? { ...n, status: 'READ', readAt: new Date().toISOString() } : n));
      setUnreadCount(c => Math.max(0, c - 1));
    } catch {}
  }, []);

  const handleMarkAll = async () => {
    setMarkingAll(true);
    try {
      await notificationsApi.markAllRead();
      setNotifs(prev => prev.map(n => ({ ...n, status: 'READ' as NotifStatus, readAt: new Date().toISOString() })));
      setUnreadCount(0);
    } catch {}
    setMarkingAll(false);
  };

  return (
    <>
      <style>{`
        @keyframes spin { to{transform:rotate(360deg)} }
        @keytml fadeUp { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:translateY(0)} }
        .notif-row:hover { background: rgba(79,114,250,0.06) !important; }
        .ch-tab { border:none; background:transparent; cursor:pointer; padding:0.5rem 0.875rem; border-radius:8px; font-family:inherit; font-size:0.8125rem; font-weight:600; transition:all 0.15s; }
        .ch-tab:hover { background:rgba(255,255,255,0.06); }
      `}</style>

      <div className="page-container" style={{ animation: 'fadeUp 0.3s ease', maxWidth: 820 }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
          <div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: '0 0 0.25rem', display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
              🔔 Notifications
              {unreadCount > 0 && (
                <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: '#4f72fa', color: '#fff', fontSize: '0.7rem', fontWeight: 800, borderRadius: 100, minWidth: 20, height: 20, padding: '0 5px' }}>
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </h1>
            <p style={{ margin: 0, color: 'rgba(230,237,243,0.45)', fontSize: '0.875rem' }}>{total} notification{total !== 1 ? 's' : ''} total</p>
          </div>
          {unreadCount > 0 && (
            <button id="mark-all-read" onClick={handleMarkAll} disabled={markingAll} style={{ padding: '0.625rem 1.25rem', background: 'rgba(79,114,250,0.12)', border: '1px solid rgba(79,114,250,0.25)', borderRadius: 9, color: '#4f72fa', fontWeight: 700, fontSize: '0.8125rem', cursor: 'pointer', fontFamily: 'inherit', opacity: markingAll ? 0.6 : 1 }}>
              {markingAll ? 'Marking…' : 'Mark all read'}
            </button>
          )}
        </div>

        {/* Channel tabs */}
        <div style={{ display: 'flex', gap: '0.25rem', marginBottom: '1rem', background: 'rgba(255,255,255,0.03)', borderRadius: 10, padding: '0.25rem', flexWrap: 'wrap' }}>
          {CHANNEL_TABS.map(ch => (
            <button key={ch} id={`tab-${ch}`} className="ch-tab" onClick={() => setChannelTab(ch)}
              style={{ color: channelTab === ch ? '#fff' : 'rgba(230,237,243,0.45)', background: channelTab === ch ? 'linear-gradient(135deg,#4f72fa,#7c5cfc)' : undefined }}>
              {ch === 'ALL' ? 'All' : `${CHANNEL_ICONS[ch as NotifChannel]} ${ch}`}
            </button>
          ))}
        </div>

        {error && <div style={{ padding: '0.875rem', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 10, color: '#f87171', fontSize: '0.875rem', marginBottom: '1rem' }}>{error}</div>}

        {/* Notification list */}
        <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 16, overflow: 'hidden' }}>
          {loading ? (
            <div style={{ padding: '3rem', textAlign: 'center' }}>
              <div style={{ width: 36, height: 36, border: '3px solid rgba(79,114,250,0.2)', borderTopColor: '#4f72fa', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto' }} />
            </div>
          ) : notifs.length === 0 ? (
            <div style={{ padding: '3rem', textAlign: 'center' }}>
              <div style={{ fontSize: '2.5rem', marginBottom: '0.75rem' }}>🔕</div>
              <p style={{ color: 'rgba(230,237,243,0.35)', margin: 0, fontSize: '0.875rem' }}>No notifications yet</p>
            </div>
          ) : (
            notifs.map(n => (
              <NotifRow key={n.id} notif={n} onMarkRead={handleMarkRead} />
            ))
          )}
        </div>

        {/* Pagination */}
        {pages > 1 && (
          <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem', marginTop: '1.25rem' }}>
            <button disabled={page === 1} onClick={() => load(page - 1)} style={{ padding: '0.5rem 1rem', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, color: 'rgba(230,237,243,0.7)', cursor: page === 1 ? 'not-allowed' : 'pointer', fontFamily: 'inherit', fontSize: '0.875rem', opacity: page === 1 ? 0.5 : 1 }}>← Prev</button>
            <span style={{ padding: '0.5rem 1rem', fontSize: '0.875rem', color: 'rgba(230,237,243,0.5)' }}>Page {page} of {pages}</span>
            <button disabled={page === pages} onClick={() => load(page + 1)} style={{ padding: '0.5rem 1rem', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, color: 'rgba(230,237,243,0.7)', cursor: page === pages ? 'not-allowed' : 'pointer', fontFamily: 'inherit', fontSize: '0.875rem', opacity: page === pages ? 0.5 : 1 }}>Next →</button>
          </div>
        )}
      </div>
    </>
  );
}
