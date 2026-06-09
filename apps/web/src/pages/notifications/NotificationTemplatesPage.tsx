import React, { useState, useEffect, useCallback } from 'react';
import { useAuthStore } from '../../store/auth.store';
import {
  notifTemplatesApi, NotificationTemplate, NotifChannel, NotificationEvent,
} from '../../api/notifications.api';

// ============================================================
// Constants
// ============================================================

const ALL_EVENTS: NotificationEvent[] = [
  'USER_REGISTERED', 'USER_MFA_OTP', 'PASSWORD_RESET',
  'MEMBERSHIP_APPLIED', 'MEMBERSHIP_APPROVED', 'MEMBERSHIP_REJECTED',
  'MEMBERSHIP_EXPIRY_REMINDER', 'MEMBERSHIP_EXPIRED',
  'COO_SUBMITTED', 'COO_APPROVED', 'COO_REJECTED', 'COO_ISSUED', 'COO_REWORK_REQUIRED',
  'PAYMENT_RECEIVED', 'PAYMENT_FAILED', 'DOCUMENT_REQUIRED',
  'SLA_BREACHED', 'TASK_ASSIGNED', 'CERTIFICATE_REVOKED', 'KYC_APPROVED', 'KYC_REJECTED',
];

const ALL_CHANNELS: NotifChannel[] = ['EMAIL', 'SMS', 'PUSH', 'IN_APP', 'WHATSAPP'];

const CHANNEL_ICON: Record<NotifChannel, string> = {
  EMAIL: '📧', SMS: '💬', PUSH: '🔔', IN_APP: '🖥️', WHATSAPP: '📱',
};

const CHANNEL_COLOR: Record<NotifChannel, string> = {
  EMAIL: '#4f72fa', SMS: '#22d3ee', PUSH: '#a78bfa', IN_APP: '#4ade80', WHATSAPP: '#34d399',
};

const INPUT_STYLE: React.CSSProperties = {
  padding: '0.625rem 0.875rem', background: 'rgba(255,255,255,0.05)',
  border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8,
  color: '#e6edf3', fontSize: '0.875rem', fontFamily: 'inherit', width: '100%', boxSizing: 'border-box',
};

const TA_STYLE: React.CSSProperties = {
  ...INPUT_STYLE, minHeight: 120, resize: 'vertical', fontFamily: 'monospace', fontSize: '0.8125rem',
};

// ============================================================
// Template Form Modal
// ============================================================

type Lang = 'en' | 'zh';

function TemplateModal({
  initial, onClose, onSaved,
}: { initial?: NotificationTemplate; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState<Partial<NotificationTemplate>>({
    code: '', event: 'COO_ISSUED', channel: 'EMAIL', isActive: true, variables: [],
    subject: { en: '', zh: '' }, bodyHtml: { en: '', zh: '' },
    bodySms: { en: '' }, bodyPush: { en: '' },
    ...(initial ?? {}),
  });
  const [lang, setLang] = useState<Lang>('en');
  const [activeBodyTab, setActiveBodyTab] = useState<'html' | 'sms' | 'push'>('html');
  const [varInput, setVarInput] = useState((initial?.variables ?? []).join(', '));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function setJson(field: 'subject' | 'bodyHtml' | 'bodySms' | 'bodyPush', value: string) {
    setForm(f => ({ ...f, [field]: { ...(f[field] as any ?? {}), [lang]: value } }));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      const payload = {
        ...form,
        variables: varInput.split(',').map(v => v.trim()).filter(Boolean),
      };
      if (initial?.id) {
        await notifTemplatesApi.update(initial.id, payload);
      } else {
        await notifTemplatesApi.create(payload);
      }
      onSaved();
    } catch (e: any) { setError(e.message ?? 'Save failed'); }
    finally { setLoading(false); }
  }

  const getBody = (field: 'subject' | 'bodyHtml' | 'bodySms' | 'bodyPush') =>
    ((form[field] ?? {}) as any)[lang] ?? '';

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 500, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '2rem 1rem', overflowY: 'auto' }}>
      <div style={{ background: '#161b2e', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 20, padding: '2rem', width: '100%', maxWidth: 680, position: 'relative', marginTop: 20 }}>
        <button onClick={onClose} style={{ position: 'absolute', top: 16, right: 16, background: 'none', border: 'none', color: 'rgba(230,237,243,0.4)', fontSize: '1.25rem', cursor: 'pointer' }}>✕</button>
        <h2 style={{ fontWeight: 800, fontSize: '1.125rem', marginBottom: '1.5rem' }}>
          {initial ? 'Edit' : 'New'} Notification Template
        </h2>

        {error && <div style={{ marginBottom: '1rem', padding: '0.75rem', background: 'rgba(220,53,69,0.1)', border: '1px solid rgba(220,53,69,0.25)', borderRadius: 8, color: '#f87171', fontSize: '0.8125rem' }}>{error}</div>}

        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Code + Active */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '1rem', alignItems: 'end' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'rgba(230,237,243,0.5)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Template Code</label>
              <input required style={INPUT_STYLE} value={form.code ?? ''} onChange={e => setForm(f => ({ ...f, code: e.target.value }))} placeholder="e.g. COO_ISSUED_EMAIL" />
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', paddingBottom: '0.625rem', fontSize: '0.875rem' }}>
              <input type="checkbox" checked={form.isActive ?? true} onChange={e => setForm(f => ({ ...f, isActive: e.target.checked }))} style={{ accentColor: '#4f72fa', width: 16, height: 16 }} />
              Active
            </label>
          </div>

          {/* Event + Channel */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'rgba(230,237,243,0.5)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Event</label>
              <select required style={INPUT_STYLE} value={form.event ?? ''} onChange={e => setForm(f => ({ ...f, event: e.target.value as NotificationEvent }))}>
                {ALL_EVENTS.map(ev => <option key={ev} value={ev}>{ev}</option>)}
              </select>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'rgba(230,237,243,0.5)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Channel</label>
              <select required style={INPUT_STYLE} value={form.channel ?? ''} onChange={e => setForm(f => ({ ...f, channel: e.target.value as NotifChannel }))}>
                {ALL_CHANNELS.map(ch => <option key={ch} value={ch}>{CHANNEL_ICON[ch]} {ch}</option>)}
              </select>
            </div>
          </div>

          {/* Language tabs */}
          <div style={{ display: 'flex', gap: '0.375rem' }}>
            {(['en', 'zh'] as Lang[]).map(l => (
              <button key={l} type="button" onClick={() => setLang(l)}
                style={{ padding: '0.375rem 1rem', borderRadius: 8, border: 'none', fontFamily: 'inherit', fontWeight: 700, fontSize: '0.8125rem', cursor: 'pointer', background: lang === l ? '#4f72fa' : 'rgba(255,255,255,0.05)', color: lang === l ? '#fff' : 'rgba(230,237,243,0.5)' }}>
                {l === 'en' ? '🇬🇧 English' : '🇨🇳 Chinese'}
              </button>
            ))}
          </div>

          {/* Subject */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
            <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'rgba(230,237,243,0.5)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Subject ({lang})</label>
            <input style={INPUT_STYLE} value={getBody('subject')} onChange={e => setJson('subject', e.target.value)} placeholder="e.g. Your COO {{certificateNo}} has been issued" />
          </div>

          {/* Body tabs */}
          <div>
            <div style={{ display: 'flex', gap: '0.375rem', marginBottom: '0.5rem' }}>
              {(['html', 'sms', 'push'] as const).map(t => (
                <button key={t} type="button" onClick={() => setActiveBodyTab(t)}
                  style={{ padding: '0.3rem 0.75rem', borderRadius: 7, border: 'none', fontFamily: 'inherit', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer', background: activeBodyTab === t ? 'rgba(79,114,250,0.2)' : 'rgba(255,255,255,0.04)', color: activeBodyTab === t ? '#4f72fa' : 'rgba(230,237,243,0.45)', textTransform: 'uppercase' }}>
                  {t === 'html' ? 'HTML Body' : t === 'sms' ? 'SMS Body' : 'Push Body'}
                </button>
              ))}
            </div>

            {activeBodyTab === 'html' && (
              <>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'rgba(230,237,243,0.5)', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'block', marginBottom: '0.375rem' }}>HTML Body ({lang}) — Handlebars</label>
                <textarea style={TA_STYLE} value={getBody('bodyHtml')} onChange={e => setJson('bodyHtml', e.target.value)} placeholder={'<p>Hello {{applicantName}},</p>\n<p>Your COO <strong>{{certificateNo}}</strong> has been issued.</p>'} />
              </>
            )}
            {activeBodyTab === 'sms' && (
              <>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'rgba(230,237,243,0.5)', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'block', marginBottom: '0.375rem' }}>SMS Body ({lang})</label>
                <textarea style={{ ...TA_STYLE, minHeight: 80 }} value={getBody('bodySms')} onChange={e => setJson('bodySms', e.target.value)} placeholder="Your COO {{certificateNo}} has been issued. Download at {{downloadUrl}}" />
              </>
            )}
            {activeBodyTab === 'push' && (
              <>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'rgba(230,237,243,0.5)', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'block', marginBottom: '0.375rem' }}>Push Body ({lang})</label>
                <textarea style={{ ...TA_STYLE, minHeight: 80 }} value={getBody('bodyPush')} onChange={e => setJson('bodyPush', e.target.value)} placeholder="COO {{certificateNo}} issued" />
              </>
            )}
          </div>

          {/* Variables hint */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
            <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'rgba(230,237,243,0.5)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Expected Variables (comma-separated)</label>
            <input style={INPUT_STYLE} value={varInput} onChange={e => setVarInput(e.target.value)} placeholder="applicantName, certificateNo, downloadUrl" />
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
            <button type="submit" disabled={loading} id="template-save"
              style={{ flex: 1, padding: '0.875rem', background: 'linear-gradient(135deg,#4f72fa,#7c5cfc)', border: 'none', borderRadius: 10, color: '#fff', fontWeight: 700, fontSize: '0.9375rem', cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.7 : 1, fontFamily: 'inherit' }}>
              {loading ? 'Saving…' : 'Save Template'}
            </button>
            <button type="button" onClick={onClose}
              style={{ padding: '0.875rem 1.5rem', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, color: 'rgba(230,237,243,0.7)', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================
// Main Page
// ============================================================

export default function NotificationTemplatesPage() {
  const { accessToken: token } = useAuthStore() as any;
  const [templates, setTemplates] = useState<NotificationTemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<NotificationTemplate | undefined>();

  const load = useCallback(async () => {
    
    setLoading(true); setError('');
    try {
      setTemplates(await notifTemplatesApi.list());
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <>
      <style>{`
        @keyframes spin { to{transform:rotate(360deg)} }
        @keyframes fadeUp { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:translateY(0)} }
        .tmpl-row:hover { background:rgba(79,114,250,0.04) !important; }
      `}</style>

      <div className="page-container" style={{ animation: 'fadeUp 0.3s ease' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.75rem' }}>
          <div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: '0 0 0.25rem' }}>✉️ Notification Templates</h1>
            <p style={{ margin: 0, color: 'rgba(230,237,243,0.5)', fontSize: '0.875rem' }}>
              Manage Handlebars templates for every event × channel combination
            </p>
          </div>
          <button id="add-template" onClick={() => { setEditing(undefined); setModalOpen(true); }}
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.75rem 1.5rem', background: 'linear-gradient(135deg,#4f72fa,#7c5cfc)', border: 'none', borderRadius: 10, color: '#fff', fontWeight: 700, fontSize: '0.875rem', cursor: 'pointer', fontFamily: 'inherit' }}>
            + New Template
          </button>
        </div>

        {error && <div style={{ padding: '0.875rem', background: 'rgba(220,53,69,0.1)', border: '1px solid rgba(220,53,69,0.25)', borderRadius: 10, color: '#f87171', fontSize: '0.875rem', marginBottom: '1rem' }}>{error}</div>}

        <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 16, overflow: 'hidden' }}>
          {/* Table header */}
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 2fr 1.2fr 0.8fr 0.7fr 80px', gap: '0.75rem', padding: '0.875rem 1.25rem', borderBottom: '1px solid rgba(255,255,255,0.07)', fontSize: '0.7rem', fontWeight: 700, color: 'rgba(230,237,243,0.4)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            <span>Code</span><span>Event</span><span>Channel</span><span>Variables</span><span>Status</span><span></span>
          </div>

          {loading && (
            <div style={{ padding: '3rem', textAlign: 'center' }}>
              <div style={{ width: 36, height: 36, border: '3px solid rgba(79,114,250,0.2)', borderTopColor: '#4f72fa', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto' }} />
            </div>
          )}

          {!loading && templates.length === 0 && (
            <div style={{ padding: '3rem', textAlign: 'center' }}>
              <div style={{ fontSize: '2.5rem', marginBottom: '0.75rem' }}>📭</div>
              <p style={{ color: 'rgba(230,237,243,0.35)', margin: 0, fontSize: '0.875rem' }}>No templates yet. Create the first one.</p>
            </div>
          )}

          {!loading && templates.map((t, idx) => (
            <div key={t.id} id={`tmpl-row-${idx}`} className="tmpl-row"
              style={{ display: 'grid', gridTemplateColumns: '2fr 2fr 1.2fr 0.8fr 0.7fr 80px', gap: '0.75rem', padding: '0.875rem 1.25rem', borderBottom: '1px solid rgba(255,255,255,0.04)', alignItems: 'center', transition: 'background 0.15s' }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.8125rem', fontFamily: 'monospace', color: '#e6edf3' }}>{t.code}</div>
              </div>
              <div style={{ fontSize: '0.8125rem', color: 'rgba(230,237,243,0.65)' }}>{t.event}</div>
              <div>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.2rem 0.6rem', borderRadius: 100, fontSize: '0.75rem', fontWeight: 700, background: `${CHANNEL_COLOR[t.channel]}20`, color: CHANNEL_COLOR[t.channel] }}>
                  {CHANNEL_ICON[t.channel]} {t.channel}
                </span>
              </div>
              <div style={{ fontSize: '0.75rem', color: 'rgba(230,237,243,0.4)' }}>{t.variables?.length ?? 0} vars</div>
              <div>
                <span style={{ padding: '0.2rem 0.5rem', borderRadius: 100, fontSize: '0.7rem', fontWeight: 700, background: t.isActive ? 'rgba(74,222,128,0.12)' : 'rgba(100,116,139,0.12)', color: t.isActive ? '#4ade80' : '#64748b' }}>
                  {t.isActive ? 'Active' : 'Inactive'}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button onClick={() => { setEditing(t); setModalOpen(true); }}
                  style={{ padding: '0.375rem 0.75rem', background: 'rgba(79,114,250,0.12)', border: '1px solid rgba(79,114,250,0.25)', borderRadius: 7, color: '#4f72fa', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
                  Edit
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {modalOpen && (
        <TemplateModal
          initial={editing}
          onClose={() => setModalOpen(false)}
          onSaved={() => { setModalOpen(false); load(); }}
        />
      )}
    </>
  );
}
