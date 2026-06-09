import React, { useState, useRef } from 'react';
import { FormTemplateField, GridColumn, HsCode, hsCodeApi } from '../../api/application.api';

// ============================================================
// Individual Field Components
// ============================================================

const inputBase: React.CSSProperties = {
  width: '100%', padding: '0.6rem 0.75rem', background: 'var(--clr-input-bg, rgba(255,255,255,0.05))',
  border: '1px solid var(--clr-border)', borderRadius: 8, color: 'var(--clr-text)',
  fontSize: '0.875rem', outline: 'none', transition: 'border 0.15s',
};

function FieldWrapper({ label, required, error, helpText, children }: {
  label: string; required?: boolean; error?: string; helpText?: string; children: React.ReactNode;
}) {
  return (
    <div style={{ marginBottom: '1rem' }}>
      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--clr-text-2)', marginBottom: '0.35rem' }}>
        {label} {required && <span style={{ color: '#ef4444' }}>*</span>}
      </label>
      {children}
      {helpText && !error && <div style={{ fontSize: '0.72rem', color: 'var(--clr-text-3)', marginTop: '0.25rem' }}>{helpText}</div>}
      {error && <div style={{ fontSize: '0.72rem', color: '#ef4444', marginTop: '0.25rem' }}>{error}</div>}
    </div>
  );
}

// ── Text / Textarea / Email / Phone / Number ─────────────────
export function TextField({ field, value, onChange, error, readOnly }: {
  field: FormTemplateField; value: any; onChange: (v: any) => void; error?: string; readOnly?: boolean;
}) {
  const isTextarea = field.type === 'TEXTAREA';
  const label = typeof field.label === 'string' ? field.label : field.label.en ?? '';
  const pholder = typeof field.placeholder === 'string' ? field.placeholder : (field.placeholder as any)?.en ?? '';

  return (
    <FieldWrapper label={label} required={field.required} error={error} helpText={typeof field.helpText === 'string' ? field.helpText : (field.helpText as any)?.en}>
      {isTextarea ? (
        <textarea value={value ?? ''} onChange={e => onChange(e.target.value)} placeholder={pholder} readOnly={readOnly}
          rows={4} style={{ ...inputBase, resize: 'vertical', fontFamily: 'inherit',
            borderColor: error ? '#ef4444' : undefined,
          }} />
      ) : (
        <input type={field.type === 'NUMBER' ? 'number' : field.type === 'EMAIL' ? 'email' : field.type === 'PHONE' ? 'tel' : 'text'}
          value={value ?? ''} onChange={e => onChange(field.type === 'NUMBER' ? Number(e.target.value) : e.target.value)}
          placeholder={pholder} readOnly={readOnly}
          style={{ ...inputBase, borderColor: error ? '#ef4444' : undefined }} />
      )}
    </FieldWrapper>
  );
}

// ── Date / Datetime ──────────────────────────────────────────
export function DateField({ field, value, onChange, error }: {
  field: FormTemplateField; value: any; onChange: (v: any) => void; error?: string;
}) {
  const label = typeof field.label === 'string' ? field.label : field.label.en ?? '';
  return (
    <FieldWrapper label={label} required={field.required} error={error}>
      <input type={field.type === 'DATETIME' ? 'datetime-local' : 'date'}
        value={value ?? ''} onChange={e => onChange(e.target.value)}
        style={{ ...inputBase, borderColor: error ? '#ef4444' : undefined }} />
    </FieldWrapper>
  );
}

// ── Dropdown ─────────────────────────────────────────────────
export function DropdownField({ field, value, onChange, error }: {
  field: FormTemplateField; value: any; onChange: (v: any) => void; error?: string;
}) {
  const label = typeof field.label === 'string' ? field.label : field.label.en ?? '';
  const options = Array.isArray(field.options) ? field.options : [];
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);

  const filtered = options.filter(o =>
    !search || o.label.toLowerCase().includes(search.toLowerCase()) || o.value.toLowerCase().includes(search.toLowerCase()),
  );
  const selected = options.find(o => o.value === value);

  return (
    <FieldWrapper label={label} required={field.required} error={error}>
      <div style={{ position: 'relative' }} onBlur={() => setTimeout(() => setOpen(false), 150)}>
        <div onClick={() => setOpen(p => !p)}
          style={{ ...inputBase, cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            borderColor: error ? '#ef4444' : open ? 'var(--clr-primary)' : undefined }}>
          <span style={{ color: selected ? 'var(--clr-text)' : 'var(--clr-text-3)' }}>
            {selected?.label ?? `Select ${label}…`}
          </span>
          <span style={{ fontSize: '0.7rem', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}>▼</span>
        </div>
        {open && (
          <div style={{ position: 'absolute', zIndex: 100, top: '100%', left: 0, right: 0, background: 'var(--clr-surface)',
            border: '1px solid var(--clr-border)', borderRadius: 8, marginTop: 4, boxShadow: '0 8px 24px rgba(0,0,0,0.4)', maxHeight: 240, overflow: 'auto' }}>
            <div style={{ padding: '0.5rem' }}>
              <input autoFocus value={search} onChange={e => setSearch(e.target.value)} placeholder="Search…"
                style={{ ...inputBase, marginBottom: 0 }} />
            </div>
            {filtered.map(opt => (
              <div key={opt.value} onClick={() => { onChange(opt.value); setOpen(false); setSearch(''); }}
                style={{ padding: '0.6rem 0.75rem', cursor: 'pointer', fontSize: '0.875rem',
                  background: opt.value === value ? 'rgba(79,114,250,0.12)' : 'transparent',
                  color: opt.value === value ? 'var(--clr-primary)' : 'var(--clr-text)',
                }}
                onMouseOver={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.04)')}
                onMouseOut={e => (e.currentTarget.style.background = opt.value === value ? 'rgba(79,114,250,0.12)' : 'transparent')}
              >
                {opt.label}
              </div>
            ))}
            {filtered.length === 0 && <div style={{ padding: '0.75rem', color: 'var(--clr-text-3)', fontSize: '0.85rem', textAlign: 'center' }}>No options</div>}
          </div>
        )}
      </div>
    </FieldWrapper>
  );
}

// ── Country Selector ─────────────────────────────────────────
const COUNTRIES = [
  { value: 'SG', label: 'Singapore' }, { value: 'MY', label: 'Malaysia' }, { value: 'ID', label: 'Indonesia' },
  { value: 'TH', label: 'Thailand' }, { value: 'VN', label: 'Vietnam' }, { value: 'PH', label: 'Philippines' },
  { value: 'MM', label: 'Myanmar' }, { value: 'KH', label: 'Cambodia' }, { value: 'LA', label: 'Laos' },
  { value: 'BN', label: 'Brunei' }, { value: 'CN', label: 'China' }, { value: 'JP', label: 'Japan' },
  { value: 'KR', label: 'South Korea' }, { value: 'IN', label: 'India' }, { value: 'AU', label: 'Australia' },
  { value: 'US', label: 'United States' }, { value: 'GB', label: 'United Kingdom' }, { value: 'DE', label: 'Germany' },
  { value: 'FR', label: 'France' }, { value: 'AE', label: 'UAE' }, { value: 'SA', label: 'Saudi Arabia' },
];
export function CountrySelectorField({ field, value, onChange, error }: {
  field: FormTemplateField; value: any; onChange: (v: any) => void; error?: string;
}) {
  return <DropdownField field={{ ...field, options: COUNTRIES }} value={value} onChange={onChange} error={error} />;
}

// ── Multi-Select ─────────────────────────────────────────────
export function MultiSelectField({ field, value, onChange, error }: {
  field: FormTemplateField; value: any; onChange: (v: any) => void; error?: string;
}) {
  const label = typeof field.label === 'string' ? field.label : field.label.en ?? '';
  const selected: string[] = Array.isArray(value) ? value : [];
  const options = Array.isArray(field.options) ? field.options : [];
  const toggle = (v: string) => onChange(selected.includes(v) ? selected.filter(x => x !== v) : [...selected, v]);

  return (
    <FieldWrapper label={label} required={field.required} error={error}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
        {options.map(opt => (
          <button key={opt.value} type="button" onClick={() => toggle(opt.value)}
            style={{ padding: '0.35rem 0.75rem', borderRadius: 20, fontSize: '0.8rem', cursor: 'pointer', fontWeight: 500,
              background: selected.includes(opt.value) ? 'var(--clr-primary)' : 'var(--clr-surface)',
              color: selected.includes(opt.value) ? '#fff' : 'var(--clr-text-2)',
              border: `1px solid ${selected.includes(opt.value) ? 'var(--clr-primary)' : 'var(--clr-border)'}`,
              transition: 'all 0.15s',
            }}>
            {opt.label}
          </button>
        ))}
      </div>
    </FieldWrapper>
  );
}

// ── Address Block ────────────────────────────────────────────
export function AddressBlockField({ field, value, onChange, error }: {
  field: FormTemplateField; value: any; onChange: (v: any) => void; error?: string;
}) {
  const label = typeof field.label === 'string' ? field.label : field.label.en ?? '';
  const addr = value ?? {};
  const update = (k: string, v: string) => onChange({ ...addr, [k]: v });

  return (
    <FieldWrapper label={label} required={field.required} error={error}>
      <div style={{ display: 'grid', gap: '0.5rem' }}>
        <input placeholder="Street Address / Line 1" value={addr.line1 ?? ''} onChange={e => update('line1', e.target.value)} style={inputBase} />
        <input placeholder="Line 2 (optional)" value={addr.line2 ?? ''} onChange={e => update('line2', e.target.value)} style={inputBase} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem' }}>
          <input placeholder="City" value={addr.city ?? ''} onChange={e => update('city', e.target.value)} style={inputBase} />
          <input placeholder="State / Province" value={addr.state ?? ''} onChange={e => update('state', e.target.value)} style={inputBase} />
          <input placeholder="Postal Code" value={addr.postalCode ?? ''} onChange={e => update('postalCode', e.target.value)} style={inputBase} />
        </div>
        <DropdownField
          field={{ ...field, label: 'Country', options: COUNTRIES }}
          value={addr.countryCode} onChange={v => update('countryCode', v)}
        />
      </div>
    </FieldWrapper>
  );
}

// ── Currency Field ────────────────────────────────────────────
const CURRENCIES = [
  { value: 'SGD', label: 'SGD — Singapore Dollar' }, { value: 'USD', label: 'USD — US Dollar' },
  { value: 'EUR', label: 'EUR — Euro' }, { value: 'GBP', label: 'GBP — British Pound' },
  { value: 'JPY', label: 'JPY — Japanese Yen' }, { value: 'CNY', label: 'CNY — Chinese Yuan' },
  { value: 'MYR', label: 'MYR — Malaysian Ringgit' }, { value: 'IDR', label: 'IDR — Indonesian Rupiah' },
  { value: 'THB', label: 'THB — Thai Baht' }, { value: 'AUD', label: 'AUD — Australian Dollar' },
];
export function CurrencyField({ field, value, onChange, error }: {
  field: FormTemplateField; value: any; onChange: (v: any) => void; error?: string;
}) {
  return <DropdownField field={{ ...field, options: CURRENCIES }} value={value} onChange={onChange} error={error} />;
}

// ── HS Code Selector (P2-7: Search + Chapter Tree + Details Panel) ─

function HsCodeDetailsPanel({ code, description, unit, section, chapter }: {
  code: string; description: string; unit?: string; section?: string; chapter?: string;
}) {
  return (
    <div style={{ marginTop: '0.6rem', background: 'rgba(79,114,250,0.06)', border: '1px solid rgba(79,114,250,0.2)',
      borderRadius: 10, padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <span style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: '1rem', color: 'var(--clr-primary)' }}>{code}</span>
        {unit && <span style={{ fontSize: '0.72rem', background: 'rgba(79,114,250,0.12)', color: 'var(--clr-primary)', padding: '0.1rem 0.4rem', borderRadius: 4, fontWeight: 700 }}>{unit}</span>}
      </div>
      <div style={{ fontSize: '0.85rem', color: 'var(--clr-text)', fontWeight: 500 }}>{description}</div>
      {section && <div style={{ fontSize: '0.72rem', color: 'var(--clr-text-3)' }}>Section: {section}</div>}
      {chapter && <div style={{ fontSize: '0.72rem', color: 'var(--clr-text-3)' }}>Chapter: {chapter}</div>}
    </div>
  );
}


export function HsCodeSelectorField({ field, value, onChange, error }: {
  field: FormTemplateField; value: any; onChange: (v: any) => void; error?: string;
}) {
  const label = typeof field.label === 'string' ? field.label : field.label.en ?? '';
  const [tab,     setTab]     = useState<'search' | 'browse'>('search');
  const [query,   setQuery]   = useState('');
  const [results, setResults] = useState<HsCode[]>([]);
  const [loading, setLoading] = useState(false);
  const [open,    setOpen]    = useState(false);
  // P2-7: Chapter tree state
  const [chapters,  setChapters]  = useState<{ chapter: string; description: string; section: string }[]>([]);
  const [expanded,  setExpanded]  = useState<string | null>(null);
  const [chResults, setChResults] = useState<HsCode[]>([]);
  const [loadingCh, setLoadingCh] = useState(false);
  const [details,   setDetails]   = useState<HsCode | null>(null);
  const debounceRef = useRef<any>(null);

  // Load details for selected value
  React.useEffect(() => {
    if (value && value.length > 3) {
      hsCodeApi.search(value, 1).then(r => {
        const found = r.data.data.find((c: HsCode) => c.code === value);
        if (found) setDetails(found);
      }).catch(() => {});
    } else {
      setDetails(null);
    }
  }, [value]);

  const search = (q: string) => {
    setQuery(q);
    clearTimeout(debounceRef.current);
    if (q.length < 2) { setResults([]); return; }
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await hsCodeApi.search(q, 15);
        setResults(res.data.data);
      } catch { setResults([]); }
      setLoading(false);
    }, 300);
  };

  const loadChapters = async () => {
    if (chapters.length > 0) return;
    try {
      const r = await hsCodeApi.chapters();
      setChapters(r.data.data);
    } catch {}
  };

  const expandChapter = async (ch: string) => {
    if (expanded === ch) { setExpanded(null); return; }
    setExpanded(ch);
    setLoadingCh(true);
    try {
      const r = await hsCodeApi.search(ch, 30);
      setChResults(r.data.data.filter((c: HsCode) => c.chapter === ch));
    } catch { setChResults([]); }
    setLoadingCh(false);
  };

  return (
    <FieldWrapper label={label} required={field.required} error={error}>
      <div style={{ position: 'relative' }}>
        {/* Selected value badge + clear */}
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: open ? '0.5rem' : 0 }}>
          <div style={{ flex: 1 }}>
            <input value={open && tab === 'search' ? query : (value ?? '')}
              onFocus={() => { setOpen(true); setQuery(value ?? ''); if (tab === 'browse') loadChapters(); }}
              onBlur={() => setTimeout(() => setOpen(false), 250)}
              onChange={e => search(e.target.value)}
              placeholder="Search HS code or description…"
              style={{ ...inputBase, borderColor: error ? '#ef4444' : open ? 'var(--clr-primary)' : undefined }} />
          </div>
          {value && <button type="button" onClick={() => { onChange(''); setQuery(''); setDetails(null); }}
            style={{ padding: '0 0.75rem', background: 'rgba(239,68,68,0.1)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 8, cursor: 'pointer', fontSize: '0.8rem' }}>✕</button>}
        </div>

        {/* P2-7: HsCode Details Panel for selected value */}
        {value && details && !open && (
          <HsCodeDetailsPanel code={details.code} description={details.description} unit={details.unit} section={details.section} chapter={details.chapter} />
        )}

        {open && (
          <div style={{ position: 'absolute', zIndex: 200, top: '100%', left: 0, right: 0, background: 'var(--clr-surface)',
            border: '1px solid var(--clr-border)', borderRadius: 12, marginTop: 4, boxShadow: '0 8px 32px rgba(0,0,0,0.5)' }}>
            {/* Tab switcher */}
            <div style={{ display: 'flex', borderBottom: '1px solid var(--clr-border)' }}>
              {(['search', 'browse'] as const).map(t => (
                <button key={t} type="button"
                  onMouseDown={e => { e.preventDefault(); setTab(t); if (t === 'browse') loadChapters(); }}
                  style={{ flex: 1, padding: '0.5rem', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer', border: 'none',
                    background: tab === t ? 'rgba(79,114,250,0.1)' : 'transparent',
                    color: tab === t ? 'var(--clr-primary)' : 'var(--clr-text-3)',
                    borderBottom: tab === t ? '2px solid var(--clr-primary)' : '2px solid transparent' }}>
                  {t === 'search' ? '🔍 Search' : '📂 Browse Chapters'}
                </button>
              ))}
            </div>

            {/* Search tab */}
            {tab === 'search' && (
              <div style={{ maxHeight: 240, overflow: 'auto' }}>
                {loading && <div style={{ padding: '0.75rem', color: 'var(--clr-text-3)', fontSize: '0.85rem', textAlign: 'center' }}>Searching…</div>}
                {!loading && results.length === 0 && query.length >= 2 && (
                  <div style={{ padding: '0.75rem', color: 'var(--clr-text-3)', fontSize: '0.85rem', textAlign: 'center' }}>No results for "{query}"</div>
                )}
                {!loading && query.length < 2 && (
                  <div style={{ padding: '0.75rem', color: 'var(--clr-text-3)', fontSize: '0.82rem', textAlign: 'center' }}>Type at least 2 characters to search</div>
                )}
                {results.map(r => (
                  <div key={r.code} onMouseDown={() => { onChange(r.code); setOpen(false); setDetails(r); }}
                    style={{ padding: '0.65rem 0.75rem', cursor: 'pointer', borderBottom: '1px solid rgba(255,255,255,0.04)' }}
                    onMouseOver={e => (e.currentTarget.style.background = 'rgba(79,114,250,0.08)')}
                    onMouseOut={e => (e.currentTarget.style.background = 'transparent')}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                      <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.875rem', color: 'var(--clr-primary)' }}>{r.code}</span>
                      {r.unit && <span style={{ fontSize: '0.68rem', color: 'var(--clr-text-3)' }}>{r.unit}</span>}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--clr-text-2)', marginTop: 2 }}>{r.description}</div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--clr-text-3)', marginTop: 1 }}>Ch. {r.chapter} — {r.section}</div>
                  </div>
                ))}
              </div>
            )}

            {/* P2-7: Browse by Chapter tab */}
            {tab === 'browse' && (
              <div style={{ maxHeight: 320, overflow: 'auto' }}>
                {chapters.length === 0 && <div style={{ padding: '0.75rem', color: 'var(--clr-text-3)', fontSize: '0.82rem', textAlign: 'center' }}>Loading chapters…</div>}
                {chapters.map(ch => (
                  <div key={ch.chapter}>
                    <div onMouseDown={e => { e.preventDefault(); expandChapter(ch.chapter); }}
                      style={{ padding: '0.55rem 0.75rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem',
                        background: expanded === ch.chapter ? 'rgba(79,114,250,0.06)' : 'transparent',
                        borderBottom: '1px solid rgba(255,255,255,0.04)' }}
                      onMouseOver={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.04)')}
                      onMouseOut={e => (e.currentTarget.style.background = expanded === ch.chapter ? 'rgba(79,114,250,0.06)' : 'transparent')}>
                      <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.78rem', color: 'var(--clr-primary)', minWidth: 28 }}>{ch.chapter}</span>
                      <span style={{ fontSize: '0.8rem', color: 'var(--clr-text-2)', flex: 1 }}>{ch.description}</span>
                      <span style={{ fontSize: '0.7rem', color: 'var(--clr-text-3)', transition: 'transform 0.2s',
                        transform: expanded === ch.chapter ? 'rotate(180deg)' : 'none' }}>▼</span>
                    </div>
                    {expanded === ch.chapter && (
                      <div style={{ paddingLeft: '0.75rem', background: 'rgba(0,0,0,0.15)' }}>
                        {loadingCh && <div style={{ padding: '0.5rem', color: 'var(--clr-text-3)', fontSize: '0.8rem' }}>Loading…</div>}
                        {chResults.map(r => (
                          <div key={r.code} onMouseDown={() => { onChange(r.code); setOpen(false); setDetails(r); }}
                            style={{ padding: '0.5rem 0.6rem', cursor: 'pointer', borderBottom: '1px solid rgba(255,255,255,0.03)', display: 'flex', gap: '0.6rem', alignItems: 'baseline' }}
                            onMouseOver={e => (e.currentTarget.style.background = 'rgba(79,114,250,0.08)')}
                            onMouseOut={e => (e.currentTarget.style.background = 'transparent')}>
                            <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.8rem', color: 'var(--clr-primary)', minWidth: 60 }}>{r.code}</span>
                            <span style={{ fontSize: '0.78rem', color: 'var(--clr-text-2)' }}>{r.description}</span>
                            {r.unit && <span style={{ fontSize: '0.68rem', color: 'var(--clr-text-3)', marginLeft: 'auto' }}>{r.unit}</span>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </FieldWrapper>
  );
}

// ── Declaration ──────────────────────────────────────────────
export function DeclarationField({ field, value, onChange, error }: {
  field: FormTemplateField; value: any; onChange: (v: any) => void; error?: string;
}) {
  const label = typeof field.label === 'string' ? field.label : field.label.en ?? '';
  const content = typeof field.content === 'object' ? field.content?.en ?? '' : field.content ?? '';
  return (
    <FieldWrapper label={label} required={field.required} error={error}>
      <div style={{ background: 'rgba(79,114,250,0.05)', border: '1px solid rgba(79,114,250,0.2)', borderRadius: 8, padding: '1rem', marginBottom: '0.75rem' }}>
        <p style={{ fontSize: '0.85rem', color: 'var(--clr-text-2)', lineHeight: 1.7, margin: 0 }}>{content}</p>
      </div>
      <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
        <input type="checkbox" checked={!!value} onChange={e => onChange(e.target.checked)}
          style={{ width: 16, height: 16, accentColor: 'var(--clr-primary)' }} />
        <span style={{ fontSize: '0.875rem', color: 'var(--clr-text)' }}>
          I have read and agree to the above declaration
        </span>
      </label>
    </FieldWrapper>
  );
}

// ── Signature Field (P2-9: +SignaturePreview) ────────────────
export function SignatureField({ field, value, onChange, error, signatories }: {
  field: FormTemplateField; value: any; onChange: (v: any) => void; error?: string;
  signatories?: { id: string; firstName: string; lastName: string; designation: string }[];
}) {
  const label = typeof field.label === 'string' ? field.label : field.label.en ?? '';
  const opts = (signatories ?? []).map(s => ({ value: s.id, label: `${s.firstName} ${s.lastName} — ${s.designation}` }));
  const selected = signatories?.find(s => s.id === value);
  return (
    <FieldWrapper label={label} required={field.required} error={error}>
      {opts.length > 0 ? (
        <>
          <DropdownField field={{ ...field, label, options: opts }} value={value} onChange={onChange} error={error} />
          {/* P2-9: SignaturePreview card */}
          {selected && (
            <div style={{ marginTop: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.75rem',
              background: 'rgba(79,114,250,0.06)', border: '1px solid rgba(79,114,250,0.2)', borderRadius: 10, padding: '0.75rem' }}>
              <div style={{ width: 40, height: 40, borderRadius: '50%', background: 'linear-gradient(135deg, var(--clr-primary), #a78bfa)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1rem', fontWeight: 700, color: '#fff', flexShrink: 0 }}>
                {selected.firstName.charAt(0)}{selected.lastName.charAt(0)}
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.875rem', color: 'var(--clr-text)' }}>
                  {selected.firstName} {selected.lastName}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--clr-text-3)', marginTop: '0.1rem' }}>{selected.designation}</div>
                <div style={{ fontSize: '0.68rem', color: 'var(--clr-primary)', marginTop: '0.15rem', fontWeight: 600 }}>✓ Authorized Signatory</div>
              </div>
            </div>
          )}
        </>
      ) : (
        <div style={{ padding: '0.75rem', background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.25)', borderRadius: 8, fontSize: '0.85rem', color: '#f59e0b' }}>
          ⚠️ No authorized signatories found for this organization. Add signatories in the Organization profile.
        </div>
      )}
    </FieldWrapper>
  );
}

// ── Static Text / Divider ───────────────────────────────────
export function StaticTextField({ field }: { field: FormTemplateField }) {
  const label = typeof field.label === 'string' ? field.label : field.label.en ?? '';
  return <div style={{ padding: '0.5rem 0', fontSize: '0.875rem', color: 'var(--clr-text-2)', fontStyle: 'italic' }}>{label}</div>;
}
export function DividerField() {
  return <hr style={{ border: 'none', borderTop: '1px solid var(--clr-border)', margin: '1.25rem 0' }} />;
}

// ── File Upload (P2-8: +UploadProgress) ────────────────────
export function FileUploadField({ field, value, onChange, error }: {
  field: FormTemplateField; value: any; onChange: (v: any) => void; error?: string;
}) {
  const label = typeof field.label === 'string' ? field.label : field.label.en ?? '';
  const files: { name: string; size: number; key: string; progress?: number }[] = Array.isArray(value) ? value : [];
  const [dragging, setDragging] = useState(false);

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList) return;
    const newFiles = Array.from(fileList).map(f => ({
      name: f.name, size: f.size,
      key: `uploads/${Date.now()}-${f.name}`,
      progress: 0,    // P2-8: start at 0
    }));
    const withNew = [...files, ...newFiles];
    onChange(withNew);

    // P2-8: Simulate upload progress for each new file
    newFiles.forEach((nf, idx) => {
      const fileIdx = files.length + idx;
      let prog = 0;
      const interval = setInterval(() => {
        prog = Math.min(prog + Math.floor(Math.random() * 25) + 10, 100);
        onChange((prev: any[]) => {
          const updated = [...prev];
          if (updated[fileIdx]) updated[fileIdx] = { ...updated[fileIdx], progress: prog };
          return updated;
        });
        if (prog >= 100) clearInterval(interval);
      }, 200);
    });
  };

  return (
    <FieldWrapper label={label} required={field.required} error={error}>
      <div
        onDragOver={e => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={e => { e.preventDefault(); setDragging(false); handleFiles(e.dataTransfer.files); }}
        onClick={() => document.getElementById(`file-input-${field.key}`)?.click()}
        style={{
          border: `2px dashed ${dragging ? 'var(--clr-primary)' : 'var(--clr-border)'}`,
          borderRadius: 10, padding: '2rem', textAlign: 'center', cursor: 'pointer',
          background: dragging ? 'rgba(79,114,250,0.05)' : 'transparent',
          transition: 'all 0.2s',
        }}>
        <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>📎</div>
        <div style={{ fontSize: '0.875rem', color: 'var(--clr-text-2)', marginBottom: '0.25rem' }}>
          Drop files here or <span style={{ color: 'var(--clr-primary)', fontWeight: 600 }}>click to browse</span>
        </div>
        <div style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)' }}>PDF, DOCX, XLSX, PNG, JPG — max 20MB</div>
        <input id={`file-input-${field.key}`} type="file" multiple style={{ display: 'none' }} onChange={e => handleFiles(e.target.files)} />
      </div>
      {files.length > 0 && (
        <div style={{ marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          {files.map((f, i) => (
            <div key={i} style={{ padding: '0.5rem 0.75rem', background: 'var(--clr-surface)', borderRadius: 6, border: '1px solid var(--clr-border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.85rem', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
                <span style={{ fontSize: '0.72rem', color: 'var(--clr-text-3)' }}>{(f.size / 1024).toFixed(0)} KB</span>
                {/* P2-8: Show check or progress */}
                {(f.progress === undefined || f.progress >= 100)
                  ? <span style={{ fontSize: '0.8rem', color: '#10d9a0' }}>✓</span>
                  : <span style={{ fontSize: '0.72rem', color: 'var(--clr-primary)', minWidth: 32, textAlign: 'right' }}>{f.progress}%</span>
                }
                <button type="button" onClick={e => { e.stopPropagation(); onChange(files.filter((_, j) => j !== i)); }}
                  style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '0 0.25rem', fontSize: '0.85rem' }}>✕</button>
              </div>
              {/* P2-8: Progress bar */}
              {f.progress !== undefined && f.progress < 100 && (
                <div style={{ marginTop: '0.35rem', height: 3, background: 'rgba(255,255,255,0.08)', borderRadius: 2, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${f.progress}%`, background: 'var(--clr-primary)', borderRadius: 2, transition: 'width 0.2s ease' }} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </FieldWrapper>
  );
}

// ── Table Grid ────────────────────────────────────────────────
export function TableGridField({ field, value, onChange, error }: {
  field: FormTemplateField; value: any; onChange: (v: any) => void; error?: string;
}) {
  const label = typeof field.label === 'string' ? field.label : field.label.en ?? '';
  const rows: Record<string, any>[] = Array.isArray(value) ? value : [];
  const cols: GridColumn[] = field.gridConfig?.columns ?? [];
  const minRows = field.gridConfig?.minRows ?? 1;
  const maxRows = field.gridConfig?.maxRows ?? 20;

  const updateRow = (idx: number, key: string, val: any) => {
    const next = rows.map((r, i) => i === idx ? { ...r, [key]: val } : r);
    onChange(next);
  };
  const addRow = () => {
    if (rows.length >= maxRows) return;
    onChange([...rows, { item_no: rows.length + 1 }]);
  };
  const removeRow = (idx: number) => {
    if (rows.length <= minRows) return;
    onChange(rows.filter((_, i) => i !== idx));
  };

  // Ensure min rows
  React.useEffect(() => {
    if (rows.length < minRows) onChange(Array.from({ length: minRows }, (_, i) => ({ item_no: i + 1 })));
  }, []);

  const cellInput = (col: GridColumn, val: any, onChange: (v: any) => void) => {
    if (col.type === 'HS_CODE_SELECTOR') {
      return <HsCodeSelectorField field={{ ...field, key: col.key, label: col.label, type: 'HS_CODE_SELECTOR', required: col.required }} value={val} onChange={onChange} />;
    }
    if (col.type === 'DROPDOWN' && col.options === 'UNITS_OF_MEASURE') {
      const unitOpts = [{ value: 'KG', label: 'KG' }, { value: 'PCS', label: 'PCS' }, { value: 'L', label: 'L' }, { value: 'M', label: 'M' }, { value: 'M2', label: 'M²' }, { value: 'M3', label: 'M³' }, { value: 'SET', label: 'SET' }, { value: 'BOX', label: 'BOX' }, { value: 'ROLL', label: 'ROLL' }];
      return <DropdownField field={{ ...field, key: col.key, label: col.label, type: 'DROPDOWN', required: col.required, options: unitOpts }} value={val} onChange={onChange} />;
    }
    if (col.type === 'DROPDOWN' && col.options === 'ORIGIN_CRITERIA') {
      const criteriaOpts = [{ value: 'WO', label: 'WO — Wholly obtained' }, { value: 'PE', label: 'PE — Produced exclusively' }, { value: 'PSR', label: 'PSR — Product specific rule' }, { value: 'CTH', label: 'CTH — Change in tariff heading' }, { value: 'RVC40', label: 'RVC 40% — Regional value content' }];
      return <DropdownField field={{ ...field, key: col.key, label: col.label, type: 'DROPDOWN', required: col.required, options: criteriaOpts }} value={val} onChange={onChange} />;
    }
    if (col.type === 'CURRENCY') {
      const currOpts = [{ value: 'SGD', label: 'SGD' }, { value: 'USD', label: 'USD' }, { value: 'EUR', label: 'EUR' }, { value: 'GBP', label: 'GBP' }, { value: 'JPY', label: 'JPY' }, { value: 'CNY', label: 'CNY' }];
      return <DropdownField field={{ ...field, key: col.key, label: col.label, type: 'DROPDOWN', required: col.required, options: currOpts }} value={val} onChange={onChange} />;
    }
    return (
      <input type={col.type === 'NUMBER' ? 'number' : 'text'}
        value={val ?? ''} onChange={e => onChange(col.type === 'NUMBER' ? Number(e.target.value) : e.target.value)}
        style={{ width: '100%', padding: '0.45rem 0.5rem', background: 'var(--clr-input-bg, rgba(255,255,255,0.05))',
          border: '1px solid var(--clr-border)', borderRadius: 6, color: 'var(--clr-text)', fontSize: '0.82rem' }} />
    );
  };

  return (
    <div style={{ marginBottom: '1.25rem' }}>
      <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--clr-text-2)', marginBottom: '0.5rem' }}>
        {label} {field.required && <span style={{ color: '#ef4444' }}>*</span>}
      </div>
      {error && <div style={{ fontSize: '0.72rem', color: '#ef4444', marginBottom: '0.4rem' }}>{error}</div>}

      <div style={{ overflowX: 'auto', border: '1px solid var(--clr-border)', borderRadius: 10 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
          <thead>
            <tr style={{ background: 'rgba(255,255,255,0.04)' }}>
              <th style={{ padding: '0.6rem 0.5rem', textAlign: 'center', width: 40, color: 'var(--clr-text-3)', fontWeight: 600, borderBottom: '1px solid var(--clr-border)' }}>#</th>
              {cols.map(col => (
                <th key={col.key} style={{ padding: '0.6rem 0.75rem', textAlign: 'left', width: col.width, color: 'var(--clr-text-3)', fontWeight: 600, borderBottom: '1px solid var(--clr-border)', whiteSpace: 'nowrap' }}>
                  {col.label} {col.required && <span style={{ color: '#ef4444' }}>*</span>}
                </th>
              ))}
              <th style={{ padding: '0.6rem 0.5rem', width: 40, borderBottom: '1px solid var(--clr-border)' }}></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr key={idx} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                <td style={{ padding: '0.4rem 0.5rem', textAlign: 'center', color: 'var(--clr-text-3)', fontSize: '0.75rem' }}>{idx + 1}</td>
                {cols.map(col => (
                  <td key={col.key} style={{ padding: '0.4rem 0.5rem', minWidth: col.width ?? 80 }}>
                    {cellInput(col, row[col.key], v => updateRow(idx, col.key, v))}
                  </td>
                ))}
                <td style={{ padding: '0.4rem 0.5rem', textAlign: 'center' }}>
                  <button type="button" onClick={() => removeRow(idx)} disabled={rows.length <= minRows}
                    style={{ background: 'none', border: 'none', color: '#ef4444', cursor: rows.length <= minRows ? 'not-allowed' : 'pointer', fontSize: '1rem', opacity: rows.length <= minRows ? 0.3 : 1 }}>🗑</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <button type="button" onClick={addRow} disabled={rows.length >= maxRows}
        style={{ marginTop: '0.6rem', padding: '0.4rem 1rem', background: 'rgba(79,114,250,0.1)', color: 'var(--clr-primary)',
          border: '1px dashed rgba(79,114,250,0.4)', borderRadius: 6, cursor: rows.length >= maxRows ? 'not-allowed' : 'pointer',
          fontSize: '0.8rem', fontWeight: 600, opacity: rows.length >= maxRows ? 0.5 : 1, transition: 'all 0.15s' }}>
        + Add Row
      </button>
    </div>
  );
}

// ── Master Field Renderer ─────────────────────────────────────
export function FieldRenderer({ field, value, onChange, error, signatories }: {
  field: FormTemplateField;
  value: any;
  onChange: (v: any) => void;
  error?: string;
  signatories?: any[];
}) {
  switch (field.type) {
    case 'TEXT': case 'TEXTAREA': case 'EMAIL': case 'PHONE': case 'NUMBER':
      return <TextField field={field} value={value} onChange={onChange} error={error} />;
    case 'DATE': case 'DATETIME':
      return <DateField field={field} value={value} onChange={onChange} error={error} />;
    case 'DROPDOWN': case 'RADIO':
      return <DropdownField field={field} value={value} onChange={onChange} error={error} />;
    case 'MULTI_SELECT': case 'CHECKBOX':
      return <MultiSelectField field={field} value={value} onChange={onChange} error={error} />;
    case 'ADDRESS_BLOCK':
      return <AddressBlockField field={field} value={value} onChange={onChange} error={error} />;
    case 'COUNTRY_SELECTOR':
      return <CountrySelectorField field={field} value={value} onChange={onChange} error={error} />;
    case 'CURRENCY':
      return <CurrencyField field={field} value={value} onChange={onChange} error={error} />;
    case 'HS_CODE_SELECTOR':
      return <HsCodeSelectorField field={field} value={value} onChange={onChange} error={error} />;
    case 'TABLE_GRID':
      return <TableGridField field={field} value={value} onChange={onChange} error={error} />;
    case 'FILE_UPLOAD':
      return <FileUploadField field={field} value={value} onChange={onChange} error={error} />;
    case 'DECLARATION':
      return <DeclarationField field={field} value={value} onChange={onChange} error={error} />;
    case 'SIGNATURE':
      return <SignatureField field={field} value={value} onChange={onChange} error={error} signatories={signatories} />;
    case 'STATIC_TEXT':
      return <StaticTextField field={field} />;
    case 'DIVIDER':
      return <DividerField />;
    default:
      return <TextField field={field} value={value} onChange={onChange} error={error} />;
  }
}
