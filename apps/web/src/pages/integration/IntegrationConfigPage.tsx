import React, { useEffect, useState, useCallback } from 'react';
import { integrationApi, IntegrationConfig } from '../../api/integration.api';

// ─── Integration type metadata ────────────────────────────────
const INTEGRATION_META: Record<string, { icon: string; label: string; description: string; fields: { key: string; label: string; type?: string; placeholder?: string }[] }> = {
  CUSTOMS_SYSTEM: {
    icon: '🛂', label: 'Customs System', description: 'Real-time certificate verification API for customs authorities.',
    fields: [
      { key: 'endpoint', label: 'API Endpoint URL', placeholder: 'https://customs.gov/api/verify' },
      { key: 'apiKey', label: 'API Key', type: 'password', placeholder: '••••••••' },
      { key: 'authority', label: 'Authority Code', placeholder: 'MY_CUSTOMS' },
    ],
  },
  ERP_SAP: {
    icon: '🏭', label: 'ERP — SAP', description: 'Sync COO data with SAP S/4HANA or SAP ECC.',
    fields: [
      { key: 'host', label: 'SAP Host', placeholder: 'https://sap.yourcompany.com' },
      { key: 'client', label: 'SAP Client', placeholder: '100' },
      { key: 'username', label: 'Username', placeholder: 'COO_USER' },
      { key: 'password', label: 'Password', type: 'password', placeholder: '••••••••' },
    ],
  },
  ERP_ORACLE: {
    icon: '🔶', label: 'ERP — Oracle', description: 'Sync with Oracle Fusion or Oracle EBS.',
    fields: [
      { key: 'baseUrl', label: 'Oracle Base URL', placeholder: 'https://oracle.yourcompany.com' },
      { key: 'username', label: 'Username' },
      { key: 'password', label: 'Password', type: 'password', placeholder: '••••••••' },
    ],
  },
  SHIPPING_SYSTEM: {
    icon: '🚢', label: 'Shipping System', description: 'Push COO data to freight forwarding / shipping platforms.',
    fields: [
      { key: 'endpoint', label: 'Shipping API URL' },
      { key: 'apiKey', label: 'API Key', type: 'password', placeholder: '••••••••' },
      { key: 'companyCode', label: 'Company Code' },
    ],
  },
  BANKING: {
    icon: '🏦', label: 'Banking / Payment', description: 'Direct bank integration for GIRO or wire transfers.',
    fields: [
      { key: 'bankCode', label: 'Bank Code', placeholder: 'DBS' },
      { key: 'accountNo', label: 'Account Number' },
      { key: 'apiEndpoint', label: 'API Endpoint' },
      { key: 'apiSecret', label: 'API Secret', type: 'password', placeholder: '••••••••' },
    ],
  },
  ASEAN_SW: {
    icon: '🌏', label: 'ASEAN Single Window', description: 'Connect to the ASEAN Single Window for cross-border data exchange.',
    fields: [
      { key: 'swEndpoint', label: 'SW Gateway URL', placeholder: 'https://asw-gateway.asean.org' },
      { key: 'participantId', label: 'Participant ID' },
      { key: 'certPath', label: 'Client Certificate Path' },
      { key: 'certPassword', label: 'Certificate Password', type: 'password', placeholder: '••••••••' },
    ],
  },
  TRADE_MINISTRY: {
    icon: '🏛️', label: 'Trade Ministry', description: 'Integration with national trade ministry portal.',
    fields: [
      { key: 'endpoint', label: 'Ministry API URL' },
      { key: 'clientId', label: 'Client ID' },
      { key: 'clientSecret', label: 'Client Secret', type: 'password', placeholder: '••••••••' },
    ],
  },
};

// ─── Status pill ──────────────────────────────────────────────
function SyncStatus({ status }: { status?: string }) {
  if (!status) return <span style={{ color: 'var(--clr-text-3)', fontSize: 12 }}>Never synced</span>;
  const color = status === 'OK' ? '#22c55e' : status === 'ERROR' ? '#ef4444' : '#f59e0b';
  return <span style={{ fontSize: 12, fontWeight: 700, color }}>{status === 'OK' ? '✓ Connected' : status === 'ERROR' ? '✕ Error' : '⏳ Pending'}</span>;
}

// ─── Config Card ──────────────────────────────────────────────
function ConfigCard({ type, existing, onSaved }: { type: string; existing?: IntegrationConfig; onSaved: () => void }) {
  const meta = INTEGRATION_META[type];
  const [expanded, setExpanded] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [name, setName] = useState(existing?.name ?? meta.label);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [err, setErr] = useState('');
  const [success, setSuccess] = useState('');

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true); setErr(''); setSuccess('');
    try {
      await integrationApi.upsertConfig({ type, name, config: fields });
      setSuccess('Configuration saved.'); setExpanded(false); onSaved();
    } catch (ex: any) { setErr(ex.response?.data?.message ?? 'Failed to save.'); }
    finally { setSaving(false); }
  }

  async function handleToggle() {
    if (!existing) return;
    setToggling(true);
    try { await integrationApi.toggleConfig(type, !existing.isActive); onSaved(); }
    finally { setToggling(false); }
  }

  const isConnected = existing?.syncStatus === 'OK';

  return (
    <div style={{ background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 16, overflow: 'hidden', transition: 'border-color 0.2s', borderTop: existing?.isActive ? '3px solid #4f72fa' : '3px solid var(--clr-border)' }}>
      <div style={{ padding: '20px 24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
            <span style={{ fontSize: 32 }}>{meta.icon}</span>
            <div>
              <div style={{ fontWeight: 700, fontSize: '1rem', marginBottom: 2 }}>{meta.label}</div>
              <div style={{ fontSize: 13, color: 'var(--clr-text-3)', marginBottom: 8 }}>{meta.description}</div>
              <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                {existing ? (
                  <>
                    <SyncStatus status={existing.syncStatus} />
                    {existing.lastSyncAt && <span style={{ fontSize: 12, color: 'var(--clr-text-3)' }}>Last sync: {new Date(existing.lastSyncAt).toLocaleString()}</span>}
                    {existing.syncError && <span style={{ fontSize: 12, color: '#ef4444' }}>{existing.syncError}</span>}
                  </>
                ) : <span style={{ fontSize: 12, color: 'var(--clr-text-3)', fontStyle: 'italic' }}>Not configured</span>}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
            {existing && (
              <button onClick={handleToggle} disabled={toggling} style={{ padding: '6px 14px', borderRadius: 8, border: '1px solid var(--clr-border)', background: 'transparent', color: 'var(--clr-text-2)', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                {toggling ? '⏳' : existing.isActive ? '⏸ Disable' : '▶ Enable'}
              </button>
            )}
            <button onClick={() => setExpanded(e => !e)} style={{ padding: '6px 14px', borderRadius: 8, background: 'linear-gradient(135deg,#4f72fa,#8b5cf6)', color: '#fff', border: 'none', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
              {expanded ? '▲ Close' : existing ? '⚙ Configure' : '+ Connect'}
            </button>
          </div>
        </div>
      </div>

      {expanded && (
        <form onSubmit={handleSave} style={{ borderTop: '1px solid var(--clr-border)', padding: '20px 24px', background: 'var(--clr-bg)' }}>
          {err && <div style={{ background: '#ef444422', border: '1px solid #ef4444', borderRadius: 8, padding: '10px 14px', color: '#ef4444', fontSize: 13, marginBottom: 16 }}>{err}</div>}
          {success && <div style={{ background: '#22c55e22', border: '1px solid #22c55e', borderRadius: 8, padding: '10px 14px', color: '#22c55e', fontSize: 13, marginBottom: 16 }}>{success}</div>}
          <label style={lbl}>Integration Name</label>
          <input value={name} onChange={e => setName(e.target.value)} style={inp} />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 16, marginBottom: 8 }}>
            {meta.fields.map(f => (
              <div key={f.key}>
                <label style={lbl}>{f.label}</label>
                <input
                  type={f.type ?? 'text'}
                  placeholder={f.placeholder}
                  value={fields[f.key] ?? ''}
                  onChange={e => setFields(prev => ({ ...prev, [f.key]: e.target.value }))}
                  style={{ ...inp, marginBottom: 0 }}
                />
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 16 }}>
            <button type="button" onClick={() => setExpanded(false)} style={btnGhost}>Cancel</button>
            <button type="submit" disabled={saving} style={{ ...btnPrimary, opacity: saving ? 0.7 : 1 }}>{saving ? 'Saving…' : 'Save Configuration'}</button>
          </div>
        </form>
      )}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────
export default function IntegrationConfigPage() {
  const [configs, setConfigs] = useState<IntegrationConfig[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try { setConfigs(await integrationApi.listConfigs()); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const configMap = Object.fromEntries(configs.map(c => [c.type, c]));
  const activeCount = configs.filter(c => c.isActive).length;

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: '32px 24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 32 }}>
        <div>
          <h1 style={{ margin: '0 0 6px', fontSize: '1.75rem', fontWeight: 800 }}>⚡ Integration Configs</h1>
          <p style={{ margin: 0, color: 'var(--clr-text-3)', fontSize: 14 }}>Configure connections to external systems — Customs, ERP, Shipping, and ASEAN Single Window.</p>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#4f72fa' }}>{activeCount}</div>
          <div style={{ fontSize: 12, color: 'var(--clr-text-3)' }}>Active</div>
        </div>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--clr-text-3)' }}>Loading…</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {Object.keys(INTEGRATION_META).map(type => (
            <ConfigCard key={type} type={type} existing={configMap[type]} onSaved={load} />
          ))}
        </div>
      )}

      {/* Docs box */}
      <div style={{ marginTop: 32, background: 'linear-gradient(135deg, #1e293b, #0f172a)', borderRadius: 14, padding: '20px 24px', border: '1px solid #334155' }}>
        <div style={{ fontWeight: 700, marginBottom: 8, fontSize: 14 }}>🔑 API Key for Customs Verification</div>
        <div style={{ fontSize: 13, color: '#94a3b8', lineHeight: 1.7 }}>
          External customs authorities can verify certificates via:<br />
          <code style={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 6, padding: '2px 8px', color: '#7dd3fc' }}>
            POST /api/integration/v1/customs/certificate-verification
          </code><br />
          Authenticate with an <strong>API Key</strong> (Bearer token). Generate keys from the <strong>API Keys</strong> section in your profile settings.
        </div>
      </div>
    </div>
  );
}

const lbl: React.CSSProperties = { display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--clr-text-2)', marginBottom: 6 };
const inp: React.CSSProperties = { width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--clr-border)', background: 'var(--clr-surface)', color: 'var(--clr-text)', fontSize: 14, marginBottom: 16, boxSizing: 'border-box' };
const btnPrimary: React.CSSProperties = { padding: '10px 20px', background: 'linear-gradient(135deg,#4f72fa,#8b5cf6)', color: '#fff', border: 'none', borderRadius: 10, fontWeight: 700, fontSize: 14, cursor: 'pointer' };
const btnGhost: React.CSSProperties = { padding: '8px 14px', background: 'transparent', color: 'var(--clr-text-2)', border: '1px solid var(--clr-border)', borderRadius: 8, fontWeight: 600, cursor: 'pointer', fontSize: 14 };
