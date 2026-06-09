import React, { useState, useRef } from 'react';
import { organizationApi, OrgDocType } from '../../api/organization.api';

interface Props {
  orgId:      string;
  onClose:    () => void;
  onUploaded: () => void;
}

const DOC_TYPES: { value: OrgDocType; label: string; accept: string }[] = [
  { value: 'BIZREG',       label: 'Business Registration Certificate',     accept: '.pdf,.jpg,.jpeg,.png' },
  { value: 'ACRA',         label: 'ACRA BizFile+ Printout',                accept: '.pdf,.jpg,.jpeg,.png' },
  { value: 'DICA',         label: 'DICA Company Registration (Myanmar)',   accept: '.pdf,.jpg,.jpeg,.png' },
  { value: 'MYCO',         label: 'MyCO Online Registration (Myanmar)',    accept: '.pdf,.jpg,.jpeg,.png' },
  { value: 'MOA',          label: 'Memorandum of Association',             accept: '.pdf' },
  { value: 'AOA',          label: 'Articles of Association',               accept: '.pdf' },
  { value: 'PASSPORT_IC',  label: 'Director / Signatory ID (NRC/Passport)',accept: '.pdf,.jpg,.jpeg,.png' },
  { value: 'BANKSTATEMENT',label: 'Bank Statement (last 3 months)',        accept: '.pdf' },
  { value: 'FINANCIALS',   label: 'Audited Financial Statements',          accept: '.pdf' },
  { value: 'EXPORTLICENCE',label: 'Export Licence',                        accept: '.pdf,.jpg,.jpeg' },
  { value: 'TAX_COMPLIANCE',label:'Tax Compliance Certificate (IRD)',      accept: '.pdf' },
  { value: 'OTHER',        label: 'Other Document',                        accept: '.pdf,.jpg,.jpeg,.png,.doc,.docx' },
];

type UploadState = 'idle' | 'validating' | 'uploading' | 'submitting' | 'done' | 'error';

interface FileEntry {
  docType:  OrgDocType;
  name:     string;
  file:     File;
  error?:   string;
}

export function UploadDocumentDrawer({ orgId, onClose, onUploaded }: Props) {
  const [files, setFiles]       = useState<FileEntry[]>([]);
  const [expiryDate, setExpiry] = useState('');
  const [state, setState]       = useState<UploadState>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const [selectedDocType, setSelectedDocType] = useState<OrgDocType>('BIZREG');

  const MAX_FILE_SIZE = 15 * 1024 * 1024; // 15 MB default
  const ID_DOC_SIZE   =  5 * 1024 * 1024; // 5 MB for IDs

  function validateFile(file: File, docType: OrgDocType): string | null {
    const maxSize = docType === 'PASSPORT_IC' ? ID_DOC_SIZE : MAX_FILE_SIZE;
    if (file.size > maxSize) return `File too large: max ${(maxSize / 1024 / 1024).toFixed(0)} MB`;
    if (file.size < 1024)   return 'File appears empty (< 1 KB)';
    const moaOnlyPdf = ['MOA','AOA','BANKSTATEMENT','FINANCIALS','TAX_COMPLIANCE'];
    if (moaOnlyPdf.includes(docType) && !file.type.includes('pdf')) return `${docType} must be a PDF`;
    return null;
  }

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const err = validateFile(f, selectedDocType);
    const existing = files.findIndex((x) => x.docType === selectedDocType);
    const entry: FileEntry = { docType: selectedDocType, name: f.name, file: f, error: err ?? undefined };
    if (existing >= 0) {
      setFiles((prev) => prev.map((x, i) => (i === existing ? entry : x)));
    } else {
      setFiles((prev) => [...prev, entry]);
    }
    e.target.value = '';
  }

  function removeFile(index: number) {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  }

  async function computeChecksum(file: File): Promise<string> {
    const buf = await file.arrayBuffer();
    const hash = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function handleSubmit() {
    const valid = files.filter((f) => !f.error);
    if (valid.length === 0) { setErrorMsg('Please add at least one valid document.'); return; }

    setErrorMsg('');
    setState('validating');

    try {
      const documents = await Promise.all(
        valid.map(async (entry) => {
          setState('uploading');
          // 1. Get pre-signed upload URL
          const urlRes = await organizationApi.getUploadUrl(orgId, entry.docType);
          const { uploadUrl, fileKey } = urlRes.data;

          // 2. Upload to storage (PUT to signed URL)
          if (!uploadUrl.includes('mock=true')) {
            await fetch(uploadUrl, {
              method: 'PUT',
              body:   entry.file,
              headers: { 'Content-Type': entry.file.type },
            });
          }

          // 3. Compute checksum
          const checksum = await computeChecksum(entry.file);

          return {
            docType:    entry.docType,
            name:       entry.name,
            fileKey,
            mimeType:   entry.file.type,
            sizeBytes:  entry.file.size,
            checksum,
            expiryDate: expiryDate || undefined,
          };
        }),
      );

      setState('submitting');
      await organizationApi.submitKyc(orgId, { documents });
      setState('done');
      setTimeout(() => { onUploaded(); onClose(); }, 1200);
    } catch (err: any) {
      setState('error');
      setErrorMsg(err?.response?.data?.message || err?.message || 'Upload failed. Please try again.');
    }
  }

  const LEVEL_MAP: Record<string, string> = {
    idle: 'Upload Documents', validating: 'Validating…', uploading: 'Uploading…',
    submitting: 'Submitting KYC…', done: '✓ Submitted!', error: 'Upload Documents',
  };
  const busy = ['validating','uploading','submitting'].includes(state);

  return (
    <>
      {/* Backdrop */}
      <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.55)', zIndex:200 }} onClick={onClose} />

      {/* Drawer */}
      <div style={{
        position:'fixed', right:0, top:0, bottom:0, width:'clamp(340px,40vw,520px)',
        background:'#1a1f2e', borderLeft:'1px solid rgba(255,255,255,0.08)',
        display:'flex', flexDirection:'column', zIndex:201,
        animation:'slideInRight .25s ease',
      }}>
        {/* Header */}
        <div style={{ padding:'24px 28px 20px', borderBottom:'1px solid rgba(255,255,255,0.07)', display:'flex', alignItems:'center', justifyContent:'space-between' }}>
          <div>
            <h2 style={{ margin:0, fontSize:'1.15rem', fontWeight:600, color:'#e2e8f0' }}>Upload KYC Documents</h2>
            <p style={{ margin:'4px 0 0', fontSize:'0.8rem', color:'#64748b' }}>Documents are validated before submission</p>
          </div>
          <button onClick={onClose} style={{ background:'none', border:'none', color:'#64748b', fontSize:'1.4rem', cursor:'pointer', lineHeight:1 }}>×</button>
        </div>

        {/* Body */}
        <div style={{ flex:1, overflowY:'auto', padding:'20px 28px' }}>
          {/* Doc type + file picker */}
          <div style={{ marginBottom:20 }}>
            <label style={{ display:'block', fontSize:'0.78rem', color:'#94a3b8', marginBottom:6 }}>Document Type</label>
            <select value={selectedDocType} onChange={(e) => setSelectedDocType(e.target.value as OrgDocType)}
              style={{ width:'100%', background:'#0f1523', border:'1px solid rgba(255,255,255,0.1)', borderRadius:8, color:'#e2e8f0', padding:'9px 12px', fontSize:'0.875rem', marginBottom:10 }}>
              {DOC_TYPES.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
            </select>

            <input ref={fileRef} type="file" style={{ display:'none' }}
              accept={DOC_TYPES.find((d) => d.value === selectedDocType)?.accept}
              onChange={handleFileSelect} />

            <button onClick={() => fileRef.current?.click()}
              style={{ width:'100%', padding:'32px 16px', border:'2px dashed rgba(99,179,237,0.3)', borderRadius:10, background:'rgba(99,179,237,0.04)',
                color:'#63b3ed', cursor:'pointer', fontSize:'0.875rem', display:'flex', flexDirection:'column', alignItems:'center', gap:6 }}>
              <span style={{ fontSize:'1.8rem' }}>📄</span>
              <span>Click to select file</span>
              <span style={{ fontSize:'0.72rem', color:'#64748b' }}>Max {selectedDocType === 'PASSPORT_IC' ? '5' : '15'} MB · {DOC_TYPES.find((d)=>d.value===selectedDocType)?.accept.toUpperCase()}</span>
            </button>
          </div>

          {/* Expiry date */}
          <div style={{ marginBottom:20 }}>
            <label style={{ display:'block', fontSize:'0.78rem', color:'#94a3b8', marginBottom:6 }}>Document Expiry Date <span style={{ color:'#475569' }}>(optional)</span></label>
            <input type="date" value={expiryDate} onChange={(e) => setExpiry(e.target.value)}
              style={{ width:'100%', background:'#0f1523', border:'1px solid rgba(255,255,255,0.1)', borderRadius:8, color:'#e2e8f0', padding:'9px 12px', fontSize:'0.875rem' }} />
          </div>

          {/* File list */}
          {files.length > 0 && (
            <div>
              <p style={{ fontSize:'0.78rem', color:'#94a3b8', marginBottom:8 }}>Selected files ({files.length})</p>
              {files.map((f, i) => (
                <div key={i} style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 14px', borderRadius:8,
                  background: f.error ? 'rgba(239,68,68,0.08)' : 'rgba(255,255,255,0.04)',
                  border:`1px solid ${f.error ? 'rgba(239,68,68,0.3)' : 'rgba(255,255,255,0.07)'}`, marginBottom:8 }}>
                  <span style={{ fontSize:'1.2rem' }}>{f.error ? '❌' : '📄'}</span>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:'0.8rem', color:'#e2e8f0', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{f.name}</div>
                    <div style={{ fontSize:'0.72rem', color: f.error ? '#f87171' : '#64748b' }}>
                      {f.error || `${DOC_TYPES.find((d) => d.value === f.docType)?.label} · ${(f.file.size/1024).toFixed(0)} KB`}
                    </div>
                  </div>
                  <button onClick={() => removeFile(i)} style={{ background:'none', border:'none', color:'#64748b', cursor:'pointer', fontSize:'1rem' }}>×</button>
                </div>
              ))}
            </div>
          )}

          {errorMsg && (
            <div style={{ marginTop:12, padding:'10px 14px', borderRadius:8, background:'rgba(239,68,68,0.1)', border:'1px solid rgba(239,68,68,0.25)', color:'#f87171', fontSize:'0.82rem' }}>
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{ padding:'16px 28px', borderTop:'1px solid rgba(255,255,255,0.07)', display:'flex', gap:12 }}>
          <button onClick={onClose} disabled={busy}
            style={{ flex:1, padding:'11px', borderRadius:8, border:'1px solid rgba(255,255,255,0.1)', background:'transparent', color:'#94a3b8', cursor:'pointer', fontSize:'0.875rem' }}>
            Cancel
          </button>
          <button onClick={handleSubmit} disabled={busy || files.filter((f)=>!f.error).length===0}
            style={{ flex:2, padding:'11px', borderRadius:8, border:'none',
              background: state === 'done' ? '#059669' : busy ? '#1e3a5f' : 'linear-gradient(135deg,#3b82f6,#6366f1)',
              color:'#fff', cursor: busy ? 'wait' : 'pointer', fontSize:'0.875rem', fontWeight:600,
              opacity: files.filter((f)=>!f.error).length===0 ? 0.5 : 1 }}>
            {LEVEL_MAP[state]}
          </button>
        </div>

        <style>{`@keyframes slideInRight { from { transform: translateX(100%); } to { transform: translateX(0); } }`}</style>
      </div>
    </>
  );
}
