import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { publicVerifyApi, VerifyResponse, FraudReportBody } from '../../api/publicVerify.api';

// ============================================================
// i18n — minimal inline translation map
// ============================================================

type Lang = 'en' | 'zh' | 'ms' | 'th';

const T: Record<string, Record<Lang, string>> = {
  title: { en: 'Certificate Verification', zh: '证书验证', ms: 'Pengesahan Sijil', th: 'การตรวจสอบใบรับรอง' },
  subtitle: {
    en: 'Instantly verify the authenticity of any Certificate of Origin',
    zh: '即时验证产地证书的真实性',
    ms: 'Sahkan keaslian Sijil Asal dengan serta-merta',
    th: 'ตรวจสอบความถูกต้องของใบรับรองแหล่งกำเนิดสินค้าทันที',
  },
  placeholder: { en: 'Enter certificate number (e.g. SG-FORM-D-2024-001234)', zh: '输入证书号码', ms: 'Masukkan nombor sijil', th: 'กรอกหมายเลขใบรับรอง' },
  verify: { en: 'Verify', zh: '验证', ms: 'Sahkan', th: 'ตรวจสอบ' },
  scanQr: { en: 'Scan QR Code', zh: '扫描二维码', ms: 'Imbas Kod QR', th: 'สแกน QR' },
  valid: { en: 'VALID', zh: '有效', ms: 'SAH', th: 'ถูกต้อง' },
  revoked: { en: 'REVOKED', zh: '已撤销', ms: 'DIBATALKAN', th: 'ถูกเพิกถอน' },
  invalid: { en: 'INVALID', zh: '无效', ms: 'TIDAK SAH', th: 'ไม่ถูกต้อง' },
  notFound: { en: 'NOT FOUND', zh: '未找到', ms: 'TIDAK DIJUMPAI', th: 'ไม่พบ' },
  issuer: { en: 'Issued By', zh: '签发机构', ms: 'Dikeluarkan Oleh', th: 'ออกโดย' },
  issuedDate: { en: 'Issue Date', zh: '签发日期', ms: 'Tarikh Keluaran', th: 'วันที่ออก' },
  exporter: { en: 'Exporter', zh: '出口商', ms: 'Pengeksport', th: 'ผู้ส่งออก' },
  consignee: { en: 'Consignee', zh: '收货人', ms: 'Penerima', th: 'ผู้รับสินค้า' },
  goods: { en: 'Goods', zh: '货物', ms: 'Barangan', th: 'สินค้า' },
  hsCode: { en: 'HS Code', zh: '海关编码', ms: 'Kod HS', th: 'รหัส HS' },
  description: { en: 'Description', zh: '描述', ms: 'Penerangan', th: 'คำอธิบาย' },
  quantity: { en: 'Quantity', zh: '数量', ms: 'Kuantiti', th: 'จำนวน' },
  origin: { en: 'Origin Criterion', zh: '原产标准', ms: 'Kriteria Asal', th: 'เกณฑ์แหล่งกำเนิด' },
  transport: { en: 'Transport Mode', zh: '运输方式', ms: 'Mod Pengangkutan', th: 'วิธีขนส่ง' },
  shipment: { en: 'Shipment Date', zh: '发货日期', ms: 'Tarikh Penghantaran', th: 'วันที่ขนส่ง' },
  invoice: { en: 'Invoice No.', zh: '发票号', ms: 'No. Invois', th: 'เลขที่ใบแจ้งหนี้' },
  verifiedAt: { en: 'Verified At', zh: '验证时间', ms: 'Disahkan Pada', th: 'ตรวจสอบเมื่อ' },
  verificationId: { en: 'Verification ID', zh: '验证ID', ms: 'ID Pengesahan', th: 'รหัสการตรวจสอบ' },
  reportFraud: { en: 'Report Suspected Fraud', zh: '举报疑似欺诈', ms: 'Laporkan Penipuan', th: 'รายงานการฉ้อโกง' },
  reportDesc: { en: 'Describe the issue…', zh: '描述问题…', ms: 'Huraikan isu…', th: 'อธิบายปัญหา…' },
  reportEmail: { en: 'Your email (optional)', zh: '您的邮箱（可选）', ms: 'E-mel anda (pilihan)', th: 'อีเมลของคุณ (ไม่บังคับ)' },
  submit: { en: 'Submit Report', zh: '提交举报', ms: 'Hantar Laporan', th: 'ส่งรายงาน' },
  reportSuccess: { en: 'Report submitted. Thank you.', zh: '举报已提交，谢谢。', ms: 'Laporan dihantar. Terima kasih.', th: 'ส่งรายงานแล้ว ขอบคุณ' },
  searchNew: { en: 'Verify Another', zh: '再次验证', ms: 'Sahkan Lain', th: 'ตรวจสอบอีกครั้ง' },
  cameraMsg: { en: 'Point camera at COO QR code', zh: '将摄像头对准二维码', ms: 'Arahkan kamera ke kod QR', th: 'ชี้กล้องไปที่ QR' },
  manualEntry: { en: 'Enter manually instead', zh: '改为手动输入', ms: 'Masukkan secara manual', th: 'ป้อนด้วยตนเองแทน' },
  close: { en: 'Close', zh: '关闭', ms: 'Tutup', th: 'ปิด' },
};

function t(key: string, lang: Lang): string {
  return T[key]?.[lang] ?? T[key]?.en ?? key;
}

// ============================================================
// Sub-components
// ============================================================

function StatusBadge({ result, lang }: { result: string; lang: Lang }) {
  const cfg: Record<string, { bg: string; color: string; icon: string; label: string }> = {
    VALID: { bg: 'linear-gradient(135deg,#0f5132,#198754)', color: '#fff', icon: '✓', label: t('valid', lang) },
    REVOKED: { bg: 'linear-gradient(135deg,#7d3800,#fd7e14)', color: '#fff', icon: '⊘', label: t('revoked', lang) },
    INVALID: { bg: 'linear-gradient(135deg,#842029,#dc3545)', color: '#fff', icon: '✕', label: t('invalid', lang) },
    NOT_FOUND: { bg: 'linear-gradient(135deg,#343a40,#6c757d)', color: '#fff', icon: '?', label: t('notFound', lang) },
  };
  const c = cfg[result] ?? cfg.INVALID;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '2rem' }}>
      <div style={{
        width: 64, height: 64, borderRadius: '50%', background: c.bg,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: '1.75rem', color: c.color, flexShrink: 0,
        boxShadow: '0 8px 32px rgba(0,0,0,0.35)',
      }}>{c.icon}</div>
      <div>
        <div style={{ fontSize: '1.5rem', fontWeight: 800, letterSpacing: '0.05em', color: c.color.replace('#fff', 'var(--clr-text)') }}>
          {c.label}
        </div>
        <div style={{ fontSize: '0.8125rem', color: 'var(--clr-text-3)', marginTop: 2 }}>
          {result === 'VALID' ? 'This certificate is authentic and currently valid.' :
           result === 'REVOKED' ? 'This certificate has been officially revoked.' :
           result === 'NOT_FOUND' ? 'No matching certificate was found in the registry.' :
           'This certificate could not be validated.'}
        </div>
      </div>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div style={{ display: 'flex', gap: '0.75rem', padding: '0.6rem 0', borderBottom: '1px solid var(--clr-border)' }}>
      <span style={{ minWidth: 140, color: 'var(--clr-text-3)', fontSize: '0.8125rem', fontWeight: 600 }}>{label}</span>
      <span style={{ color: 'var(--clr-text)', fontSize: '0.875rem' }}>{value}</span>
    </div>
  );
}

function GoodsTable({ goods, lang }: { goods: any[]; lang: Lang }) {
  if (!goods?.length) return null;
  return (
    <div style={{ marginTop: '1rem' }}>
      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--clr-text-3)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '0.5rem' }}>{t('goods', lang)}</div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem' }}>
          <thead>
            <tr style={{ borderBottom: '2px solid var(--clr-border)' }}>
              {['#', t('hsCode', lang), t('description', lang), t('quantity', lang), t('origin', lang)].map((h) => (
                <th key={h} style={{ padding: '0.4rem 0.6rem', textAlign: 'left', color: 'var(--clr-text-3)', fontWeight: 600 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {goods.map((g, i) => (
              <tr key={i} style={{ borderBottom: '1px solid var(--clr-border)' }}>
                <td style={{ padding: '0.5rem 0.6rem', color: 'var(--clr-text-3)' }}>{g.itemNo}</td>
                <td style={{ padding: '0.5rem 0.6rem', fontFamily: 'monospace', color: 'var(--clr-primary)' }}>{g.hsCode ?? '—'}</td>
                <td style={{ padding: '0.5rem 0.6rem', color: 'var(--clr-text)' }}>{g.description ?? '—'}</td>
                <td style={{ padding: '0.5rem 0.6rem', color: 'var(--clr-text)' }}>{g.quantity ?? '—'}</td>
                <td style={{ padding: '0.5rem 0.6rem', color: 'var(--clr-text-2)' }}>{g.originCriterion ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FraudReportForm({ certificateNo, lang, onClose }: { certificateNo?: string; lang: Lang; onClose: () => void }) {
  const [form, setForm] = useState<FraudReportBody>({
    certificateNo,
    reportType: 'SUSPECTED_FORGERY',
    description: '',
    reporterEmail: '',
  });
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  const reportTypes = [
    { value: 'SUSPECTED_FORGERY', label: 'Suspected Forgery / Tampering' },
    { value: 'DUPLICATE_CLAIM', label: 'Duplicate or Re-used Certificate' },
    { value: 'REVOKED_IN_USE', label: 'Revoked Certificate Being Used' },
    { value: 'INVALID_QR', label: 'QR Code Does Not Match Physical Certificate' },
    { value: 'HIGH_FREQUENCY', label: 'Unusual Repeated Scanning' },
  ];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.description.trim()) { setError('Description is required'); return; }
    setLoading(true); setError('');
    try {
      await publicVerifyApi.submitFraudReport(form);
      setSuccess(true);
    } catch (err: any) {
      setError(err.message ?? 'Submission failed');
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <div style={{ padding: '1.5rem', background: 'rgba(25,135,84,0.12)', border: '1px solid rgba(25,135,84,0.3)', borderRadius: 12, marginTop: '1rem' }}>
        <div style={{ fontSize: '1.125rem', fontWeight: 700, color: '#198754', marginBottom: '0.5rem' }}>✓ {t('reportSuccess', lang)}</div>
        <button className="btn btn-ghost" onClick={onClose} style={{ width: 'auto', display: 'inline-flex', marginTop: '0.5rem', fontSize: '0.875rem' }}>{t('close', lang)}</button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
      <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--clr-danger, #dc3545)' }}>⚑ {t('reportFraud', lang)}</div>
      {error && <div style={{ color: '#dc3545', fontSize: '0.8125rem', background: 'rgba(220,53,69,0.1)', padding: '0.5rem 0.75rem', borderRadius: 8 }}>{error}</div>}
      <select
        value={form.reportType}
        onChange={(e) => setForm({ ...form, reportType: e.target.value })}
        className="form-input"
        style={{ fontSize: '0.875rem' }}
      >
        {reportTypes.map((rt) => <option key={rt.value} value={rt.value}>{rt.label}</option>)}
      </select>
      <textarea
        value={form.description}
        onChange={(e) => setForm({ ...form, description: e.target.value })}
        placeholder={t('reportDesc', lang)}
        rows={4}
        className="form-input"
        style={{ resize: 'vertical', fontSize: '0.875rem' }}
      />
      <input
        type="email"
        value={form.reporterEmail}
        onChange={(e) => setForm({ ...form, reporterEmail: e.target.value })}
        placeholder={t('reportEmail', lang)}
        className="form-input"
        style={{ fontSize: '0.875rem' }}
      />
      <div style={{ display: 'flex', gap: '0.75rem' }}>
        <button type="submit" disabled={loading} className="btn btn-primary" style={{ width: 'auto', display: 'inline-flex', flex: 1, fontSize: '0.875rem' }}>
          {loading ? '…' : t('submit', lang)}
        </button>
        <button type="button" onClick={onClose} className="btn btn-ghost" style={{ width: 'auto', display: 'inline-flex', fontSize: '0.875rem' }}>
          {t('close', lang)}
        </button>
      </div>
    </form>
  );
}

// ============================================================
// QR Scanner Modal (via getUserMedia + jsQR-like manual decode)
// ============================================================

function QrScannerModal({ lang, onDetected, onClose }: { lang: Lang; onDetected: (payload: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animRef = useRef<number>(0);
  const [error, setError] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [scanning, setScanning] = useState(false);

  const stopCamera = useCallback(() => {
    cancelAnimationFrame(animRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
  }, []);

  useEffect(() => {
    let active = true;
    async function startCamera() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (!active) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
          setScanning(true);
          // Dynamic import of jsQR — try to decode frames
          scan();
        }
      } catch {
        setError('Camera not available. Please enter the certificate number manually.');
      }
    }

    async function scan() {
      // Dynamically import jsQR for QR decoding
      let jsQR: any = null;
      try {
        const mod = await import('jsqr' as any);
        jsQR = mod.default ?? mod;
      } catch {
        setError('QR library unavailable. Please enter manually.');
        return;
      }

      function tick() {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas || !active) return;
        if (video.readyState === video.HAVE_ENOUGH_DATA) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(video, 0, 0);
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(imageData.data, imageData.width, imageData.height, { inversionAttempts: 'dontInvert' });
            if (code?.data) {
              stopCamera();
              onDetected(code.data);
              return;
            }
          }
        }
        animRef.current = requestAnimationFrame(tick);
      }
      animRef.current = requestAnimationFrame(tick);
    }

    startCamera();
    return () => {
      active = false;
      stopCamera();
    };
  }, [onDetected, stopCamera]);

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
      <div style={{ background: 'var(--clr-surface)', borderRadius: 20, padding: '2rem', width: '100%', maxWidth: 480, position: 'relative' }}>
        <button onClick={() => { stopCamera(); onClose(); }} style={{ position: 'absolute', top: 16, right: 16, background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.25rem', color: 'var(--clr-text-3)' }}>✕</button>
        <h3 style={{ fontWeight: 700, marginBottom: '1rem', color: 'var(--clr-text)' }}>📷 {t('scanQr', lang)}</h3>

        {error ? (
          <div style={{ color: 'var(--clr-text-3)', fontSize: '0.875rem', marginBottom: '1rem', padding: '0.75rem', background: 'rgba(255,255,255,0.05)', borderRadius: 10 }}>{error}</div>
        ) : (
          <div style={{ position: 'relative', width: '100%', aspectRatio: '1', background: '#000', borderRadius: 12, overflow: 'hidden', marginBottom: '1rem' }}>
            <video ref={videoRef} style={{ width: '100%', height: '100%', objectFit: 'cover' }} muted playsInline />
            <canvas ref={canvasRef} style={{ display: 'none' }} />
            {scanning && (
              <div style={{ position: 'absolute', inset: '15%', border: '3px solid rgba(79,114,250,0.8)', borderRadius: 16, pointerEvents: 'none' }}>
                <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: 'var(--clr-primary)', animation: 'scanLine 2s linear infinite', borderRadius: 2 }} />
              </div>
            )}
            <p style={{ position: 'absolute', bottom: 10, left: 0, right: 0, textAlign: 'center', color: 'rgba(255,255,255,0.7)', fontSize: '0.75rem' }}>{t('cameraMsg', lang)}</p>
          </div>
        )}

        <div style={{ borderTop: '1px solid var(--clr-border)', paddingTop: '1rem' }}>
          <p style={{ fontSize: '0.8125rem', color: 'var(--clr-text-3)', marginBottom: '0.5rem' }}>{t('manualEntry', lang)}</p>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <input
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="SG-FORM-D-2024-001234"
              className="form-input"
              style={{ flex: 1, fontSize: '0.875rem' }}
              onKeyDown={(e) => { if (e.key === 'Enter' && manualInput.trim()) { stopCamera(); onDetected(manualInput.trim()); } }}
            />
            <button
              onClick={() => { if (manualInput.trim()) { stopCamera(); onDetected(manualInput.trim()); } }}
              className="btn btn-primary"
              style={{ width: 'auto', display: 'inline-flex', padding: '0 1rem', fontSize: '0.875rem' }}
            >{t('verify', lang)}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// Main Page
// ============================================================

export default function PublicVerifyPage() {
  const { certNo: urlCertNo } = useParams<{ certNo?: string }>();
  const navigate = useNavigate();

  const [lang, setLang] = useState<Lang>('en');
  const [certInput, setCertInput] = useState(urlCertNo ?? '');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<VerifyResponse | null>(null);
  const [error, setError] = useState('');
  const [showQr, setShowQr] = useState(false);
  const [showFraud, setShowFraud] = useState(false);

  // Auto-verify if URL has cert no
  useEffect(() => {
    if (urlCertNo) handleVerify(urlCertNo);
  }, [urlCertNo]);

  async function handleVerify(certNo?: string) {
    const no = (certNo ?? certInput).trim();
    if (!no) return;
    setCertInput(no);
    setLoading(true); setError(''); setResult(null); setShowFraud(false);
    try {
      const res = await publicVerifyApi.verifyByCertNo(no);
      setResult(res);
      // Update URL without navigation
      window.history.replaceState({}, '', `/verify/${encodeURIComponent(no)}`);
    } catch (err: any) {
      setError(err.message ?? 'Verification failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleQrDetected(payload: string) {
    setShowQr(false);
    setLoading(true); setError(''); setResult(null);
    try {
      const res = await publicVerifyApi.verifyByQrPayload(payload);
      setResult(res);
      const no = res.certificate?.certificateNo ?? '';
      if (no) { setCertInput(no); window.history.replaceState({}, '', `/verify/${encodeURIComponent(no)}`); }
    } catch (err: any) {
      setError(err.message ?? 'QR verification failed.');
    } finally {
      setLoading(false);
    }
  }

  function handleReset() {
    setResult(null); setError(''); setCertInput(''); setShowFraud(false);
    navigate('/verify', { replace: true });
  }

  const langs: { code: Lang; label: string }[] = [
    { code: 'en', label: 'EN' },
    { code: 'zh', label: '中文' },
    { code: 'ms', label: 'BM' },
    { code: 'th', label: 'ไทย' },
  ];

  return (
    <>
      <style>{`
        @keyframes scanLine { 0%{top:0} 100%{top:100%} }
        @keyframes fadeUp { from{opacity:0;transform:translateY(20px)} to{opacity:1;transform:translateY(0)} }
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.5} }
        @keyframes spin { to{transform:rotate(360deg)} }
        .verify-card { animation: fadeUp 0.4s ease; }
        .lang-btn { background:none; border:1px solid transparent; padding:0.25rem 0.6rem; border-radius:6px; cursor:pointer; font-size:0.8125rem; font-weight:600; transition:all 0.15s; color:var(--clr-text-3); }
        .lang-btn.active { border-color:var(--clr-primary); color:var(--clr-primary); background:rgba(79,114,250,0.1); }
        .scan-btn { display:inline-flex; align-items:center; gap:0.5rem; padding:0.875rem 1.25rem; background:rgba(79,114,250,0.1); border:1px solid rgba(79,114,250,0.3); color:var(--clr-primary); border-radius:12px; cursor:pointer; font-size:0.875rem; font-weight:600; transition:all 0.2s; white-space:nowrap; }
        .scan-btn:hover { background:rgba(79,114,250,0.2); transform:translateY(-1px); }
        .warning-banner { display:flex; align-items:flex-start; gap:0.75rem; padding:0.875rem 1rem; background:rgba(253,126,20,0.12); border:1px solid rgba(253,126,20,0.3); border-radius:10px; color:#fd7e14; font-size:0.8125rem; line-height:1.5; }
      `}</style>

      {/* Background */}
      <div style={{
        minHeight: '100vh',
        background: 'linear-gradient(135deg, #0d1117 0%, #161b2e 40%, #0d1117 100%)',
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
        color: 'var(--clr-text, #e6edf3)',
      }}>

        {/* ── Header ── */}
        <header style={{ padding: '1.25rem 1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.06)', backdropFilter: 'blur(10px)', position: 'sticky', top: 0, zIndex: 100, background: 'rgba(13,17,23,0.85)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ width: 34, height: 34, borderRadius: 8, background: 'linear-gradient(135deg,#4f72fa,#a78bfa)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.1rem' }}>📜</div>
            <span style={{ fontWeight: 800, fontSize: '1rem', letterSpacing: '-0.01em' }}>COO Verify</span>
          </div>
          <div style={{ display: 'flex', gap: '0.375rem' }}>
            {langs.map((l) => (
              <button key={l.code} className={`lang-btn${lang === l.code ? ' active' : ''}`} onClick={() => setLang(l.code)}>{l.label}</button>
            ))}
          </div>
        </header>

        <main style={{ maxWidth: 760, margin: '0 auto', padding: '3rem 1.25rem 4rem' }}>

          {/* ── Hero ── */}
          {!result && !loading && (
            <div style={{ textAlign: 'center', marginBottom: '3rem' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', padding: '0.375rem 0.875rem', background: 'rgba(79,114,250,0.1)', border: '1px solid rgba(79,114,250,0.25)', borderRadius: 100, fontSize: '0.75rem', fontWeight: 600, color: 'var(--clr-primary, #4f72fa)', marginBottom: '1.5rem' }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#4f72fa', animation: 'pulse 2s infinite' }} />
                Live Certificate Registry
              </div>
              <h1 style={{ fontSize: 'clamp(1.75rem, 5vw, 2.75rem)', fontWeight: 900, letterSpacing: '-0.02em', lineHeight: 1.15, marginBottom: '1rem', background: 'linear-gradient(135deg,#e6edf3 40%,#a78bfa)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                {t('title', lang)}
              </h1>
              <p style={{ fontSize: '1rem', color: 'rgba(230,237,243,0.6)', maxWidth: 480, margin: '0 auto' }}>
                {t('subtitle', lang)}
              </p>
            </div>
          )}

          {/* ── Search Box ── */}
          {!result && (
            <div className="verify-card" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 20, padding: '2rem', backdropFilter: 'blur(12px)', marginBottom: '2rem' }}>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <input
                  id="cert-input"
                  type="text"
                  value={certInput}
                  onChange={(e) => setCertInput(e.target.value)}
                  placeholder={t('placeholder', lang)}
                  onKeyDown={(e) => e.key === 'Enter' && handleVerify()}
                  disabled={loading}
                  style={{
                    flex: '1 1 260px', padding: '0.875rem 1rem', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: 12, color: '#e6edf3', fontSize: '0.9375rem', outline: 'none', transition: 'border-color 0.2s',
                    fontFamily: 'inherit',
                  }}
                  onFocus={(e) => e.target.style.borderColor = 'rgba(79,114,250,0.6)'}
                  onBlur={(e) => e.target.style.borderColor = 'rgba(255,255,255,0.12)'}
                />
                <button
                  id="verify-btn"
                  onClick={() => handleVerify()}
                  disabled={loading || !certInput.trim()}
                  style={{ padding: '0.875rem 1.75rem', background: 'linear-gradient(135deg,#4f72fa,#7c5cfc)', border: 'none', borderRadius: 12, color: '#fff', fontWeight: 700, fontSize: '0.9375rem', cursor: loading ? 'not-allowed' : 'pointer', opacity: certInput.trim() ? 1 : 0.5, transition: 'all 0.2s', display: 'flex', alignItems: 'center', gap: '0.5rem', fontFamily: 'inherit', whiteSpace: 'nowrap' }}
                >
                  {loading ? <span style={{ width: 18, height: 18, border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 0.8s linear infinite', display: 'block' }} /> : '🔍'}
                  {loading ? '…' : t('verify', lang)}
                </button>
                <button
                  id="scan-qr-btn"
                  className="scan-btn"
                  onClick={() => setShowQr(true)}
                  disabled={loading}
                >
                  📷 {t('scanQr', lang)}
                </button>
              </div>
              {error && (
                <div style={{ marginTop: '1rem', padding: '0.75rem 1rem', background: 'rgba(220,53,69,0.12)', border: '1px solid rgba(220,53,69,0.3)', borderRadius: 10, color: '#f87171', fontSize: '0.875rem' }}>
                  ⚠ {error}
                </div>
              )}
            </div>
          )}

          {/* ── Loading ── */}
          {loading && (
            <div style={{ textAlign: 'center', padding: '3rem 0' }}>
              <div style={{ width: 44, height: 44, border: '3px solid rgba(79,114,250,0.2)', borderTopColor: '#4f72fa', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 1rem' }} />
              <p style={{ color: 'rgba(230,237,243,0.5)', fontSize: '0.875rem' }}>Verifying…</p>
            </div>
          )}

          {/* ── Result ── */}
          {result && !loading && (
            <div className="verify-card">
              {/* Warning banners */}
              {result.warningMessages?.map((w, i) => (
                <div key={i} className="warning-banner" style={{ marginBottom: '1rem' }}>
                  <span>⚠</span><span>{w}</span>
                </div>
              ))}

              {/* Status Badge */}
              <div style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 20, padding: '2rem', backdropFilter: 'blur(12px)', marginBottom: '1rem' }}>
                <StatusBadge result={result.result} lang={lang} />

                {result.certificate && (
                  <>
                    {/* Cert details */}
                    <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--clr-text-3, rgba(230,237,243,0.5))', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '0.5rem' }}>Certificate Details</div>
                    <InfoRow label={t('issuer', lang)} value={result.certificate.issuedBy} />
                    <InfoRow label={t('issuedDate', lang)} value={result.certificate.issuedDate} />
                    <InfoRow label={t('exporter', lang)} value={result.certificate.exporter ? `${result.certificate.exporter.name} (${result.certificate.exporter.country})${result.certificate.exporter.uen ? ' · ' + result.certificate.exporter.uen : ''}` : undefined} />
                    <InfoRow label={t('consignee', lang)} value={result.certificate.consignee ? `${result.certificate.consignee.name} (${result.certificate.consignee.country})` : undefined} />
                    <InfoRow label={t('transport', lang)} value={result.certificate.transport} />
                    <InfoRow label={t('shipment', lang)} value={result.certificate.shipmentDate} />
                    <InfoRow label={t('invoice', lang)} value={result.certificate.invoiceNo} />
                    {result.certificate.goods && <GoodsTable goods={result.certificate.goods} lang={lang} />}
                  </>
                )}

                {/* Revoke info */}
                {result.result === 'REVOKED' && result.revokedAt && (
                  <div style={{ marginTop: '1rem', padding: '0.875rem 1rem', background: 'rgba(253,126,20,0.12)', border: '1px solid rgba(253,126,20,0.3)', borderRadius: 10, fontSize: '0.875rem', color: '#fd7e14' }}>
                    Revoked: {new Date(result.revokedAt).toLocaleString()}{result.revokeReason ? ` — ${result.revokeReason}` : ''}{result.replacedBy ? `. Replaced by: ${result.replacedBy}` : ''}
                  </div>
                )}
              </div>

              {/* Authenticity stamp */}
              <div style={{ background: 'rgba(255,255,255,0.025)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 12, padding: '1rem 1.25rem', marginBottom: '1rem', display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', color: 'rgba(230,237,243,0.4)' }}>
                <div>
                  <span style={{ display: 'block', fontWeight: 600, marginBottom: 2 }}>{t('verifiedAt', lang)}</span>
                  {new Date(result.timestamp).toLocaleString()}
                </div>
                <div>
                  <span style={{ display: 'block', fontWeight: 600, marginBottom: 2 }}>{t('verificationId', lang)}</span>
                  <span style={{ fontFamily: 'monospace', fontSize: '0.7rem' }}>{result.verificationId}</span>
                </div>
              </div>

              {/* Actions */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
                <button onClick={handleReset} style={{ padding: '0.75rem 1.5rem', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, color: 'rgba(230,237,243,0.8)', fontSize: '0.875rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
                  ← {t('searchNew', lang)}
                </button>
                <button
                  id="report-fraud-btn"
                  onClick={() => setShowFraud(!showFraud)}
                  style={{ padding: '0.75rem 1.5rem', background: 'transparent', border: '1px solid rgba(220,53,69,0.3)', borderRadius: 10, color: 'rgba(220,53,69,0.8)', fontSize: '0.875rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                >
                  ⚑ {t('reportFraud', lang)}
                </button>
              </div>

              {/* Fraud Report Form */}
              {showFraud && (
                <div style={{ marginTop: '1rem', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(220,53,69,0.2)', borderRadius: 16, padding: '1.5rem' }}>
                  <FraudReportForm certificateNo={result.certificate?.certificateNo} lang={lang} onClose={() => setShowFraud(false)} />
                </div>
              )}
            </div>
          )}
        </main>

        {/* ── Footer ── */}
        <footer style={{ textAlign: 'center', padding: '2rem 1rem', color: 'rgba(230,237,243,0.25)', fontSize: '0.75rem', borderTop: '1px solid rgba(255,255,255,0.04)' }}>
          COO / eCO Issuance System · Public Verification Portal · {new Date().getFullYear()}
        </footer>
      </div>

      {/* ── QR Scanner Modal ── */}
      {showQr && <QrScannerModal lang={lang} onDetected={handleQrDetected} onClose={() => setShowQr(false)} />}
    </>
  );
}
