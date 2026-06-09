import React, { useState, useCallback, useRef, useEffect } from 'react';
import { documentsApi, Document, DocType, DOC_TYPES, DOC_TYPE_LABELS, OcrResult, DocumentVersion } from '../../../api/documents.api';

// ── helpers ────────────────────────────────────────────────────
function formatBytes(bytes: number): string {
  if (bytes < 1024)        return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function formatDate(d: string) { return new Date(d).toLocaleString(); }

const TYPE_ICON: Record<string, string> = {
  'application/pdf':   '📄', 'image/jpeg': '🖼️', 'image/png': '🖼️',
  'image/tiff': '🖼️', 'text/plain': '📝', 'text/csv': '📊',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '📊',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '📝',
};

function MimeIcon({ mime }: { mime: string }) {
  return <span style={{ fontSize: '1.2rem' }}>{TYPE_ICON[mime] ?? '📎'}</span>;
}

function StatusPill({ label, color }: { label: string; color: string }) {
  return (
    <span style={{ background: `${color}18`, color, border: `1px solid ${color}30`,
      padding: '1px 7px', borderRadius: 10, fontSize: '0.7rem', fontWeight: 700 }}>
      {label}
    </span>
  );
}

function VirusPill({ safe }: { safe: boolean | null }) {
  if (safe === null) return <StatusPill label="Scanning…" color="#94a3b8" />;
  return safe
    ? <StatusPill label="Safe" color="#22c55e" />
    : <StatusPill label="⚠ Infected" color="#ef4444" />;
}

function OcrPill({ status }: { status: string }) {
  const map: Record<string, [string, string]> = {
    PENDING:    ['OCR queued', '#94a3b8'],
    PROCESSING: ['OCR…',       '#f97316'],
    COMPLETED:  ['OCR done',   '#22c55e'],
    FAILED:     ['OCR failed', '#ef4444'],
    SKIPPED:    ['No OCR',     '#6b7280'],
  };
  const [label, color] = map[status] ?? ['Unknown', '#6b7280'];
  return <StatusPill label={label} color={color} />;
}

// ── Upload area ────────────────────────────────────────────────
function UploadZone({
  onUpload, loading,
}: { onUpload: (file: File, type: DocType) => void; loading: boolean }) {
  const [drag,     setDrag]     = useState(false);
  const [docType,  setDocType]  = useState<DocType>('INVOICE');
  const [fileName, setFileName] = useState<string | null>(null);
  const [file,     setFile]     = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = (f: File) => { setFile(f); setFileName(f.name); };

  return (
    <div style={{ marginBottom: '1.25rem' }}>
      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.75rem', alignItems: 'flex-end' }}>
        <div style={{ flex: '1 1 200px' }}>
          <label className="form-label">Document Type</label>
          <select className="form-input" value={docType} onChange={e => setDocType(e.target.value as DocType)}>
            {DOC_TYPES.map(t => <option key={t} value={t}>{DOC_TYPE_LABELS[t]}</option>)}
          </select>
        </div>
        <button
          className="btn btn-primary"
          disabled={!file || loading}
          onClick={() => file && onUpload(file, docType)}
          style={{ height: 42, paddingInline: '1.25rem', fontWeight: 700 }}
        >
          {loading ? 'Uploading…' : '⬆ Upload'}
        </button>
      </div>

      {/* Drag-drop zone */}
      <div
        onDragOver={e => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={e => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) handleFile(f); }}
        onClick={() => fileRef.current?.click()}
        style={{
          border: `2px dashed ${drag ? 'var(--clr-primary)' : 'rgba(79,114,250,0.3)'}`,
          background: drag ? 'rgba(79,114,250,0.06)' : 'var(--clr-surface-2)',
          borderRadius: 10, padding: '1.5rem', textAlign: 'center',
          cursor: 'pointer', transition: 'all 0.2s',
        }}
      >
        <input
          ref={fileRef} type="file" style={{ display: 'none' }}
          accept=".pdf,.jpg,.jpeg,.png,.tiff,.txt,.csv,.doc,.docx,.xls,.xlsx"
          onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
        />
        <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>📂</div>
        <div style={{ fontWeight: 600, color: 'var(--clr-text)', fontSize: '0.9rem' }}>
          {fileName ? `✓ ${fileName}` : 'Drop file here or click to browse'}
        </div>
        <div style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)', marginTop: '0.35rem' }}>
          PDF, Word, Excel, Image, CSV · Max 50 MB
        </div>
      </div>
    </div>
  );
}

// ── Document row ───────────────────────────────────────────────
function DocRow({
  doc, onDelete, onOcr, onVersions,
}: {
  doc:        Document;
  onDelete:   (id: string) => void;
  onOcr:      (id: string) => void;
  onVersions: (id: string) => void;
}) {
  const downloadUrl = documentsApi.getDownloadUrl(doc.id);

  return (
    <div style={{
      display: 'flex', alignItems: 'flex-start', gap: '0.875rem', padding: '0.875rem 1.125rem',
      background: 'var(--clr-surface-2)', borderRadius: 10, flexWrap: 'wrap',
      borderLeft: '3px solid rgba(79,114,250,0.3)',
    }}>
      <MimeIcon mime={doc.mimeType} />

      <div style={{ flex: 1, minWidth: 160 }}>
        <div style={{ fontWeight: 700, fontSize: '0.875rem', color: 'var(--clr-text)', marginBottom: '0.25rem' }}>
          {doc.name}
          {doc.version > 1 && <span style={{ marginLeft: 6, fontSize: '0.72rem', color: 'var(--clr-text-3)' }}>v{doc.version}</span>}
        </div>
        <div style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)', marginBottom: '0.4rem' }}>
          {DOC_TYPE_LABELS[doc.type]} · {formatBytes(doc.sizeBytes)} · {formatDate(doc.createdAt)}
        </div>
        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
          <StatusPill label={doc.type.replace(/_/g, ' ')} color="#4f72fa" />
          <VirusPill safe={doc.isVirusSafe} />
          <OcrPill   status={doc.ocrStatus} />
          {doc.duplicateOf && <StatusPill label="Duplicate" color="#f97316" />}
        </div>
      </div>

      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignSelf: 'flex-start' }}>
        <a
          href={downloadUrl}
          target="_blank" rel="noreferrer"
          className="btn btn-ghost"
          style={{ fontSize: '0.78rem', padding: '0.3rem 0.65rem', textDecoration: 'none' }}
        >
          ⬇ Download
        </a>
        <button onClick={() => onOcr(doc.id)}      className="btn btn-ghost" style={{ fontSize: '0.78rem', padding: '0.3rem 0.65rem' }}>🔍 OCR</button>
        <button onClick={() => onVersions(doc.id)} className="btn btn-ghost" style={{ fontSize: '0.78rem', padding: '0.3rem 0.65rem' }}>📋 Versions</button>
        <button onClick={() => onDelete(doc.id)}   className="btn btn-ghost" style={{ fontSize: '0.78rem', padding: '0.3rem 0.65rem', color: '#ef4444' }}>Delete</button>
      </div>
    </div>
  );
}

// ── OCR Modal ─────────────────────────────────────────────────
function OcrModal({ docId, onClose }: { docId: string; onClose: () => void }) {
  const [result,  setResult]  = useState<OcrResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState('');

  useEffect(() => {
    documentsApi.getOcrResult(docId)
      .then(r => setResult(r.data.data))
      .catch(() => setError('Failed to load OCR result'))
      .finally(() => setLoading(false));
  }, [docId]);

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}
      onClick={onClose}>
      <div style={{ background: 'var(--clr-surface)', borderRadius: 14, padding: '1.75rem', width: '100%', maxWidth: 600, maxHeight: '85vh', overflowY: 'auto' }}
        onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>🔍 OCR Result</h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--clr-text-3)', cursor: 'pointer', fontSize: '1.25rem' }}>✕</button>
        </div>
        {loading && <div style={{ color: 'var(--clr-text-3)' }}>Loading…</div>}
        {error   && <div className="alert alert-error">{error}</div>}
        {result  && (
          <div>
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
              <OcrPill status={result.ocrStatus} />
              {result.confidence && <StatusPill label={`${(result.confidence * 100).toFixed(0)}% confidence`} color="#22c55e" />}
              {result.pages      && <StatusPill label={`${result.pages} page${result.pages !== 1 ? 's' : ''}`} color="#4f72fa" />}
            </div>
            {result.extractedFields && (
              <div style={{ marginBottom: '1rem' }}>
                <div style={{ fontWeight: 700, fontSize: '0.8rem', color: 'var(--clr-text-3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.5rem' }}>Extracted Fields</div>
                <pre style={{ background: 'var(--clr-surface-2)', borderRadius: 8, padding: '0.875rem', fontSize: '0.75rem', overflowX: 'auto', margin: 0 }}>
                  {JSON.stringify(result.extractedFields, null, 2)}
                </pre>
              </div>
            )}
            {result.rawText && (
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.8rem', color: 'var(--clr-text-3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.5rem' }}>Raw Text</div>
                <pre style={{ background: 'var(--clr-surface-2)', borderRadius: 8, padding: '0.875rem', fontSize: '0.72rem', overflowX: 'auto', whiteSpace: 'pre-wrap', maxHeight: 200, margin: 0 }}>
                  {result.rawText}
                </pre>
              </div>
            )}
            {result.ocrStatus === 'SKIPPED' && (
              <div style={{ color: 'var(--clr-text-3)', fontSize: '0.875rem' }}>
                OCR processing is not yet enabled for this document type. Contact your administrator to enable OCR.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Versions Modal ────────────────────────────────────────────
function VersionsModal({ docId, onClose }: { docId: string; onClose: () => void }) {
  const [versions, setVersions] = useState<DocumentVersion[]>([]);
  const [loading,  setLoading]  = useState(true);

  useEffect(() => {
    documentsApi.getVersions(docId)
      .then(r => setVersions(r.data.data))
      .finally(() => setLoading(false));
  }, [docId]);

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}
      onClick={onClose}>
      <div style={{ background: 'var(--clr-surface)', borderRadius: 14, padding: '1.75rem', width: '100%', maxWidth: 520, maxHeight: '80vh', overflowY: 'auto' }}
        onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>📋 Version History</h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--clr-text-3)', cursor: 'pointer', fontSize: '1.25rem' }}>✕</button>
        </div>
        {loading ? <div style={{ color: 'var(--clr-text-3)' }}>Loading…</div>
          : versions.length === 0
            ? <div style={{ color: 'var(--clr-text-3)', fontSize: '0.875rem' }}>No previous versions (current is v1)</div>
            : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {versions.map(v => (
                  <div key={v.id} style={{ background: 'var(--clr-surface-2)', borderRadius: 8, padding: '0.75rem' }}>
                    <div style={{ fontWeight: 700 }}>Version {v.version}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--clr-text-3)' }}>
                      {formatBytes(Number(v.sizeBytes))} · {formatDate(v.createdAt)}
                    </div>
                    {v.changeNote && <div style={{ fontSize: '0.78rem', marginTop: '0.35rem' }}>{v.changeNote}</div>}
                  </div>
                ))}
              </div>
            )
        }
      </div>
    </div>
  );
}

// ── Main DocumentPanel component ───────────────────────────────
interface DocumentPanelProps {
  applicationId?: string;
  orgId?:         string;
}

export default function DocumentPanel({ applicationId, orgId }: DocumentPanelProps) {
  const [docs,      setDocs]      = useState<Document[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error,     setError]     = useState('');
  const [filterType,setFilterType]= useState('');
  const [ocrDocId,  setOcrDocId]  = useState<string | null>(null);
  const [verDocId,  setVerDocId]  = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await documentsApi.list({
        applicationId, orgId,
        type:  filterType || undefined,
        limit: 50,
      });
      setDocs(res.data.data.items);
    } catch { setError('Failed to load documents'); }
    finally   { setLoading(false); }
  }, [applicationId, orgId, filterType]);

  useEffect(() => { load(); }, [load]);

  const handleUpload = async (file: File, type: DocType) => {
    setUploading(true); setError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('type', type);
      if (applicationId) fd.append('applicationId', applicationId);
      if (orgId)         fd.append('orgId', orgId);
      await documentsApi.upload(fd);
      load();
    } catch (err: any) { setError(err.response?.data?.message ?? 'Upload failed'); }
    finally { setUploading(false); }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this document?')) return;
    try { await documentsApi.delete(id); load(); }
    catch { setError('Delete failed'); }
  };

  return (
    <div>
      {/* Upload zone */}
      <UploadZone onUpload={handleUpload} loading={uploading} />

      {/* Filter bar */}
      <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap' }}>
        <select className="form-input" style={{ maxWidth: 220 }} value={filterType} onChange={e => setFilterType(e.target.value)}>
          <option value="">All document types</option>
          {DOC_TYPES.map(t => <option key={t} value={t}>{DOC_TYPE_LABELS[t]}</option>)}
        </select>
        <span style={{ fontSize: '0.8125rem', color: 'var(--clr-text-3)' }}>
          {docs.length} document{docs.length !== 1 ? 's' : ''}
        </span>
      </div>

      {error && <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{error}</div>}

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {[1,2].map(i => <div key={i} style={{ height: 80, background: 'var(--clr-surface-2)', borderRadius: 10, animation: 'pulse 1.5s infinite' }} />)}
        </div>
      ) : docs.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--clr-text-3)', background: 'var(--clr-surface-2)', borderRadius: 10 }}>
          <div style={{ fontSize: '2.25rem', marginBottom: '0.5rem' }}>📂</div>
          <div style={{ fontWeight: 600 }}>No documents yet</div>
          <div style={{ fontSize: '0.875rem', marginTop: '0.25rem' }}>Upload a file above to attach it to this application</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {docs.map(doc => (
            <DocRow
              key={doc.id}
              doc={doc}
              onDelete={handleDelete}
              onOcr={id => setOcrDocId(id)}
              onVersions={id => setVerDocId(id)}
            />
          ))}
        </div>
      )}

      {ocrDocId && <OcrModal docId={ocrDocId} onClose={() => setOcrDocId(null)} />}
      {verDocId && <VersionsModal docId={verDocId} onClose={() => setVerDocId(null)} />}
    </div>
  );
}
