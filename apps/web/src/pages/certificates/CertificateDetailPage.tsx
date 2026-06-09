import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  certificatesApi, CooCertificate, CertVerification, PrintJob, VerifyResult,
} from '../../api/certificates.api';
import { signaturesApi, DigitalSignature, VerificationResult } from '../../api/signatures.api';


// ── Helpers ────────────────────────────────────────────────────
function fmt(d?: string | null) { return d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'; }
function fmtFull(d?: string | null) { return d ? new Date(d).toLocaleString() : '—'; }

function StatusPill({ label, color }: { label: string; color: string }) {
  return (
    <span style={{ background: `${color}18`, color, border: `1px solid ${color}30`, padding: '2px 9px', borderRadius: 12, fontSize: '0.72rem', fontWeight: 700 }}>
      {label}
    </span>
  );
}

const CERT_STATUS_COLOR: Record<string, string> = {
  ISSUED: '#10d9a0', AMENDED: '#f59e0b', REVOKED: '#ef4444', EXPIRED: '#64748b',
};

const VERIFY_COLOR: Record<VerifyResult, string> = {
  VALID: '#10d9a0', INVALID: '#ef4444', REVOKED: '#ef4444', EXPIRED: '#64748b', NOT_FOUND: '#94a3b8',
};

// ── Revoke Modal ───────────────────────────────────────────────
function RevokeModal({ certId, onClose, onDone }: { certId: string; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleRevoke = async () => {
    if (!reason.trim()) { setError('Reason is required'); return; }
    setLoading(true);
    try {
      await certificatesApi.revoke(certId, reason);
      onDone();
    } catch (e: any) {
      setError(e.response?.data?.message ?? 'Revoke failed');
    } finally { setLoading(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }} onClick={onClose}>
      <div style={{ background: 'var(--clr-surface)', borderRadius: 14, padding: '1.75rem', width: '100%', maxWidth: 440 }} onClick={e => e.stopPropagation()}>
        <h3 style={{ margin: '0 0 1rem', fontWeight: 800, color: '#ef4444' }}>🚫 Revoke Certificate</h3>
        <p style={{ fontSize: '0.875rem', color: 'var(--clr-text-3)', marginBottom: '1rem' }}>
          This action is irreversible. The certificate will be marked as REVOKED and all verification attempts will return REVOKED status.
        </p>
        <textarea
          className="form-input" rows={3} placeholder="Reason for revocation (required)"
          value={reason} onChange={e => setReason(e.target.value)}
          style={{ width: '100%', resize: 'vertical', marginBottom: '0.75rem' }}
        />
        {error && <div className="alert alert-error" style={{ marginBottom: '0.75rem' }}>{error}</div>}
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn" style={{ background: '#ef4444', color: '#fff' }} disabled={loading} onClick={handleRevoke}>
            {loading ? 'Revoking…' : 'Revoke Certificate'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Print Job Modal ────────────────────────────────────────────
function PrintModal({ certId, onClose, onDone }: { certId: string; onClose: () => void; onDone: () => void }) {
  const [copies, setCopies] = useState(1);
  const [purpose, setPurpose] = useState('');
  const [loading, setLoading] = useState(false);

  const handlePrint = async () => {
    setLoading(true);
    try {
      await certificatesApi.createPrintJob(certId, { copies, purpose: purpose || undefined });
      onDone();
    } finally { setLoading(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }} onClick={onClose}>
      <div style={{ background: 'var(--clr-surface)', borderRadius: 14, padding: '1.75rem', width: '100%', maxWidth: 400 }} onClick={e => e.stopPropagation()}>
        <h3 style={{ margin: '0 0 1rem', fontWeight: 800 }}>🖨 Request Print Job</h3>
        <div style={{ marginBottom: '0.75rem' }}>
          <label className="form-label">Copies</label>
          <input className="form-input" type="number" min={1} max={20} value={copies} onChange={e => setCopies(Number(e.target.value))} style={{ width: 80 }} />
        </div>
        <div style={{ marginBottom: '1rem' }}>
          <label className="form-label">Purpose (optional)</label>
          <input className="form-input" placeholder="e.g. Customs submission" value={purpose} onChange={e => setPurpose(e.target.value)} />
        </div>
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={loading} onClick={handlePrint}>
            {loading ? 'Submitting…' : 'Submit Print Job'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main Page ──────────────────────────────────────────────────
export default function CertificateDetailPage() {
  const { id }    = useParams<{ id: string }>();
  const navigate  = useNavigate();

  const [cert,     setCert]     = useState<CooCertificate | null>(null);
  const [loading,  setLoading]  = useState(true);
  const [tab,      setTab]      = useState<'details' | 'verifications' | 'printJobs'>('details');
  const [verifs,   setVerifs]   = useState<CertVerification[]>([]);
  const [prints,   setPrints]   = useState<PrintJob[]>([]);
  const [subLoading, setSubLoading] = useState(false);
  const [showRevoke, setShowRevoke] = useState(false);
  const [showPrint,  setShowPrint]  = useState(false);
  const [error,    setError]    = useState('');

  // Module 8: digital signature state
  const [sigData,     setSigData]     = useState<DigitalSignature | null>(null);
  const [sigLoading,  setSigLoading]  = useState(false);
  const [sigError,    setSigError]    = useState('');
  const [verifyResult, setVerifyResult] = useState<VerificationResult | null>(null);
  const [verifying,   setVerifying]   = useState(false);

  const loadCert = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await certificatesApi.getById(id);
      setCert(res.data.data);
    } catch { setError('Certificate not found'); }
    finally { setLoading(false); }
  };

  const loadSignature = async () => {
    if (!id) return;
    try {
      const res = await signaturesApi.getSignature(id);
      setSigData(res.data.data);
    } catch { /* no signature yet */ }
  };

  useEffect(() => { loadCert(); loadSignature(); }, [id]);


  useEffect(() => {
    if (!id || tab === 'details') return;
    setSubLoading(true);
    if (tab === 'verifications') {
      certificatesApi.getVerifications(id)
        .then(r => setVerifs(r.data.data))
        .finally(() => setSubLoading(false));
    } else if (tab === 'printJobs') {
      certificatesApi.listPrintJobs(id)
        .then(r => setPrints(r.data.data))
        .finally(() => setSubLoading(false));
    }
  }, [tab, id]);

  if (loading) return (
    <div className="page-container" style={{ textAlign: 'center', paddingTop: '6rem' }}>
      <div style={{ width: 36, height: 36, border: '3px solid rgba(79,114,250,0.2)', borderTopColor: 'var(--clr-primary)', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 1rem' }} />
      <p style={{ color: 'var(--clr-text-3)' }}>Loading certificate…</p>
    </div>
  );

  if (!cert || error) return (
    <div className="page-container" style={{ textAlign: 'center', paddingTop: '6rem' }}>
      <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>📜</div>
      <h2>Certificate not found</h2>
      <button className="btn btn-ghost" onClick={() => navigate('/certificates')}>← Back</button>
    </div>
  );

  const statusColor = CERT_STATUS_COLOR[cert.status] ?? '#10d9a0';
  const downloadUrl = certificatesApi.getDownloadUrl(cert.id);
  const qrUrl       = certificatesApi.getQrUrl(cert.id);

  return (
    <div className="page-container">
      {/* Back */}
      <button className="btn btn-ghost" onClick={() => navigate('/certificates')} style={{ marginBottom: '1rem', fontSize: '0.85rem' }}>
        ← Back to Certificates
      </button>

      {/* Header card */}
      <div className="card" style={{ padding: '1.5rem', marginBottom: '1.25rem', borderLeft: `4px solid ${statusColor}` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <div style={{ fontSize: '0.72rem', color: 'var(--clr-text-3)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '0.3rem' }}>
              Certificate Number
            </div>
            <div style={{ fontFamily: 'monospace', fontWeight: 900, fontSize: '1.3rem', color: 'var(--clr-primary)', marginBottom: '0.4rem' }}>
              {cert.certificateNo}
            </div>
            <div style={{ fontFamily: 'monospace', fontSize: '0.78rem', color: 'var(--clr-text-3)', marginBottom: '0.75rem' }}>
              Serial: {cert.serialNo}
            </div>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              <StatusPill label={cert.status} color={statusColor} />
              {cert.application?.cooType && <StatusPill label={cert.application.cooType.replace(/_/g, ' ')} color="#4f72fa" />}
              {cert.isRevoked && <StatusPill label="REVOKED" color="#ef4444" />}
              {cert.isAmended && <StatusPill label="AMENDED" color="#f59e0b" />}
            </div>
          </div>

          {/* QR code */}
          <div style={{ textAlign: 'center' }}>
            <img
              src={qrUrl}
              alt="QR Code"
              style={{ width: 90, height: 90, borderRadius: 8, border: '1px solid var(--clr-border)' }}
              onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
            />
            <div style={{ fontSize: '0.68rem', color: 'var(--clr-text-3)', marginTop: '0.3rem' }}>Scan to verify</div>
          </div>
        </div>
      </div>

      {/* Info grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '1rem', marginBottom: '1.25rem' }}>
        {[
          { label: 'Issued At',      value: fmt(cert.issuedAt) },
          { label: 'Valid From',     value: fmt(cert.validFrom) },
          { label: 'Valid To',       value: fmt(cert.validTo) },
          { label: 'Downloads',      value: String(cert.downloadCount) },
          { label: 'Verifications',  value: String(cert.verificationCount) },
          { label: 'Print Jobs',     value: String(cert.printCount) },
        ].map(item => (
          <div key={item.label} className="card" style={{ padding: '0.875rem' }}>
            <div style={{ fontSize: '0.68rem', color: 'var(--clr-text-3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.25rem' }}>{item.label}</div>
            <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{item.value}</div>
          </div>
        ))}
      </div>

      {/* Actions */}
      {!cert.isRevoked && (
        <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
          <a href={downloadUrl} download className="btn btn-primary" style={{ textDecoration: 'none', fontSize: '0.875rem' }}>
            ⬇ Download PDF
          </a>

          {/* Sign button (Module 8) */}
          {!sigData && (
            <button
              id="btn-sign-certificate"
              className="btn"
              style={{ background: 'linear-gradient(135deg, #4f46e5, #7c3aed)', color: '#fff', fontSize: '0.875rem' }}
              disabled={sigLoading}
              onClick={async () => {
                if (!id) return;
                setSigLoading(true); setSigError('');
                try {
                  const res = await signaturesApi.sign(id);
                  setSigData(res.data.data);
                } catch (e: any) {
                  setSigError(e.response?.data?.message ?? 'Signing failed');
                } finally { setSigLoading(false); }
              }}
            >
              {sigLoading ? '🔏 Signing…' : '🔏 Sign Certificate'}
            </button>
          )}

          {/* Download signed PDF (Module 8) */}
          {sigData?.pdfSignedKey && (
            <a
              href={signaturesApi.getSignedDownloadUrl(cert.id)}
              download
              className="btn"
              style={{ background: 'linear-gradient(135deg, #059669, #047857)', color: '#fff', textDecoration: 'none', fontSize: '0.875rem' }}
            >
              ⬇ Download Signed PDF
            </a>
          )}

          <button className="btn btn-ghost" onClick={() => setShowPrint(true)} style={{ fontSize: '0.875rem' }}>
            🖨 Print Job
          </button>
          <a
            href={`/api/v1/certificates/verify/${cert.certificateNo}`}
            target="_blank" rel="noreferrer"
            className="btn btn-ghost" style={{ textDecoration: 'none', fontSize: '0.875rem' }}
          >
            🔍 Public Verify
          </a>
          <button
            className="btn btn-ghost"
            style={{ color: '#ef4444', fontSize: '0.875rem' }}
            onClick={() => setShowRevoke(true)}
          >
            🚫 Revoke
          </button>
        </div>
      )}

      {/* Signing error */}
      {sigError && <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{sigError}</div>}

      {/* Signature status card (Module 8) */}
      {sigData && (
        <div className="card" style={{
          padding: '1.25rem 1.5rem',
          marginBottom: '1.25rem',
          borderLeft: `4px solid ${sigData.isValid ? '#10d9a0' : '#ef4444'}`,
          background: sigData.isValid ? 'rgba(16,217,160,0.05)' : 'rgba(239,68,68,0.05)',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem' }}>
                <span style={{ fontSize: '1.1rem' }}>🔏</span>
                <span style={{ fontWeight: 800, fontSize: '0.95rem' }}>Digital Signature</span>
                <StatusPill
                  label={sigData.isValid ? 'VALID' : 'INVALID'}
                  color={sigData.isValid ? '#10d9a0' : '#ef4444'}
                />
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--clr-text-3)', lineHeight: 1.7 }}>
                <div><strong>Signer:</strong> {sigData.signerName}</div>
                <div><strong>DN:</strong> {sigData.signerDn}</div>
                <div><strong>Algorithm:</strong> {sigData.algorithm}</div>
                <div><strong>Signed:</strong> {fmtFull(sigData.timestamp)}</div>
                <div><strong>Timestamp:</strong> {sigData.timestampSource ?? '—'}</div>
                {sigData.verifiedAt && <div><strong>Last Verified:</strong> {fmtFull(sigData.verifiedAt)}</div>}
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', minWidth: 140 }}>
              <button
                id="btn-verify-signature"
                className="btn btn-ghost"
                style={{ fontSize: '0.8rem', width: '100%' }}
                disabled={verifying}
                onClick={async () => {
                  if (!id) return;
                  setVerifying(true);
                  try {
                    const res = await signaturesApi.verify(id);
                    setVerifyResult(res.data.data);
                    setSigData(prev => prev ? { ...prev, isValid: res.data.data.isValid } : prev);
                  } catch (e: any) {
                    setSigError(e.response?.data?.message ?? 'Verification failed');
                  } finally { setVerifying(false); }
                }}
              >
                {verifying ? '⏳ Verifying…' : '✅ Verify Signature'}
              </button>
              {verifyResult && (
                <div style={{
                  padding: '0.6rem 0.75rem', borderRadius: 8, fontSize: '0.75rem',
                  background: verifyResult.isValid ? 'rgba(16,217,160,0.1)' : 'rgba(239,68,68,0.1)',
                  color: verifyResult.isValid ? '#059669' : '#ef4444',
                  border: `1px solid ${verifyResult.isValid ? '#10d9a020' : '#ef444420'}`,
                }}>
                  {verifyResult.isValid ? '✅ Signature Valid' : `❌ ${verifyResult.failureReason ?? 'Invalid'}`}
                  <div style={{ color: 'var(--clr-text-3)', marginTop: '0.2rem' }}>
                    Sig: {verifyResult.signatureValid ? '✓' : '✗'} · TS: {verifyResult.timestampValid ? '✓' : '✗'}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '0.25rem', borderBottom: '1px solid var(--clr-border)', marginBottom: '1.5rem' }}>
        {(['details', 'verifications', 'printJobs'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)}
            style={{
              padding: '0.6rem 1.25rem', background: 'none', border: 'none', cursor: 'pointer',
              borderBottom: `2px solid ${tab === t ? 'var(--clr-primary)' : 'transparent'}`,
              color: tab === t ? 'var(--clr-primary)' : 'var(--clr-text-3)',
              fontWeight: tab === t ? 700 : 500, fontSize: '0.875rem', textTransform: 'capitalize', transition: 'all 0.2s',
            }}>
            {t === 'printJobs' ? 'Print Jobs' : t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {tab === 'details' && (
        <div className="card" style={{ padding: '1.5rem' }}>
          {cert.application?.formData ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '1.25rem' }}>
              {Object.entries(cert.application.formData as Record<string, any>).filter(([, v]) => v !== null && v !== undefined && !Array.isArray(v)).map(([k, v]) => (
                <div key={k}>
                  <div style={{ fontSize: '0.68rem', color: 'var(--clr-text-3)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.2rem' }}>
                    {k.replace(/_/g, ' ')}
                  </div>
                  <div style={{ fontSize: '0.875rem', fontWeight: 600 }}>{typeof v === 'object' ? JSON.stringify(v) : String(v)}</div>
                </div>
              ))}
            </div>
          ) : (
            <p style={{ color: 'var(--clr-text-3)', textAlign: 'center' }}>No form data available</p>
          )}
        </div>
      )}

      {tab === 'verifications' && (
        <div>
          {subLoading ? (
            <div className="card" style={{ padding: '2rem', textAlign: 'center', color: 'var(--clr-text-3)' }}>Loading…</div>
          ) : verifs.length === 0 ? (
            <div className="card" style={{ padding: '2.5rem', textAlign: 'center' }}>
              <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>🔍</div>
              <div style={{ color: 'var(--clr-text-3)' }}>No verifications yet</div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {verifs.map(v => (
                <div key={v.id} className="card" style={{ padding: '0.875rem 1.125rem', display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>{fmtFull(v.verifiedAt)}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)' }}>{v.method.replace(/_/g, ' ')} · {v.verifierIp}</div>
                  </div>
                  <StatusPill label={v.result} color={VERIFY_COLOR[v.result] ?? '#94a3b8'} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'printJobs' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '0.75rem' }}>
            <button className="btn btn-primary" onClick={() => setShowPrint(true)} style={{ fontSize: '0.8rem' }}>
              + New Print Job
            </button>
          </div>
          {subLoading ? (
            <div className="card" style={{ padding: '2rem', textAlign: 'center', color: 'var(--clr-text-3)' }}>Loading…</div>
          ) : prints.length === 0 ? (
            <div className="card" style={{ padding: '2.5rem', textAlign: 'center' }}>
              <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>🖨</div>
              <div style={{ color: 'var(--clr-text-3)' }}>No print jobs yet</div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {prints.map(p => (
                <div key={p.id} className="card" style={{ padding: '0.875rem 1.125rem', display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>{p.copies} cop{p.copies === 1 ? 'y' : 'ies'}{p.purpose ? ` — ${p.purpose}` : ''}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)' }}>Requested {fmtFull(p.createdAt)}</div>
                  </div>
                  <StatusPill
                    label={p.status}
                    color={{ QUEUED: '#94a3b8', PRINTING: '#f59e0b', DONE: '#10d9a0', FAILED: '#ef4444' }[p.status] ?? '#94a3b8'}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      {showRevoke && <RevokeModal certId={cert.id} onClose={() => setShowRevoke(false)} onDone={() => { setShowRevoke(false); loadCert(); }} />}
      {showPrint  && <PrintModal  certId={cert.id} onClose={() => setShowPrint(false)}  onDone={() => { setShowPrint(false); setTab('printJobs'); }} />}
    </div>
  );
}
