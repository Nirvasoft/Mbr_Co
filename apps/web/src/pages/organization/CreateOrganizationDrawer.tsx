import React, { useState, useCallback } from 'react';
import { organizationApi, Organization } from '../../api/organization.api';

interface Props {
  onClose: () => void;
  onCreated: (org: Organization) => void;
}

type Step = 1 | 2 | 3 | 4;

const STEP_LABELS = ['Company Info', 'Address', 'Contact Person', 'Review'];

const COUNTRIES = [
  { code: 'MM', label: '🇲🇲 Myanmar' },
  { code: 'SG', label: '🇸🇬 Singapore' },
  { code: 'TH', label: '🇹🇭 Thailand' },
  { code: 'MY', label: '🇲🇾 Malaysia' },
  { code: 'ID', label: '🇮🇩 Indonesia' },
  { code: 'PH', label: '🇵🇭 Philippines' },
  { code: 'VN', label: '🇻🇳 Vietnam' },
  { code: 'CN', label: '🇨🇳 China' },
  { code: 'JP', label: '🇯🇵 Japan' },
  { code: 'KR', label: '🇰🇷 South Korea' },
  { code: 'AU', label: '🇦🇺 Australia' },
  { code: 'GB', label: '🇬🇧 United Kingdom' },
  { code: 'US', label: '🇺🇸 United States' },
  { code: 'DE', label: '🇩🇪 Germany' },
];

const FieldStyle: React.CSSProperties = {
  width: '100%', padding: '0.65rem 0.875rem',
  background: 'rgba(255,255,255,0.04)',
  border: '1px solid var(--clr-border)',
  borderRadius: '8px', color: 'var(--clr-text)',
  fontSize: '0.875rem', boxSizing: 'border-box',
};

const LabelStyle: React.CSSProperties = {
  display: 'block', fontSize: '0.78rem', fontWeight: 600,
  color: 'var(--clr-text-2)', marginBottom: '0.35rem',
  textTransform: 'uppercase', letterSpacing: '0.04em',
};

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: '1rem' }}>
      <label style={LabelStyle}>{label}{required && <span style={{ color: '#ef4444', marginLeft: 2 }}>*</span>}</label>
      {children}
    </div>
  );
}

export function CreateOrganizationDrawer({ onClose, onCreated }: Props) {
  const [step, setStep] = useState<Step>(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [company, setCompany] = useState({
    legalName: '', tradeName: '', uen: '', taxId: '', registrationNumber: '',
    countryCode: 'MM', businessType: '', industryCode: '', type: 'COMPANY',
    incorporationDate: '',
  });

  const [address, setAddress] = useState({
    type: 'REGISTERED', line1: '', line2: '', city: '',
    state: '', postalCode: '', countryCode: 'MM',
  });

  const [contact, setContact] = useState({
    firstName: '', lastName: '', designation: '', email: '',
    phone: '', mobile: '', isPrimary: true,
  });

  const updateCompany = (k: string, v: string) => setCompany((p) => ({ ...p, [k]: v }));
  const updateAddress = (k: string, v: string) => setAddress((p) => ({ ...p, [k]: v }));
  const updateContact = (k: string, v: string) => setContact((p) => ({ ...p, [k]: v }));

  const canProceed = useCallback(() => {
    if (step === 1) return company.legalName.trim().length >= 2 && company.countryCode;
    if (step === 2) return address.line1.trim() && address.city.trim() && address.postalCode.trim();
    if (step === 3) return contact.firstName.trim() && contact.lastName.trim() && contact.email.includes('@');
    return true;
  }, [step, company, address, contact]);

  const handleSubmit = async () => {
    setLoading(true);
    setError('');
    try {
      const payload = {
        legalName:          company.legalName,
        tradeName:          company.tradeName || undefined,
        uen:                company.uen || undefined,
        taxId:              company.taxId || undefined,
        registrationNumber: company.registrationNumber || undefined,
        countryCode:        company.countryCode,
        businessType:       company.businessType || undefined,
        industryCode:       company.industryCode || undefined,
        type:               company.type,
        incorporationDate:  company.incorporationDate || undefined,
        address: {
          type:        address.type,
          line1:       address.line1,
          line2:       address.line2 || undefined,
          city:        address.city,
          state:       address.state || undefined,
          postalCode:  address.postalCode,
          countryCode: address.countryCode,
        },
        contactPerson: {
          firstName:   contact.firstName,
          lastName:    contact.lastName,
          designation: contact.designation || undefined,
          email:       contact.email,
          phone:       contact.phone || undefined,
          mobile:      contact.mobile || undefined,
          isPrimary:   true,
        },
      };
      const res = await organizationApi.create(payload);
      onCreated((res.data as any).data);
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Failed to create organization');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* Backdrop */}
      <div
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 49, backdropFilter: 'blur(4px)' }}
        onClick={onClose}
      />

      {/* Drawer */}
      <div style={{
        position: 'fixed', right: 0, top: 0, bottom: 0,
        width: 520, background: 'var(--clr-surface)',
        borderLeft: '1px solid var(--clr-border)',
        zIndex: 50, display: 'flex', flexDirection: 'column',
        boxShadow: '-20px 0 60px rgba(0,0,0,0.4)',
        animation: 'slideInRight 0.25s ease',
      }}>

        {/* Header */}
        <div style={{
          padding: '1.5rem 1.75rem', borderBottom: '1px solid var(--clr-border)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Register Organization</h2>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--clr-text-3)' }}>
              Step {step} of 4 — {STEP_LABELS[step - 1]}
            </p>
          </div>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--clr-text-3)', fontSize: '1.25rem' }}
          >✕</button>
        </div>

        {/* Step progress */}
        <div style={{ display: 'flex', gap: 0, padding: '0 1.75rem', borderBottom: '1px solid var(--clr-border)' }}>
          {STEP_LABELS.map((label, i) => {
            const s = (i + 1) as Step;
            const done = s < step;
            const active = s === step;
            return (
              <div key={label} style={{ flex: 1, textAlign: 'center', padding: '0.625rem 0', position: 'relative' }}>
                <div style={{
                  width: 22, height: 22, borderRadius: '50%', margin: '0 auto 0.3rem',
                  background: done ? '#10d9a0' : active ? 'var(--clr-primary)' : 'rgba(255,255,255,0.06)',
                  border: `2px solid ${done ? '#10d9a0' : active ? 'var(--clr-primary)' : 'var(--clr-border)'}`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '0.7rem', fontWeight: 700,
                  color: done || active ? '#fff' : 'var(--clr-text-3)',
                }}>
                  {done ? '✓' : s}
                </div>
                <div style={{ fontSize: '0.65rem', color: active ? 'var(--clr-primary)' : 'var(--clr-text-3)', fontWeight: active ? 600 : 400 }}>
                  {label}
                </div>
              </div>
            );
          })}
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '1.5rem 1.75rem' }}>
          {error && (
            <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 8, padding: '0.75rem 1rem', marginBottom: '1rem', color: '#ef4444', fontSize: '0.875rem' }}>
              {error}
            </div>
          )}

          {/* STEP 1 — Company Info */}
          {step === 1 && (
            <div>
              <Field label="Legal Name" required>
                <input id="org-legal-name" style={FieldStyle} placeholder="e.g. ABC Trading Co., Ltd."
                  value={company.legalName} onChange={(e) => updateCompany('legalName', e.target.value)} />
              </Field>
              <Field label="Trade / Brand Name">
                <input style={FieldStyle} placeholder="Optional trade name"
                  value={company.tradeName} onChange={(e) => updateCompany('tradeName', e.target.value)} />
              </Field>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <Field label="Country" required>
                  <select id="org-country" style={FieldStyle}
                    value={company.countryCode} onChange={(e) => { updateCompany('countryCode', e.target.value); updateAddress('countryCode', e.target.value); }}>
                    {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
                  </select>
                </Field>
                <Field label="Org Type">
                  <select style={FieldStyle} value={company.type} onChange={(e) => updateCompany('type', e.target.value)}>
                    {['COMPANY','SUBSIDIARY','INDIVIDUAL'].map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </Field>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <Field label={company.countryCode === 'MM' ? 'DICA Reg No.' : 'UEN / Company No.'}>
                  <input style={FieldStyle} placeholder="Registration number"
                    value={company.uen} onChange={(e) => updateCompany('uen', e.target.value)} />
                </Field>
                <Field label="Tax ID">
                  <input style={FieldStyle} placeholder="Tax identification"
                    value={company.taxId} onChange={(e) => updateCompany('taxId', e.target.value)} />
                </Field>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <Field label="Business Type">
                  <input style={FieldStyle} placeholder="e.g. TRADING, MANUFACTURING"
                    value={company.businessType} onChange={(e) => updateCompany('businessType', e.target.value)} />
                </Field>
                <Field label="Industry Code">
                  <input style={FieldStyle} placeholder="e.g. 46900 (SSIC)"
                    value={company.industryCode} onChange={(e) => updateCompany('industryCode', e.target.value)} />
                </Field>
              </div>
              <Field label="Incorporation Date">
                <input type="date" style={FieldStyle}
                  value={company.incorporationDate} onChange={(e) => updateCompany('incorporationDate', e.target.value)} />
              </Field>
            </div>
          )}

          {/* STEP 2 — Address */}
          {step === 2 && (
            <div>
              <Field label="Address Type">
                <select style={FieldStyle} value={address.type} onChange={(e) => updateAddress('type', e.target.value)}>
                  {['REGISTERED','MAILING','OPERATIONAL'].map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </Field>
              <Field label="Address Line 1" required>
                <input style={FieldStyle} placeholder="Street address"
                  value={address.line1} onChange={(e) => updateAddress('line1', e.target.value)} />
              </Field>
              <Field label="Address Line 2">
                <input style={FieldStyle} placeholder="Apt, Suite, Floor (optional)"
                  value={address.line2} onChange={(e) => updateAddress('line2', e.target.value)} />
              </Field>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <Field label="City" required>
                  <input style={FieldStyle} placeholder="City"
                    value={address.city} onChange={(e) => updateAddress('city', e.target.value)} />
                </Field>
                <Field label="State / Region">
                  <input style={FieldStyle} placeholder="State or region"
                    value={address.state} onChange={(e) => updateAddress('state', e.target.value)} />
                </Field>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <Field label="Postal Code" required>
                  <input style={FieldStyle} placeholder="Postal / ZIP code"
                    value={address.postalCode} onChange={(e) => updateAddress('postalCode', e.target.value)} />
                </Field>
                <Field label="Country" required>
                  <select style={FieldStyle} value={address.countryCode} onChange={(e) => updateAddress('countryCode', e.target.value)}>
                    {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
                  </select>
                </Field>
              </div>
            </div>
          )}

          {/* STEP 3 — Contact Person */}
          {step === 3 && (
            <div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <Field label="First Name" required>
                  <input id="contact-first-name" style={FieldStyle} placeholder="First name"
                    value={contact.firstName} onChange={(e) => updateContact('firstName', e.target.value)} />
                </Field>
                <Field label="Last Name" required>
                  <input style={FieldStyle} placeholder="Last name"
                    value={contact.lastName} onChange={(e) => updateContact('lastName', e.target.value)} />
                </Field>
              </div>
              <Field label="Email" required>
                <input type="email" style={FieldStyle} placeholder="contact@company.com"
                  value={contact.email} onChange={(e) => updateContact('email', e.target.value)} />
              </Field>
              <Field label="Designation">
                <input style={FieldStyle} placeholder="e.g. Director, CEO, Manager"
                  value={contact.designation} onChange={(e) => updateContact('designation', e.target.value)} />
              </Field>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <Field label="Phone">
                  <input style={FieldStyle} placeholder="+95 9..."
                    value={contact.phone} onChange={(e) => updateContact('phone', e.target.value)} />
                </Field>
                <Field label="Mobile">
                  <input style={FieldStyle} placeholder="+95 9..."
                    value={contact.mobile} onChange={(e) => updateContact('mobile', e.target.value)} />
                </Field>
              </div>
            </div>
          )}

          {/* STEP 4 — Review */}
          {step === 4 && (
            <div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {[
                  {
                    title: '🏢 Company', items: [
                      ['Legal Name', company.legalName],
                      ['Trade Name', company.tradeName || '—'],
                      ['Country', company.countryCode],
                      ['UEN / Reg No.', company.uen || '—'],
                      ['Business Type', company.businessType || '—'],
                    ]
                  },
                  {
                    title: '📍 Address', items: [
                      ['Line 1', address.line1],
                      ['Line 2', address.line2 || '—'],
                      ['City', address.city],
                      ['Postal Code', address.postalCode],
                    ]
                  },
                  {
                    title: '👤 Contact', items: [
                      ['Name', `${contact.firstName} ${contact.lastName}`],
                      ['Email', contact.email],
                      ['Phone', contact.phone || '—'],
                    ]
                  },
                ].map(({ title, items }) => (
                  <div key={title} style={{ background: 'rgba(255,255,255,0.03)', borderRadius: 10, border: '1px solid var(--clr-border)', padding: '1rem' }}>
                    <div style={{ fontWeight: 700, marginBottom: '0.75rem', fontSize: '0.875rem' }}>{title}</div>
                    {items.map(([k, v]) => (
                      <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8125rem', marginBottom: '0.3rem' }}>
                        <span style={{ color: 'var(--clr-text-3)' }}>{k}</span>
                        <span style={{ color: 'var(--clr-text)', fontWeight: 500 }}>{v}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{
          padding: '1.25rem 1.75rem',
          borderTop: '1px solid var(--clr-border)',
          display: 'flex', gap: '0.75rem', justifyContent: 'space-between',
        }}>
          <button className="btn btn-ghost" onClick={step === 1 ? onClose : () => setStep((s) => (s - 1) as Step)}>
            {step === 1 ? 'Cancel' : '← Back'}
          </button>
          {step < 4 ? (
            <button
              id={`org-step-${step}-next`}
              className="btn btn-primary"
              disabled={!canProceed()}
              onClick={() => setStep((s) => (s + 1) as Step)}
            >
              Next →
            </button>
          ) : (
            <button
              id="org-submit-btn"
              className="btn btn-primary"
              disabled={loading}
              onClick={handleSubmit}
              style={{ minWidth: 140 }}
            >
              {loading ? <><span className="btn-spinner" /> Submitting…</> : '✓ Register Organization'}
            </button>
          )}
        </div>
      </div>

      <style>{`
        @keyframes slideInRight {
          from { transform: translateX(100%); }
          to { transform: translateX(0); }
        }
      `}</style>
    </>
  );
}
