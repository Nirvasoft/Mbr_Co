import React, { useState, useEffect } from 'react';
import { useAuthStore } from '../../store/auth.store';
import { authApi } from '../../api/auth.api';
import type { UserDevice, UserSession } from '../../types/auth.types';

function deviceIcon(type: string) {
  const icons: Record<string, string> = {
    DESKTOP: '🖥️', MOBILE: '📱', TABLET: '📲', API: '🔧',
  };
  return icons[type] || '💻';
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1)  return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24)  return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function DeviceManagementPage() {
  const { user } = useAuthStore();
  const [devices, setDevices]   = useState<UserDevice[]>([]);
  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [loading, setLoading]   = useState(true);
  const [tab, setTab]           = useState<'devices' | 'sessions'>('devices');

  useEffect(() => {
    (async () => {
      try {
        const [d, s] = await Promise.all([authApi.getDevices(), authApi.getSessions()]);
        setDevices(d);
        setSessions(s);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const removeDevice = async (id: string) => {
    if (!confirm('Remove this device? You will need to verify again from this device.')) return;
    await authApi.removeDevice(id);
    setDevices((prev) => prev.filter((d) => d.id !== id));
  };

  const revokeSession = async (id: string) => {
    if (!confirm('Revoke this session? That device will be logged out.')) return;
    await authApi.revokeSession(id);
    setSessions((prev) => prev.filter((s) => s.id !== id));
  };

  return (
    <div className="page-container">
      <div style={{ maxWidth: 720, margin: '0 auto' }}>
        <div className="page-header">
          <h1 className="page-title">Devices &amp; Sessions</h1>
          <p className="page-subtitle">
            Manage where you're logged in and which devices are trusted.
          </p>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem' }}>
          {(['devices', 'sessions'] as const).map((t) => (
            <button
              key={t}
              id={`tab-${t}`}
              onClick={() => setTab(t)}
              style={{
                padding: '0.5rem 1.25rem',
                borderRadius: 'var(--r-full)',
                border: '1px solid',
                borderColor: tab === t ? 'var(--clr-primary)' : 'var(--clr-border)',
                background: tab === t ? 'rgba(79,114,250,0.12)' : 'transparent',
                color: tab === t ? 'var(--clr-primary)' : 'var(--clr-text-3)',
                fontWeight: 500,
                fontSize: '0.875rem',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                textTransform: 'capitalize',
              }}
            >
              {t}
            </button>
          ))}
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--clr-text-3)' }}>
            <span className="btn-spinner" style={{ display: 'inline-block', width: 28, height: 28, borderWidth: 3 }} />
          </div>
        ) : tab === 'devices' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {devices.length === 0 && (
              <div className="card" style={{ textAlign: 'center', color: 'var(--clr-text-3)', padding: '2rem' }}>
                No devices found.
              </div>
            )}
            {devices.map((device) => (
              <div className="device-card" key={device.id} id={`device-${device.id}`}>
                <div className="device-icon">{deviceIcon(device.deviceType)}</div>
                <div className="device-info">
                  <div className="device-name">
                    {device.deviceName || `${device.osName || ''} ${device.browserName || ''}`.trim() || 'Unknown Device'}
                  </div>
                  <div className="device-meta">Last seen {timeAgo(device.lastSeenAt)}</div>
                  <div className="device-badges">
                    {device.isTrusted && <span className="badge badge-trusted">✓ Trusted</span>}
                  </div>
                </div>
                <button
                  id={`remove-device-${device.id}`}
                  onClick={() => removeDevice(device.id)}
                  style={{
                    background: 'rgba(239,68,68,0.08)',
                    border: '1px solid rgba(239,68,68,0.2)',
                    color: 'var(--clr-danger)',
                    borderRadius: 'var(--r-md)',
                    padding: '0.4rem 0.875rem',
                    fontSize: '0.8125rem',
                    fontWeight: 500,
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    flexShrink: 0,
                  }}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {sessions.length === 0 && (
              <div className="card" style={{ textAlign: 'center', color: 'var(--clr-text-3)', padding: '2rem' }}>
                No active sessions found.
              </div>
            )}
            {sessions.map((session) => (
              <div className="device-card" key={session.id} id={`session-${session.id}`}>
                <div className="device-icon">🔐</div>
                <div className="device-info">
                  <div className="device-name">
                    {session.device
                      ? `${session.device.osName || ''} ${session.device.browserName || ''}`.trim()
                      : session.userAgent?.slice(0, 40) || 'Unknown session'}
                  </div>
                  <div className="device-meta">
                    IP: {session.ipAddress} · Active {timeAgo(session.lastActivityAt)}
                  </div>
                  <div className="device-badges">
                    <span className="badge badge-current">● Active</span>
                  </div>
                </div>
                <button
                  id={`revoke-session-${session.id}`}
                  onClick={() => revokeSession(session.id)}
                  style={{
                    background: 'rgba(239,68,68,0.08)',
                    border: '1px solid rgba(239,68,68,0.2)',
                    color: 'var(--clr-danger)',
                    borderRadius: 'var(--r-md)',
                    padding: '0.4rem 0.875rem',
                    fontSize: '0.8125rem',
                    fontWeight: 500,
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    flexShrink: 0,
                  }}
                >
                  Revoke
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
