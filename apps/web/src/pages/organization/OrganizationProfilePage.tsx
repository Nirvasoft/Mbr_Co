import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { organizationApi, Organization, KycStatus, RiskScoreResult } from '../../api/organization.api';
import { membershipApi, Membership, MembershipStatus } from '../../api/membership.api';
import { MembershipStatusCard } from '../../components/membership/MembershipStatusCard';
import { OrgStatusBadge, RiskLevelBadge } from '../../components/org/OrgStatusBadge';
import { RiskScoreMeter } from '../../components/org/RiskScoreMeter';
import { KycStatusTimeline } from '../../components/org/KycStatusTimeline';
import { UploadDocumentDrawer } from '../../components/org/UploadDocumentDrawer';
import { RiskHistoryChart, RiskHistoryPoint } from '../../components/org/RiskHistoryChart';

type TabId = 'overview' | 'contacts' | 'signatories' | 'documents' | 'kyc' | 'branches' | 'risk' | 'membership';

const TABS: { id: TabId; label: string; icon: string }[] = [
  { id: 'overview',    label: 'Overview',    icon: '🏢' },
  { id: 'contacts',    label: 'Contacts',    icon: '👥' },
  { id: 'signatories', label: 'Signatories', icon: '✍️' },
  { id: 'documents',   label: 'Documents',   icon: '📄' },
  { id: 'kyc',        label: 'KYC',          icon: '🔍' },
  { id: 'branches',   label: 'Branches',     icon: '🌿' },
  { id: 'risk',       label: 'Risk',         icon: '⚡' },
  { id: 'membership', label: 'Membership',   icon: '🌟' },
];

const DOC_TYPE_LABELS: Record<string, string> = {
  BIZREG: 'Business Registration', ACRA: 'ACRA Filing', MOA: 'Memorandum of Association',
  AOA: 'Articles of Association', PASSPORT_IC: 'Passport/ID', BANKSTATEMENT: 'Bank Statement',
  FINANCIALS: 'Financial Statements', EXPORTLICENCE: 'Export Licence',
  DICA: 'DICA Registration', MYCO: 'MyCO Registration', TAX_COMPLIANCE: 'Tax Compliance', OTHER: 'Other',
};

export default function OrganizationProfilePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [org, setOrg]               = useState<Organization | null>(null);
  const [kycStatus, setKycStatus]   = useState<KycStatus | null>(null);
  const [riskData, setRiskData]     = useState<RiskScoreResult | null>(null);
  const [riskHistory, setRiskHistory] = useState<RiskHistoryPoint[]>([]);
  const [membership, setMembership] = useState<Membership | null>(null);  // Gap 7
  const [memberStatus, setMemberStatus] = useState<MembershipStatus | null>(null); // Gap 7
  const [activeTab, setActiveTab]   = useState<TabId>('overview');
  const [loading, setLoading]       = useState(true);
  const [kycLoading, setKycLoading] = useState(false);
  const [error, setError]           = useState('');
  const [showUploadDrawer, setShowUploadDrawer] = useState(false);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    Promise.all([
      organizationApi.getById(id),
      organizationApi.getKyc(id),
      organizationApi.getRiskScore(id),
    ]).then(([orgRes, kycRes, riskRes]) => {
      setOrg(orgRes.data.data);
      setKycStatus(kycRes.data.data);
      setRiskData(riskRes.data.data);
    }).catch(() => setError('Failed to load organization'))
      .finally(() => setLoading(false));

    // Fetch membership data independently (Gap 7)
    membershipApi.list({ orgId: id, page: 1, limit: 1 })
      .then((res) => setMembership(res.data.data[0] ?? null))
      .catch(() => setMembership(null));
  }, [id]);

  // Lazy-load MembershipStatus when membership tab is opened (Gap 7)
  useEffect(() => {
    if (activeTab !== 'membership' || !membership) return;
    membershipApi.getStatus(membership.id)
      .then((res) => setMemberStatus(res.data.data))
      .catch(() => setMemberStatus(null));
  }, [activeTab, membership?.id]);

  const handleKycApprove = async () => {
    if (!id || !window.confirm('Approve KYC for this organization?')) return;
    setKycLoading(true);
    try {
      const res = await organizationApi.approveKyc(id, { notes: 'KYC approved by admin' });
      setKycStatus(res.data.data);
      const orgRes = await organizationApi.getById(id);
      setOrg(orgRes.data.data);
    } finally { setKycLoading(false); }
  };

  const handleKycReject = async () => {
    const reason = window.prompt('Enter rejection reason:');
    if (!id || !reason) return;
    setKycLoading(true);
    try {
      const res = await organizationApi.rejectKyc(id, reason);
      setKycStatus(res.data.data);
    } finally { setKycLoading(false); }
  };

  const handleRecalcRisk = async () => {
    if (!id) return;
    const res = await organizationApi.recalcRisk(id);
    setRiskData((res.data as any).data);
    // Refresh history after recalc (Gap P2 #9)
    organizationApi.getRiskHistory(id).then((r) => setRiskHistory((r.data as any).data || []));
  };

  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', color: 'var(--clr-text-3)' }}>
      Loading organization…
    </div>
  );

  if (error || !org) return (
    <div style={{ textAlign: 'center', padding: '4rem', color: '#ef4444' }}>
      <div style={{ fontSize: '2rem', marginBottom: '1rem' }}>⚠️</div>
      {error || 'Organization not found'}
      <br />
      <button className="btn btn-ghost" style={{ marginTop: '1rem' }} onClick={() => navigate('/organizations')}>
        ← Back to list
      </button>
    </div>
  );

  const kycRecord = org.kycRecords?.[0];

  return (
    <div style={{ minHeight: '100vh', background: 'var(--clr-bg)', color: 'var(--clr-text)' }}>

      {/* ---- Hero Header ---- */}
      <div style={{
        padding: '2rem 2.5rem',
        background: 'linear-gradient(135deg, rgba(79,114,250,0.08), rgba(99,102,241,0.04))',
        borderBottom: '1px solid var(--clr-border)',
      }}>
        <button className="btn btn-ghost" style={{ fontSize: '0.8rem', marginBottom: '1rem', padding: '0.3rem 0.75rem' }}
          onClick={() => navigate('/organizations')}>
          ← Organizations
        </button>

        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '1.5rem', flexWrap: 'wrap' }}>
          {/* Logo placeholder */}
          <div style={{
            width: 72, height: 72, borderRadius: 16, flexShrink: 0,
            background: 'linear-gradient(135deg, var(--clr-primary), #6366f1)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '1.75rem', fontWeight: 800, color: '#fff',
          }}>
            {org.legalName.charAt(0)}
          </div>

          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
              <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>{org.legalName}</h1>
              <OrgStatusBadge status={org.status} />
              <RiskLevelBadge level={org.riskLevel} />
            </div>
            {org.tradeName && <p style={{ margin: 0, color: 'var(--clr-text-3)', fontSize: '0.875rem' }}>{org.tradeName}</p>}
            <div style={{ display: 'flex', gap: '1.25rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
              {org.uen && <span style={{ fontSize: '0.8rem', color: 'var(--clr-text-2)' }}>UEN: <strong>{org.uen}</strong></span>}
              {org.countryCode && <span style={{ fontSize: '0.8rem', color: 'var(--clr-text-2)' }}>Country: <strong>{org.countryCode}</strong></span>}
              {org.businessType && <span style={{ fontSize: '0.8rem', color: 'var(--clr-text-2)' }}>Type: <strong>{org.businessType}</strong></span>}
            </div>
          </div>

          {/* Risk Score */}
          {riskData && (
            <RiskScoreMeter score={riskData.riskScore} riskLevel={riskData.riskLevel} size={110} />
          )}

          {/* Action buttons */}
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignSelf: 'flex-start' }}>
            {org.status === 'PENDING_KYC' && kycRecord?.status === 'IN_REVIEW' && (
              <>
                <button className="btn" style={{ background: '#10d9a0', color: '#000', fontSize: '0.8rem' }}
                  onClick={handleKycApprove} disabled={kycLoading}>
                  ✓ Approve KYC
                </button>
                <button className="btn" style={{ background: '#ef4444', color: '#fff', fontSize: '0.8rem' }}
                  onClick={handleKycReject} disabled={kycLoading}>
                  ✗ Reject KYC
                </button>
              </>
            )}
            {org.status === 'ACTIVE' && (
              <button className="btn btn-ghost" style={{ fontSize: '0.8rem' }}
                onClick={() => { /* TODO: suspend modal */ }}>
                ⏸ Suspend
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ---- Tabs ---- */}
      <div style={{
        display: 'flex', gap: 0, borderBottom: '1px solid var(--clr-border)',
        background: 'rgba(255,255,255,0.02)', overflowX: 'auto',
      }}>
        {TABS.map((tab) => (
          <button
            key={tab.id}
            id={`tab-${tab.id}`}
            onClick={() => setActiveTab(tab.id)}
            style={{
              padding: '0.875rem 1.25rem', border: 'none', cursor: 'pointer',
              background: 'transparent', whiteSpace: 'nowrap',
              color: activeTab === tab.id ? 'var(--clr-primary)' : 'var(--clr-text-3)',
              fontWeight: activeTab === tab.id ? 600 : 400,
              borderBottom: activeTab === tab.id ? '2px solid var(--clr-primary)' : '2px solid transparent',
              fontSize: '0.875rem', transition: 'all 0.15s',
              display: 'flex', alignItems: 'center', gap: '0.4rem',
            }}
          >
            <span>{tab.icon}</span>{tab.label}
          </button>
        ))}
      </div>

      {/* ---- Tab Content ---- */}
      <div style={{ padding: '2rem 2.5rem', maxWidth: 1100 }}>

        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
            <div style={{ gridColumn: '1 / -1' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '1rem', color: 'var(--clr-text-2)' }}>
                Company Details
              </h3>
              <div style={{
                background: 'var(--clr-surface)', borderRadius: 12,
                border: '1px solid var(--clr-border)', padding: '1.5rem',
                display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '1rem',
              }}>
                {[
                  { label: 'Legal Name', value: org.legalName },
                  { label: 'Trade Name', value: org.tradeName || '—' },
                  { label: 'UEN', value: org.uen || '—' },
                  { label: 'Tax ID', value: org.taxId || '—' },
                  { label: 'Registration No.', value: org.registrationNumber || '—' },
                  { label: 'Country', value: org.countryCode },
                  { label: 'Business Type', value: org.businessType || '—' },
                  { label: 'Industry Code', value: org.industryCode || '—' },
                  { label: 'Incorporation Date', value: org.incorporationDate ? new Date(org.incorporationDate).toLocaleDateString() : '—' },
                  { label: 'Export License', value: org.exportLicenseNo || '—' },
                  { label: 'License Expiry', value: org.exportLicenseExpiry ? new Date(org.exportLicenseExpiry).toLocaleDateString() : '—' },
                  { label: 'Registered', value: new Date(org.createdAt).toLocaleDateString() },
                ].map(({ label, value }) => (
                  <div key={label}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--clr-text-3)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.2rem' }}>{label}</div>
                    <div style={{ fontSize: '0.9rem', color: 'var(--clr-text)', fontWeight: 500 }}>{value}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Addresses */}
            {org.addresses && org.addresses.length > 0 && (
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '1rem', color: 'var(--clr-text-2)' }}>Addresses</h3>
                {org.addresses.map((addr) => (
                  <div key={addr.id} style={{
                    background: 'var(--clr-surface)', borderRadius: 10,
                    border: `1px solid ${addr.isPrimary ? 'var(--clr-primary)40' : 'var(--clr-border)'}`,
                    padding: '1rem', marginBottom: '0.75rem',
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                      <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--clr-primary)', background: 'rgba(79,114,250,0.1)', padding: '0.15rem 0.5rem', borderRadius: 4 }}>
                        {addr.type}
                      </span>
                      {addr.isPrimary && <span style={{ fontSize: '0.7rem', color: '#10d9a0' }}>Primary</span>}
                    </div>
                    <p style={{ margin: 0, fontSize: '0.875rem', lineHeight: 1.6, color: 'var(--clr-text-2)' }}>
                      {addr.line1}{addr.line2 ? `, ${addr.line2}` : ''}<br />
                      {addr.city}{addr.state ? `, ${addr.state}` : ''} {addr.postalCode}<br />
                      {addr.countryCode}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* CONTACTS TAB */}
        {activeTab === 'contacts' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--clr-text-2)', margin: 0 }}>Contact Persons</h3>
              <button className="btn btn-ghost" style={{ fontSize: '0.8rem' }}>+ Add Contact</button>
            </div>
            {!org.contactPersons?.length ? (
              <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--clr-text-3)' }}>No contacts yet.</div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1rem' }}>
                {org.contactPersons?.map((c) => (
                  <div key={c.id} style={{
                    background: 'var(--clr-surface)', borderRadius: 12,
                    border: `1px solid ${c.isPrimary ? 'rgba(79,114,250,0.3)' : 'var(--clr-border)'}`,
                    padding: '1.25rem',
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                      <div style={{
                        width: 40, height: 40, borderRadius: '50%',
                        background: 'linear-gradient(135deg, var(--clr-primary), #6366f1)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        color: '#fff', fontWeight: 700, fontSize: '1rem',
                      }}>
                        {c.firstName.charAt(0)}
                      </div>
                      {c.isPrimary && <span style={{ fontSize: '0.7rem', color: '#10d9a0', fontWeight: 600 }}>✓ Primary</span>}
                    </div>
                    <div style={{ fontWeight: 600 }}>{c.firstName} {c.lastName}</div>
                    {c.designation && <div style={{ fontSize: '0.8rem', color: 'var(--clr-text-3)', marginTop: '0.15rem' }}>{c.designation}</div>}
                    <div style={{ marginTop: '0.75rem', fontSize: '0.8125rem', color: 'var(--clr-text-2)' }}>
                      <div>✉️ {c.email}</div>
                      {c.phone && <div>📞 {c.phone}</div>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SIGNATORIES TAB */}
        {activeTab === 'signatories' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--clr-text-2)', margin: 0 }}>Authorized Signatories</h3>
              <button className="btn btn-ghost" style={{ fontSize: '0.8rem' }}>+ Add Signatory</button>
            </div>
            {!org.signatories?.length ? (
              <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--clr-text-3)' }}>No signatories added yet.</div>
            ) : (
              <div style={{ display: 'grid', gap: '1rem' }}>
                {org.signatories?.map((s) => (
                  <div key={s.id} style={{
                    background: 'var(--clr-surface)', borderRadius: 12,
                    border: '1px solid var(--clr-border)', padding: '1.25rem',
                    display: 'flex', alignItems: 'center', gap: '1.5rem',
                  }}>
                    <div style={{
                      width: 52, height: 52, borderRadius: 10, flexShrink: 0,
                      background: s.signatureUrl ? 'transparent' : 'rgba(79,114,250,0.1)',
                      border: '1px solid var(--clr-border)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '1.25rem', color: 'var(--clr-primary)',
                    }}>
                      ✍️
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600 }}>{s.firstName} {s.lastName}</div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--clr-text-3)' }}>{s.designation}</div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--clr-text-2)', marginTop: '0.25rem' }}>✉️ {s.email}</div>
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--clr-text-3)', textAlign: 'right' }}>
                      {s.authorizedFrom && <div>From: {new Date(s.authorizedFrom).toLocaleDateString()}</div>}
                      {s.authorizedTo && <div>To: {new Date(s.authorizedTo).toLocaleDateString()}</div>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* DOCUMENTS TAB */}
        {activeTab === 'documents' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--clr-text-2)', margin: 0 }}>Documents</h3>
              <button className="btn btn-ghost" style={{ fontSize: '0.8rem' }}
                onClick={() => setShowUploadDrawer(true)}>
                ⬆ Upload Document
              </button>
            </div>
            {!org.documents?.length ? (
              <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--clr-text-3)' }}>No documents uploaded yet.</div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '1rem' }}>
                {org.documents?.map((doc) => (
                  <div key={doc.id} style={{
                    background: 'var(--clr-surface)', borderRadius: 12,
                    border: `1px solid ${doc.isVerified ? 'rgba(16,217,160,0.25)' : 'var(--clr-border)'}`,
                    padding: '1.25rem',
                  }}>
                    <div style={{ fontSize: '2rem', marginBottom: '0.75rem' }}>
                      {doc.mimeType.includes('pdf') ? '📄' : doc.mimeType.includes('image') ? '🖼' : '📁'}
                    </div>
                    <div style={{ fontWeight: 600, fontSize: '0.875rem', marginBottom: '0.25rem' }}>{doc.name}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)', marginBottom: '0.5rem' }}>
                      {DOC_TYPE_LABELS[doc.type] || doc.type}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{
                        fontSize: '0.7rem', fontWeight: 600, padding: '0.15rem 0.5rem', borderRadius: 4,
                        background: doc.isVerified ? 'rgba(16,217,160,0.1)' : 'rgba(245,158,11,0.1)',
                        color: doc.isVerified ? '#10d9a0' : '#f59e0b',
                      }}>
                        {doc.isVerified ? '✓ Verified' : '⏳ Pending'}
                      </span>
                      <span style={{ fontSize: '0.7rem', color: 'var(--clr-text-3)' }}>
                        v{doc.version}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Upload Drawer (Gap P2 #8) */}
        {showUploadDrawer && id && (
          <UploadDocumentDrawer
            orgId={id}
            onClose={() => setShowUploadDrawer(false)}
            onUploaded={async () => {
              const [orgRes, kycRes] = await Promise.all([
                organizationApi.getById(id),
                organizationApi.getKyc(id),
              ]);
              setOrg(orgRes.data.data);
              setKycStatus(kycRes.data.data);
            }}
          />
        )}

        {/* KYC TAB */}
        {activeTab === 'kyc' && kycStatus && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 350px', gap: '1.5rem' }}>
            <div>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--clr-text-2)', marginBottom: '1rem' }}>
                KYC Document Checklist
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {kycStatus.checklist.map((item) => (
                  <div key={item.docType} style={{
                    background: 'var(--clr-surface)', borderRadius: 10,
                    border: `1px solid ${item.status === 'VERIFIED' ? 'rgba(16,217,160,0.2)' : item.status === 'UPLOADED' ? 'rgba(245,158,11,0.2)' : item.required ? 'rgba(239,68,68,0.2)' : 'var(--clr-border)'}`,
                    padding: '0.875rem 1rem',
                    display: 'flex', alignItems: 'center', gap: '1rem',
                  }}>
                    <span style={{ fontSize: '1.25rem' }}>
                      {item.status === 'VERIFIED' ? '✅' : item.status === 'UPLOADED' ? '⏳' : item.required ? '❌' : '⬜'}
                    </span>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>{item.description}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)', marginTop: '0.15rem' }}>
                        {DOC_TYPE_LABELS[item.docType]} {item.required ? '· Required' : '· Optional'}
                      </div>
                    </div>
                    <span style={{
                      fontSize: '0.75rem', fontWeight: 600, padding: '0.2rem 0.6rem', borderRadius: 20,
                      background: item.status === 'VERIFIED' ? 'rgba(16,217,160,0.1)' : item.status === 'UPLOADED' ? 'rgba(245,158,11,0.1)' : 'rgba(100,116,139,0.1)',
                      color: item.status === 'VERIFIED' ? '#10d9a0' : item.status === 'UPLOADED' ? '#f59e0b' : 'var(--clr-text-3)',
                    }}>
                      {item.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--clr-text-2)', marginBottom: '1rem' }}>KYC History</h3>
              <KycStatusTimeline records={org.kycRecords || []} />
            </div>
          </div>
        )}

        {/* BRANCHES TAB */}
        {activeTab === 'branches' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--clr-text-2)', margin: 0 }}>Branch Hierarchy</h3>
              <button className="btn btn-ghost" style={{ fontSize: '0.8rem' }}>+ Add Branch</button>
            </div>
            {org.parent && (
              <div style={{ marginBottom: '1rem', padding: '0.75rem 1rem', background: 'rgba(79,114,250,0.08)', borderRadius: 8, fontSize: '0.875rem', color: 'var(--clr-text-2)' }}>
                Parent: <strong>{org.parent.legalName}</strong>
              </div>
            )}
            {!org.branches?.length ? (
              <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--clr-text-3)' }}>No branches registered.</div>
            ) : (
              <div style={{ display: 'grid', gap: '0.75rem' }}>
                {org.branches?.map((branch) => (
                  <div key={branch.id}
                    style={{ background: 'var(--clr-surface)', borderRadius: 10, border: '1px solid var(--clr-border)', padding: '1rem', display: 'flex', alignItems: 'center', gap: '1rem', cursor: 'pointer' }}
                    onClick={() => navigate(`/organizations/${branch.id}`)}>
                    <span style={{ fontSize: '1.5rem' }}>🌿</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600 }}>{branch.legalName}</div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--clr-text-3)' }}>{branch.type}</div>
                    </div>
                    <OrgStatusBadge status={branch.status} size="sm" />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* RISK TAB */}
        {activeTab === 'risk' && riskData && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--clr-text-2)', margin: 0 }}>Risk Score Breakdown</h3>
              <button className="btn btn-ghost" style={{ fontSize: '0.8rem' }} onClick={handleRecalcRisk}>
                ↻ Recalculate
              </button>
            </div>

            <div style={{ display: 'flex', gap: '2rem', alignItems: 'flex-start', flexWrap: 'wrap' }}>
              <RiskScoreMeter score={riskData.riskScore} riskLevel={riskData.riskLevel} size={180} />

              <div style={{ flex: 1, minWidth: 280 }}>
                {riskData.factors.map((factor) => (
                  <div key={factor.factor} style={{ marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                      <span style={{ fontSize: '0.875rem', fontWeight: 600 }}>
                        {factor.factor.replace(/_/g, ' ')}
                      </span>
                      <span style={{ fontSize: '0.875rem', fontWeight: 700, color: factor.score > 60 ? '#ef4444' : factor.score > 30 ? '#f59e0b' : '#10d9a0' }}>
                        {factor.score}/100
                      </span>
                    </div>
                    <div style={{ height: 6, background: 'rgba(255,255,255,0.06)', borderRadius: 3, overflow: 'hidden' }}>
                      <div style={{
                        height: '100%', borderRadius: 3,
                        width: `${factor.score}%`,
                        background: factor.score > 60 ? '#ef4444' : factor.score > 30 ? '#f59e0b' : '#10d9a0',
                        transition: 'width 0.8s ease',
                      }} />
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)', marginTop: '0.2rem' }}>
                      {factor.detail} · Weight: {(factor.weight * 100).toFixed(0)}%
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ marginTop: '1.5rem', fontSize: '0.75rem', color: 'var(--clr-text-3)' }}>
              Last calculated: {new Date(riskData.lastUpdated).toLocaleString()} ·
              Next review: {new Date(riskData.nextReviewDate).toLocaleDateString()}
            </div>

            {/* Risk History Chart (Gap P2 #9) */}
            <div style={{ marginTop: '2rem' }}>
              <h4 style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--clr-text-2)', marginBottom: '1rem' }}>
                📈 Risk Score History
              </h4>
              <div style={{ background: 'var(--clr-surface)', borderRadius: 12, border: '1px solid var(--clr-border)', padding: '1.25rem' }}>
                <RiskHistoryChart history={riskHistory} height={220} />
              </div>
            </div>
          </div>
        )}
        {/* MEMBERSHIP TAB — Gap 7 */}
        {activeTab === 'membership' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--clr-text-2)', margin: 0 }}>Membership</h3>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                {!membership && (
                  <button
                    className="btn btn-primary"
                    style={{ fontSize: '0.8rem' }}
                    onClick={() => navigate('/memberships/apply')}
                  >
                    + Apply for Membership
                  </button>
                )}
                {membership && membership.status === 'ACTIVE' && (
                  <>
                    <button
                      className="btn btn-ghost"
                      style={{ fontSize: '0.8rem' }}
                      onClick={() => navigate(`/memberships/${membership.id}`)}
                    >
                      View Details
                    </button>
                    <button
                      className="btn btn-primary"
                      style={{ fontSize: '0.8rem' }}
                      onClick={() => navigate(`/memberships/${membership.id}`)}
                    >
                      ↑ Upgrade / Renew
                    </button>
                  </>
                )}
              </div>
            </div>

            {!membership ? (
              <div style={{
                textAlign: 'center', padding: '4rem 2rem',
                background: 'var(--clr-surface)', borderRadius: 12,
                border: '2px dashed var(--clr-border)', color: 'var(--clr-text-3)',
              }}>
                <div style={{ fontSize: '3rem', marginBottom: '0.75rem' }}>🌟</div>
                <div style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '0.5rem' }}>No Membership Yet</div>
                <div style={{ fontSize: '0.875rem', marginBottom: '1.5rem' }}>
                  This organization has not applied for a membership.
                </div>
                <button
                  className="btn btn-primary"
                  onClick={() => navigate('/memberships/apply')}
                >
                  Apply for Membership
                </button>
              </div>
            ) : (
              <div>
                {/* Membership Status Card — rendered only when status is loaded */}
                {memberStatus ? (
                  <MembershipStatusCard status={memberStatus} compact={false} />
                ) : (
                  <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--clr-text-3)' }}>
                    Loading status...
                  </div>
                )}

                {/* Quick info row */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', marginTop: '1.25rem' }}>
                  {[
                    { label: 'Member No', value: membership.memberNo },
                    { label: 'Tier', value: membership.tier?.name ?? '—' },
                    { label: 'Auto-Renew', value: membership.autoRenew ? '✅ On' : '❌ Off' },
                    { label: 'Applied', value: new Date(membership.appliedAt).toLocaleDateString() },
                    { label: 'Start Date', value: membership.startDate ? new Date(membership.startDate).toLocaleDateString() : '—' },
                    { label: 'Expiry', value: membership.endDate ? new Date(membership.endDate).toLocaleDateString() : '—' },
                  ].map((item) => (
                    <div key={item.label} style={{
                      background: 'var(--clr-surface)', borderRadius: 10,
                      border: '1px solid var(--clr-border)', padding: '1rem',
                    }}>
                      <div style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)', marginBottom: '0.25rem' }}>{item.label}</div>
                      <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{item.value}</div>
                    </div>
                  ))}
                </div>

                <div style={{ marginTop: '1.25rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <button
                    className="btn btn-ghost"
                    style={{ fontSize: '0.8rem' }}
                    onClick={() => navigate(`/memberships/${membership.id}`)}
                  >
                    📄 View Full Details & History
                  </button>
                  {membership.status === 'ACTIVE' && (
                    <button
                      className="btn btn-ghost"
                      style={{ fontSize: '0.8rem', color: 'var(--clr-warning, #f59e0b)' }}
                      onClick={() => navigate(`/memberships/${membership.id}`)}
                    >
                      ⚠️ Suspend Membership
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
