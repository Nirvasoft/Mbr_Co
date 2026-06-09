/**
 * seed-demo.ts
 * ─────────────────────────────────────────────────────────────
 * Myanmar-context full demo data for all 13 modules.
 * Run:  npx ts-node --transpile-only prisma/seed-demo.ts
 * ─────────────────────────────────────────────────────────────
 */
import 'dotenv/config';
import { PrismaClient, Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const prisma = new PrismaClient({ log: [] });

// ─── helpers ───────────────────────────────────────────────────
const uuid = () => crypto.randomUUID();
const daysAgo  = (n: number) => new Date(Date.now() - n * 86400000);
const daysFrom = (n: number) => new Date(Date.now() + n * 86400000);
const D = (iso: string) => new Date(iso);

async function main() {
  console.log('\n🇲🇲  Myanmar COO System — Demo Data Seeder\n');

  // ═══════════════════════════════════════════════════════════
  // 0.  TENANT
  // ═══════════════════════════════════════════════════════════
  const tenant = await prisma.tenant.upsert({
    where: { code: 'DEFAULT' },
    update: { name: 'Myanmar Chamber of Commerce & Industry', domain: 'localhost' },
    create: {
      code: 'DEFAULT', name: 'Myanmar Chamber of Commerce & Industry',
      domain: 'localhost', isActive: true,
    },
  });
  const TID = tenant.id;
  console.log(`✅ Tenant: ${tenant.name}`);

  // ═══════════════════════════════════════════════════════════
  // 1.  MEMBERSHIP TIERS
  // ═══════════════════════════════════════════════════════════
  const tiers = await Promise.all([
    prisma.membershipTier.upsert({
      where: { tenantId_code: { tenantId: TID, code: 'BASIC' } },
      update: {},
      create: {
        tenantId: TID, code: 'BASIC', name: 'Basic Member', level: 1,
        description: 'For small & medium enterprises',
        annualFee: 500000, currency: 'MMK', validityMonths: 12,
        maxCooPerMonth: 10, autoApproval: false, sortOrder: 1,
        features: ['COO Issuance', 'Online Application', 'Certificate Verification'],
      },
    }),
    prisma.membershipTier.upsert({
      where: { tenantId_code: { tenantId: TID, code: 'PREMIUM' } },
      update: {},
      create: {
        tenantId: TID, code: 'PREMIUM', name: 'Premium Member', level: 2,
        description: 'For established exporters',
        annualFee: 1500000, currency: 'MMK', validityMonths: 12,
        maxCooPerMonth: 50, autoApproval: false, sortOrder: 2,
        features: ['COO Issuance', 'Priority Processing', 'Dedicated Officer', 'API Access', 'Bulk Upload'],
      },
    }),
    prisma.membershipTier.upsert({
      where: { tenantId_code: { tenantId: TID, code: 'CORPORATE' } },
      update: {},
      create: {
        tenantId: TID, code: 'CORPORATE', name: 'Corporate Member', level: 3,
        description: 'For large exporters & conglomerates',
        annualFee: 5000000, currency: 'MMK', validityMonths: 12,
        maxCooPerMonth: null, autoApproval: true, sortOrder: 3,
        features: ['Unlimited COO', 'Auto-Approval', 'White-label Portal', 'ERP Integration', 'Dedicated Account Manager'],
      },
    }),
    prisma.membershipTier.upsert({
      where: { tenantId_code: { tenantId: TID, code: 'ASSOCIATE' } },
      update: {},
      create: {
        tenantId: TID, code: 'ASSOCIATE', name: 'Associate Member', level: 1,
        description: 'For trade associations and startups',
        annualFee: 150000, currency: 'MMK', validityMonths: 12,
        maxCooPerMonth: 5, autoApproval: false, sortOrder: 0,
        features: ['COO Issuance (5/month)', 'Online Application'],
      },
    }),
  ]);
  const [tierBasic, tierPremium, tierCorporate, tierAssociate] = tiers;
  console.log(`✅ 4 Membership Tiers`);

  // ═══════════════════════════════════════════════════════════
  // 2.  USERS
  // ═══════════════════════════════════════════════════════════
  const adminPwd  = await bcrypt.hash('Admin@12345!',  12);
  const officerPwd = await bcrypt.hash('Officer@123!', 12);
  const exporterPwd = await bcrypt.hash('Exporter@123!', 12);

  const adminUser = await prisma.user.upsert({
    where: { tenantId_email: { tenantId: TID, email: 'admin@coo-system.com' } },
    update: {},
    create: {
      tenantId: TID, email: 'admin@coo-system.com',
      firstName: 'Kyaw', lastName: 'Zin Thant', displayName: 'Kyaw Zin Thant',
      passwordHash: adminPwd, isActive: true, isEmailVerified: true, passwordChangedAt: new Date(),
    },
  });

  const officerUser = await prisma.user.upsert({
    where: { tenantId_email: { tenantId: TID, email: 'officer@coo-system.com' } },
    update: {},
    create: {
      tenantId: TID, email: 'officer@coo-system.com',
      firstName: 'Myat', lastName: 'Thu', displayName: 'Myat Thu (CCB Officer)',
      passwordHash: officerPwd, isActive: true, isEmailVerified: true, passwordChangedAt: new Date(),
    },
  });

  const exporterUser = await prisma.user.upsert({
    where: { tenantId_email: { tenantId: TID, email: 'exporter@coo-system.com' } },
    update: {},
    create: {
      tenantId: TID, email: 'exporter@coo-system.com',
      firstName: 'Aung', lastName: 'Ko Ko', displayName: 'Aung Ko Ko',
      passwordHash: exporterPwd, isActive: true, isEmailVerified: true, passwordChangedAt: new Date(),
    },
  });
  console.log(`✅ 3 Users (admin / officer / exporter)`);

  // Assign roles
  const roleMap: Record<string, string> = {};
  const dbRoles = await prisma.role.findMany({ where: { tenantId: TID } });
  for (const r of dbRoles) roleMap[r.code] = r.id;

  for (const [userId, roleCode] of [
    [adminUser.id, 'SUPER_ADMIN'],
    [officerUser.id, 'CCB_OFFICER'],
    [exporterUser.id, 'EXPORTER'],
  ] as const) {
    const roleId = roleMap[roleCode];
    if (!roleId) continue;
    await prisma.userRole.upsert({
      where: { userId_roleId_tenantId: { userId, roleId, tenantId: TID } },
      update: {},
      create: { tenantId: TID, userId, roleId },
    });
  }
  console.log(`✅ Roles assigned`);

  // ═══════════════════════════════════════════════════════════
  // 3.  ORGANIZATIONS (Myanmar companies)
  // ═══════════════════════════════════════════════════════════
  const orgDefs = [
    {
      id: 'demo-org-001', legalName: 'Myanmar Jade & Gems Trading Co., Ltd.',
      tradeName: 'MJG Trading', uen: 'MM-DICA-2019-001234', countryCode: 'MM',
      businessType: 'GEMS_TRADING', industryCode: '4690', status: 'ACTIVE' as const,
      riskScore: 18, riskLevel: 'LOW' as const, exportLicenseNo: 'EL-2024-MM-0091',
      exportLicenseExpiry: daysFrom(180),
    },
    {
      id: 'demo-org-002', legalName: 'Golden Land Garments Manufacturing Ltd.',
      tradeName: 'Golden Land Garments', uen: 'MM-DICA-2017-005678', countryCode: 'MM',
      businessType: 'MANUFACTURING', industryCode: '1410', status: 'ACTIVE' as const,
      riskScore: 25, riskLevel: 'LOW' as const, exportLicenseNo: 'EL-2024-MM-0145',
      exportLicenseExpiry: daysFrom(365),
    },
    {
      id: 'demo-org-003', legalName: 'Ayeyarwady Rice Export & Trading Co., Ltd.',
      tradeName: 'Ayeyarwady Rice', uen: 'MM-DICA-2015-009012', countryCode: 'MM',
      businessType: 'AGRICULTURE_TRADE', industryCode: '4611', status: 'ACTIVE' as const,
      riskScore: 22, riskLevel: 'LOW' as const, exportLicenseNo: 'EL-2023-MM-0302',
      exportLicenseExpiry: daysFrom(90),
    },
    {
      id: 'demo-org-004', legalName: 'Mandalay Teak & Timber Products Co., Ltd.',
      tradeName: 'Mandalay Teak', uen: 'MM-DICA-2020-003456', countryCode: 'MM',
      businessType: 'TIMBER_EXPORT', industryCode: '1610', status: 'ACTIVE' as const,
      riskScore: 45, riskLevel: 'MEDIUM' as const,
    },
    {
      id: 'demo-org-005', legalName: 'Irrawaddy Seafood & Fisheries Export Ltd.',
      tradeName: 'Irrawaddy Seafood', uen: 'MM-DICA-2018-007890', countryCode: 'MM',
      businessType: 'SEAFOOD_EXPORT', industryCode: '0311', status: 'ACTIVE' as const,
      riskScore: 30, riskLevel: 'LOW' as const,
    },
    {
      id: 'demo-org-006', legalName: 'Yangon Electronics & Components Pte. Ltd.',
      tradeName: 'YEC Electronics', uen: 'MM-DICA-2022-011234', countryCode: 'MM',
      businessType: 'ELECTRONICS', industryCode: '2610', status: 'PENDING_KYC' as const,
      riskScore: 60, riskLevel: 'MEDIUM' as const,
    },
    {
      id: 'demo-org-007', legalName: 'Bagan Lacquerware Artisans Cooperative',
      tradeName: 'Bagan Lacquerware', uen: 'MM-DICA-2016-002345', countryCode: 'MM',
      businessType: 'HANDICRAFTS', industryCode: '3290', status: 'ACTIVE' as const,
      riskScore: 15, riskLevel: 'LOW' as const,
    },
    {
      id: 'demo-org-008', legalName: 'Shan State Agricultural Produce Export Co.',
      tradeName: 'Shan Agri', uen: 'MM-DICA-2021-008901', countryCode: 'MM',
      businessType: 'AGRICULTURE', industryCode: '4611', status: 'SUSPENDED' as const,
      riskScore: 72, riskLevel: 'HIGH' as const,
    },
  ];

  const orgs: Record<string, string> = {}; // id → prisma id
  for (const o of orgDefs) {
    const { id: fixedId, ...data } = o;
    const org = await prisma.organization.upsert({
      where: { id: fixedId },
      update: {},
      create: { id: fixedId, tenantId: TID, ...data, isBlacklisted: false },
    });
    orgs[fixedId] = org.id;

    // Address
    await prisma.orgAddress.upsert({
      where: { id: `${fixedId}-addr` },
      update: {},
      create: {
        id: `${fixedId}-addr`, orgId: org.id,
        type: 'REGISTERED',
        line1: ['No. 12, Bogyoke Aung San Road', 'No. 45, Merchant Street', 'No. 7, Strand Road',
          'No. 88, 84th Street', 'No. 23, Bayintnaung Road', 'No. 56, Pyay Road',
          'Bagan Archaeological Zone', 'Taunggyi Main Road'][orgDefs.indexOf(o)],
        city: ['Yangon','Yangon','Yangon','Mandalay','Yangon','Yangon','Nyaung-U','Taunggyi'][orgDefs.indexOf(o)],
        state: ['Yangon Region','Yangon Region','Yangon Region','Mandalay Region','Yangon Region','Yangon Region','Mandalay Region','Shan State'][orgDefs.indexOf(o)],
        postalCode: ['11181','11182','11183','05051','11011','11052','11031','06011'][orgDefs.indexOf(o)],
        countryCode: 'MM', isPrimary: true,
      },
    }).catch(() => {});

    // Contact Person
    await prisma.contactPerson.upsert({
      where: { id: `${fixedId}-contact` },
      update: {},
      create: {
        id: `${fixedId}-contact`, orgId: org.id,
        firstName: ['Kyaw','Su Su','Moe','Zaw','Thida','Lin','Soe','Nay'][orgDefs.indexOf(o)],
        lastName: ['Win','Nwe','Thu','Myint','Khin','Hlaing','Naing','Aung'][orgDefs.indexOf(o)],
        designation: 'Export Manager', email: `contact@${fixedId}.example.com`,
        phone: `+959${Math.floor(Math.random()*90000000+10000000)}`, isPrimary: true, isActive: true,
      },
    }).catch(() => {});

    // Signatory
    await prisma.authorizedSignatory.upsert({
      where: { id: `${fixedId}-sig` },
      update: {},
      create: {
        id: `${fixedId}-sig`, orgId: org.id,
        firstName: ['Thin','Aye','Min','Zin','Phyo','Wai','Nyein','Chan'][orgDefs.indexOf(o)],
        lastName: ['Zar','Myat','Htun','Ko','Lwin','Yan','Chan','Moe'][orgDefs.indexOf(o)],
        designation: 'Managing Director', email: `md@${fixedId}.example.com`,
        isActive: true, authorizedFrom: daysAgo(365),
      },
    }).catch(() => {});

    // KYC
    await prisma.kycRecord.upsert({
      where: { id: `${fixedId}-kyc` },
      update: {},
      create: {
        id: `${fixedId}-kyc`, orgId: org.id,
        status: o.status === 'PENDING_KYC' ? 'IN_REVIEW' : o.status === 'SUSPENDED' ? 'EXPIRED' : 'APPROVED',
        level: 1, reviewedBy: adminUser.id,
        reviewedAt: o.status === 'PENDING_KYC' ? null : daysAgo(30),
        notes: o.status === 'PENDING_KYC' ? 'Awaiting document verification' : 'All documents verified and approved.',
        nextReviewAt: o.status === 'ACTIVE' ? daysFrom(365) : null,
      },
    }).catch(() => {});

    // Org user membership
    await prisma.organizationUser.upsert({
      where: { userId_orgId: { userId: adminUser.id, orgId: org.id } },
      update: {},
      create: { userId: adminUser.id, orgId: org.id, orgRole: 'ORG_OWNER', isOwner: true },
    }).catch(() => {});
  }
  console.log(`✅ ${orgDefs.length} Organizations with addresses, contacts, KYC`);

  // ═══════════════════════════════════════════════════════════
  // 4.  MEMBERSHIPS
  // ═══════════════════════════════════════════════════════════
  const membershipDefs = [
    { id: 'demo-mem-001', orgId: 'demo-org-001', tierId: tierCorporate.id, no: 'MCC-2024-0001', status: 'ACTIVE' as const, start: daysAgo(180), end: daysFrom(185) },
    { id: 'demo-mem-002', orgId: 'demo-org-002', tierId: tierPremium.id,   no: 'MCC-2024-0002', status: 'ACTIVE' as const, start: daysAgo(90),  end: daysFrom(275) },
    { id: 'demo-mem-003', orgId: 'demo-org-003', tierId: tierPremium.id,   no: 'MCC-2024-0003', status: 'ACTIVE' as const, start: daysAgo(60),  end: daysFrom(305) },
    { id: 'demo-mem-004', orgId: 'demo-org-004', tierId: tierBasic.id,     no: 'MCC-2023-0104', status: 'ACTIVE' as const, start: daysAgo(240), end: daysFrom(125) },
    { id: 'demo-mem-005', orgId: 'demo-org-005', tierId: tierBasic.id,     no: 'MCC-2024-0005', status: 'ACTIVE' as const, start: daysAgo(45),  end: daysFrom(320) },
    { id: 'demo-mem-006', orgId: 'demo-org-006', tierId: tierAssociate.id, no: 'MCC-2024-0006', status: 'PENDING' as const, start: null, end: null },
    { id: 'demo-mem-007', orgId: 'demo-org-007', tierId: tierBasic.id,     no: 'MCC-2023-0087', status: 'EXPIRED' as const, start: daysAgo(400), end: daysAgo(35) },
    { id: 'demo-mem-008', orgId: 'demo-org-008', tierId: tierBasic.id,     no: 'MCC-2022-0045', status: 'SUSPENDED' as const, start: daysAgo(600), end: daysFrom(50) },
  ];

  const memberships: Record<string, string> = {};
  for (const m of membershipDefs) {
    const mem = await prisma.membership.upsert({
      where: { id: m.id },
      update: {},
      create: {
        id: m.id, tenantId: TID, orgId: m.orgId, tierId: m.tierId,
        memberNo: m.no, status: m.status,
        appliedAt: daysAgo(m.status === 'PENDING' ? 3 : 200),
        approvedAt: m.status !== 'PENDING' ? daysAgo(190) : null,
        approvedBy: m.status !== 'PENDING' ? adminUser.id : null,
        startDate: m.start, endDate: m.end,
        autoRenew: m.status === 'ACTIVE',
        renewalReminder: 30,
        suspendReason: m.status === 'SUSPENDED' ? 'Compliance audit pending' : null,
        suspendedAt: m.status === 'SUSPENDED' ? daysAgo(10) : null,
        remarks: m.status === 'PENDING' ? 'Awaiting admin review' : null,
      },
    });
    memberships[m.id] = mem.id;
  }
  console.log(`✅ ${membershipDefs.length} Memberships`);

  // Member Certificates
  for (const [mid, status] of [
    ['demo-mem-001','ACTIVE'],['demo-mem-002','ACTIVE'],['demo-mem-003','ACTIVE'],
    ['demo-mem-004','ACTIVE'],['demo-mem-005','ACTIVE'],['demo-mem-007','REVOKED'],
  ] as const) {
    await prisma.memberCertificate.upsert({
      where: { id: `${mid}-cert` },
      update: {},
      create: {
        id: `${mid}-cert`, membershipId: mid,
        certificateNo: `MC-2024-${mid.slice(-3)}`,
        issuedAt: daysAgo(150), validFrom: daysAgo(150),
        validTo: status === 'REVOKED' ? daysAgo(35) : daysFrom(215),
        qrCode: `https://verify.coo-system.com/mc/${mid.slice(-3)}`,
        isRevoked: status === 'REVOKED',
        revokedAt: status === 'REVOKED' ? daysAgo(35) : null,
        revokeReason: status === 'REVOKED' ? 'Membership expired' : null,
      },
    }).catch(() => {});
  }

  // Member Payments
  const paymentCases = [
    { mid: 'demo-mem-001', amount: 5000000, status: 'PAID' as const },
    { mid: 'demo-mem-002', amount: 1500000, status: 'PAID' as const },
    { mid: 'demo-mem-003', amount: 1500000, status: 'PAID' as const },
    { mid: 'demo-mem-004', amount: 500000, status: 'PAID' as const },
    { mid: 'demo-mem-005', amount: 500000, status: 'PAID' as const },
    { mid: 'demo-mem-006', amount: 150000, status: 'PENDING' as const },
  ];
  for (const p of paymentCases) {
    await prisma.memberPayment.upsert({
      where: { id: `pay-${p.mid}` },
      update: {},
      create: {
        id: `pay-${p.mid}`, membershipId: p.mid,
        invoiceNo: `INV-MEM-${p.mid.slice(-3)}`,
        amount: p.amount, currency: 'MMK', tax: 0,
        totalAmount: p.amount, purpose: 'NEW_MEMBERSHIP',
        status: p.status,
        paidAt: p.status === 'PAID' ? daysAgo(180) : null,
        notes: p.status === 'PAID' ? 'Payment received via bank transfer' : null,
      },
    }).catch(() => {});
  }
  console.log(`✅ Member certificates + payments`);

  // ═══════════════════════════════════════════════════════════
  // 5.  FORM TEMPLATES
  // ═══════════════════════════════════════════════════════════
  const templateSchema = {
    sections: [{
      id: 's1', title: 'Exporter Information', order: 1, fields: [
        { key: 'exporterName', type: 'TEXT', label: 'Exporter Name', required: true },
        { key: 'exporterAddress', type: 'TEXTAREA', label: 'Exporter Address', required: true },
        { key: 'exporterCountry', type: 'COUNTRY_SELECTOR', label: 'Country', required: true },
      ],
    }, {
      id: 's2', title: 'Consignee Information', order: 2, fields: [
        { key: 'consigneeName', type: 'TEXT', label: 'Consignee Name', required: true },
        { key: 'consigneeAddress', type: 'TEXTAREA', label: 'Consignee Address', required: true },
        { key: 'destinationCountry', type: 'COUNTRY_SELECTOR', label: 'Destination Country', required: true },
      ],
    }, {
      id: 's3', title: 'Goods Description', order: 3, fields: [
        { key: 'items', type: 'TABLE_GRID', label: 'Goods', required: true },
        { key: 'totalValue', type: 'CURRENCY', label: 'Total FOB Value', required: true },
        { key: 'currency', type: 'DROPDOWN', label: 'Currency', required: true },
      ],
    }],
    conditionalLogic: [], validationRules: [],
  };

  const templates: Record<string, string> = {};
  for (const [code, cooType, name] of [
    ['FORM_D_V1', 'FORM_D', 'ASEAN Form D (Preferential)'],
    ['FORM_E_V1', 'FORM_E', 'ASEAN-China Form E'],
    ['RCEP_V1', 'RCEP_COO', 'RCEP Certificate of Origin'],
    ['NON_PREF_V1', 'NON_PREFERENTIAL', 'Non-Preferential COO (General)'],
    ['CHAMBER_V1', 'CHAMBER_CERT', 'Chamber Certificate'],
  ] as const) {
    const t = await prisma.formTemplate.upsert({
      where: { tenantId_code_version: { tenantId: TID, code, version: 1 } },
      update: {},
      create: {
        tenantId: TID, code, cooType, name, version: 1,
        description: `Myanmar Chamber template for ${name}`,
        status: 'PUBLISHED', isDefault: true,
        schema: templateSchema, uiSchema: {}, validationRules: [],
        publishedAt: daysAgo(300), publishedBy: adminUser.id,
      },
    });
    templates[code] = t.id;
  }
  console.log(`✅ 5 Form Templates`);

  // ═══════════════════════════════════════════════════════════
  // 6.  COO APPLICATIONS
  // ═══════════════════════════════════════════════════════════
  const appDefs = [
    // ISSUED
    { id:'demo-app-001', orgId:'demo-org-001', memId:'demo-mem-001', tplId:templates['FORM_D_V1']!, cooType:'FORM_D' as const, appNo:'COO-MM-2024-001001', status:'ISSUED' as const, priority:'NORMAL' as const, dest:'CN', days: 45 },
    { id:'demo-app-002', orgId:'demo-org-002', memId:'demo-mem-002', tplId:templates['FORM_D_V1']!, cooType:'FORM_D' as const, appNo:'COO-MM-2024-001002', status:'ISSUED' as const, priority:'NORMAL' as const, dest:'TH', days: 38 },
    { id:'demo-app-003', orgId:'demo-org-003', memId:'demo-mem-003', tplId:templates['FORM_E_V1']!, cooType:'FORM_E' as const, appNo:'COO-MM-2024-001003', status:'ISSUED' as const, priority:'URGENT' as const, dest:'CN', days: 30 },
    { id:'demo-app-004', orgId:'demo-org-001', memId:'demo-mem-001', tplId:templates['RCEP_V1']!,   cooType:'RCEP_COO' as const, appNo:'COO-MM-2024-001004', status:'ISSUED' as const, priority:'EXPRESS' as const, dest:'JP', days: 22 },
    { id:'demo-app-005', orgId:'demo-org-004', memId:'demo-mem-004', tplId:templates['NON_PREF_V1']!,cooType:'NON_PREFERENTIAL' as const, appNo:'COO-MM-2024-001005', status:'ISSUED' as const, priority:'NORMAL' as const, dest:'SG', days: 18 },
    { id:'demo-app-006', orgId:'demo-org-005', memId:'demo-mem-005', tplId:templates['FORM_D_V1']!, cooType:'FORM_D' as const, appNo:'COO-MM-2024-001006', status:'ISSUED' as const, priority:'NORMAL' as const, dest:'MY', days: 15 },
    { id:'demo-app-007', orgId:'demo-org-007', memId:'demo-mem-007', tplId:templates['CHAMBER_V1']!,cooType:'CHAMBER_CERT' as const, appNo:'COO-MM-2023-000987', status:'ISSUED' as const, priority:'NORMAL' as const, dest:'US', days: 120 },
    { id:'demo-app-008', orgId:'demo-org-002', memId:'demo-mem-002', tplId:templates['RCEP_V1']!,   cooType:'RCEP_COO' as const, appNo:'COO-MM-2024-001008', status:'ISSUED' as const, priority:'NORMAL' as const, dest:'KR', days: 10 },
    // UNDER_REVIEW
    { id:'demo-app-009', orgId:'demo-org-001', memId:'demo-mem-001', tplId:templates['FORM_D_V1']!, cooType:'FORM_D' as const, appNo:'COO-MM-2024-001009', status:'UNDER_REVIEW' as const, priority:'URGENT' as const, dest:'CN', days: 3 },
    { id:'demo-app-010', orgId:'demo-org-003', memId:'demo-mem-003', tplId:templates['FORM_E_V1']!, cooType:'FORM_E' as const, appNo:'COO-MM-2024-001010', status:'UNDER_REVIEW' as const, priority:'NORMAL' as const, dest:'TH', days: 2 },
    { id:'demo-app-011', orgId:'demo-org-005', memId:'demo-mem-005', tplId:templates['NON_PREF_V1']!,cooType:'NON_PREFERENTIAL' as const, appNo:'COO-MM-2024-001011', status:'PENDING_DOCS' as const, priority:'NORMAL' as const, dest:'IN', days: 5 },
    // SUBMITTED
    { id:'demo-app-012', orgId:'demo-org-002', memId:'demo-mem-002', tplId:templates['FORM_D_V1']!, cooType:'FORM_D' as const, appNo:'COO-MM-2024-001012', status:'SUBMITTED' as const, priority:'NORMAL' as const, dest:'ID', days: 1 },
    { id:'demo-app-013', orgId:'demo-org-004', memId:'demo-mem-004', tplId:templates['CHAMBER_V1']!,cooType:'CHAMBER_CERT' as const, appNo:'COO-MM-2024-001013', status:'SUBMITTED' as const, priority:'EXPRESS' as const, dest:'AU', days: 1 },
    // REJECTED / REWORK
    { id:'demo-app-014', orgId:'demo-org-004', memId:'demo-mem-004', tplId:templates['FORM_D_V1']!, cooType:'FORM_D' as const, appNo:'COO-MM-2024-000890', status:'REJECTED' as const, priority:'NORMAL' as const, dest:'CN', days: 60 },
    { id:'demo-app-015', orgId:'demo-org-005', memId:'demo-mem-005', tplId:templates['RCEP_V1']!,   cooType:'RCEP_COO' as const, appNo:'COO-MM-2024-000891', status:'REWORK_REQUIRED' as const, priority:'NORMAL' as const, dest:'JP', days: 8 },
    // DRAFT
    { id:'demo-app-016', orgId:'demo-org-001', memId:'demo-mem-001', tplId:templates['FORM_E_V1']!, cooType:'FORM_E' as const, appNo:'COO-MM-2024-001016', status:'DRAFT' as const, priority:'NORMAL' as const, dest:'CN', days: 0 },
  ];

  const goodsList = [
    [{ hsCode:'7103.10', description:'Rough Jade Stones', qty:50, unit:'kg', unitPrice:850000, originCriteria:'WO' }],
    [{ hsCode:'6109.10', description:'Cotton T-Shirts', qty:5000, unit:'pcs', unitPrice:4500, originCriteria:'CTH' }],
    [{ hsCode:'1006.30', description:'Milled Rice (Long Grain)', qty:500, unit:'mt', unitPrice:620000, originCriteria:'WO' }],
    [{ hsCode:'1006.10', description:'Husked Brown Rice', qty:200, unit:'mt', unitPrice:540000, originCriteria:'WO' }],
    [{ hsCode:'4407.29', description:'Teak Sawn Timber', qty:30, unit:'m3', unitPrice:1200000, originCriteria:'WO' }],
    [{ hsCode:'0302.89', description:'Fresh Rohu Fish', qty:10, unit:'mt', unitPrice:380000, originCriteria:'WO' }],
    [{ hsCode:'4420.90', description:'Lacquerware Decorative Items', qty:200, unit:'pcs', unitPrice:85000, originCriteria:'CTH' }],
    [{ hsCode:'7103.91', description:'Semi-processed Sapphires', qty:20, unit:'kg', unitPrice:2500000, originCriteria:'WO' }],
    [{ hsCode:'7103.10', description:'Rough Ruby Stones', qty:15, unit:'kg', unitPrice:3200000, originCriteria:'WO' }],
    [{ hsCode:'6110.20', description:'Polyester Jackets', qty:2000, unit:'pcs', unitPrice:12000, originCriteria:'CTH' }],
  ];

  for (let i = 0; i < appDefs.length; i++) {
    const a = appDefs[i];
    const goods = goodsList[i % goodsList.length];
    const totalFob = goods.reduce((s, g) => s + g.qty * g.unitPrice, 0);

    await prisma.cooApplication.upsert({
      where: { id: a.id },
      update: {},
      create: {
        id: a.id, tenantId: TID, orgId: a.orgId, membershipId: a.memId,
        templateId: a.tplId, applicationNo: a.appNo, cooType: a.cooType,
        status: a.status, priority: a.priority,
        formData: {
          exporterName: orgDefs.find(o => o.id === a.orgId)?.legalName ?? '',
          exporterAddress: 'No. 12, Bogyoke Aung San Road, Yangon, Myanmar',
          exporterCountry: 'MM',
          consigneeName: { CN:'Guangdong Import Group Ltd.', TH:'Bangkok Trading Co.',
            JP:'Tokyo Commerce KK', SG:'Singapore Trade Pte Ltd', MY:'KL Imports Sdn Bhd',
            IN:'Mumbai Traders Pvt Ltd', ID:'Jakarta Import PT', AU:'Sydney Trade Pty Ltd',
            US:'New York Imports LLC', KR:'Seoul Trading Co.' }[a.dest] ?? 'Foreign Buyer',
          consigneeAddress: 'Foreign Buyer Address',
          destinationCountry: a.dest,
          items: goods,
          totalValue: totalFob,
          currency: 'MMK',
          meanOfTransport: ['SEA_FREIGHT','AIR_FREIGHT','ROAD_TRANSPORT'][i % 3],
          vesselFlightNo: `MV-YGN-${1000 + i}`,
          portOfLoading: 'Yangon Port',
          portOfDischarge: { CN:'Shanghai Port', TH:'Laem Chabang Port', JP:'Osaka Port',
            SG:'Singapore Port', MY:'Port Klang', IN:'Mumbai Port', ID:'Tanjung Priok Port',
            AU:'Melbourne Port', US:'Los Angeles Port', KR:'Busan Port' }[a.dest] ?? 'Foreign Port',
          declarationText: 'I hereby declare that the above details are true and correct.',
          declarationAccepted: true,
        },
        submittedAt: a.status !== 'DRAFT' ? daysAgo(a.days) : null,
        submittedBy: exporterUser.id,
        declarationAccepted: a.status !== 'DRAFT',
        ipAddress: '192.168.1.100',
      },
    }).catch(() => {});
  }
  console.log(`✅ ${appDefs.length} COO Applications`);

  // ═══════════════════════════════════════════════════════════
  // 7.  COO CERTIFICATES (for ISSUED apps)
  // ═══════════════════════════════════════════════════════════
  const issuedApps = appDefs.filter(a => a.status === 'ISSUED');
  // Need a certificate template first
  let certTemplate = await prisma.certificateTemplate.findFirst({ where: { tenantId: TID } });
  if (!certTemplate) {
    certTemplate = await prisma.certificateTemplate.create({
      data: {
        tenantId: TID, cooType: 'FORM_D', name: 'ASEAN Form D Certificate',
        version: 1, isDefault: true, status: 'PUBLISHED' as any,
        htmlTemplate: '<html><body>{{certificateNo}}</body></html>',
        cssStyles: 'body { font-family: Arial; }',
        pageConfig: { size: 'A4', orientation: 'portrait', margins: { top:20,bottom:20,left:20,right:20 } },
        qrConfig: { position: 'bottom-right', size: 80, dataFormat: 'url' },
        signatoryConfig: { position: 'bottom-left', showTitle: true },
      },
    });
  }

  for (const a of issuedApps) {
    const certId = `${a.id}-cert`;
    const certNo = `COO-CERT-MM-${a.appNo.slice(-6)}`;
    await prisma.cooCertificate.upsert({
      where: { id: certId },
      update: {},
      create: {
        id: certId, tenantId: TID, applicationId: a.id, templateId: certTemplate.id,
        certificateNo: certNo, serialNo: `SN-${a.id.slice(-6).toUpperCase()}`,
        status: a.id === 'demo-app-007' ? 'REVOKED' : 'ISSUED',
        issuedAt: daysAgo(a.days - 1), issuedBy: officerUser.id,
        validFrom: daysAgo(a.days - 1),
        validTo: daysFrom(365 - a.days),
        fileKey: `certs/${certId}.pdf`,
        qrCodeData: `https://verify.coo-system.com/cert/${certNo}`,
        qrCodeKey: `qr/${certId}.png`,
        isRevoked: a.id === 'demo-app-007',
        revokedAt: a.id === 'demo-app-007' ? daysAgo(5) : null,
        revokedBy: a.id === 'demo-app-007' ? adminUser.id : null,
        revokeReason: a.id === 'demo-app-007' ? 'Document fraud detected' : null,
        isLatest: true, language: 'en', printCount: Math.floor(Math.random() * 3),
        downloadCount: Math.floor(Math.random() * 5) + 1,
      },
    }).catch(() => {});
  }
  console.log(`✅ ${issuedApps.length} COO Certificates`);

  // ═══════════════════════════════════════════════════════════
  // 8.  INVOICES + PAYMENTS
  // ═══════════════════════════════════════════════════════════
  const invoiceDefs = [
    { id:'inv-001', orgId:'demo-org-001', refId:'demo-mem-001', refType:'MEMBERSHIP', type:'MEMBERSHIP' as const, subtotal:5000000, tax:0, total:5000000, status:'PAID' as const, daysAgo_: 182 },
    { id:'inv-002', orgId:'demo-org-002', refId:'demo-mem-002', refType:'MEMBERSHIP', type:'MEMBERSHIP' as const, subtotal:1500000, tax:0, total:1500000, status:'PAID' as const, daysAgo_: 92 },
    { id:'inv-003', orgId:'demo-org-003', refId:'demo-mem-003', refType:'MEMBERSHIP', type:'MEMBERSHIP' as const, subtotal:1500000, tax:0, total:1500000, status:'PAID' as const, daysAgo_: 62 },
    { id:'inv-004', orgId:'demo-org-004', refId:'demo-mem-004', refType:'MEMBERSHIP', type:'MEMBERSHIP' as const, subtotal:500000, tax:0, total:500000, status:'PAID' as const, daysAgo_: 242 },
    { id:'inv-005', orgId:'demo-org-005', refId:'demo-mem-005', refType:'MEMBERSHIP', type:'MEMBERSHIP' as const, subtotal:500000, tax:0, total:500000, status:'PAID' as const, daysAgo_: 47 },
    { id:'inv-006', orgId:'demo-org-006', refId:'demo-mem-006', refType:'MEMBERSHIP', type:'MEMBERSHIP' as const, subtotal:150000, tax:0, total:150000, status:'PENDING' as const, daysAgo_: 3 },
    // COO application fees
    { id:'inv-007', orgId:'demo-org-001', refId:'demo-app-001', refType:'APPLICATION', type:'COO_APPLICATION' as const, subtotal:50000, tax:4500, total:54500, status:'PAID' as const, daysAgo_: 44 },
    { id:'inv-008', orgId:'demo-org-002', refId:'demo-app-002', refType:'APPLICATION', type:'COO_APPLICATION' as const, subtotal:50000, tax:4500, total:54500, status:'PAID' as const, daysAgo_: 37 },
    { id:'inv-009', orgId:'demo-org-003', refId:'demo-app-003', refType:'APPLICATION', type:'COO_APPLICATION' as const, subtotal:75000, tax:6750, total:81750, status:'PAID' as const, daysAgo_: 29 },
    { id:'inv-010', orgId:'demo-org-001', refId:'demo-app-004', refType:'APPLICATION', type:'COO_APPLICATION' as const, subtotal:100000, tax:9000, total:109000, status:'PAID' as const, daysAgo_: 21 },
    { id:'inv-011', orgId:'demo-org-004', refId:'demo-app-005', refType:'APPLICATION', type:'COO_APPLICATION' as const, subtotal:50000, tax:4500, total:54500, status:'PAID' as const, daysAgo_: 17 },
    { id:'inv-012', orgId:'demo-org-005', refId:'demo-app-006', refType:'APPLICATION', type:'COO_APPLICATION' as const, subtotal:50000, tax:4500, total:54500, status:'PAID' as const, daysAgo_: 14 },
    { id:'inv-013', orgId:'demo-org-001', refId:'demo-app-009', refType:'APPLICATION', type:'COO_APPLICATION' as const, subtotal:75000, tax:6750, total:81750, status:'PENDING' as const, daysAgo_: 3 },
    { id:'inv-014', orgId:'demo-org-003', refId:'demo-app-010', refType:'APPLICATION', type:'COO_APPLICATION' as const, subtotal:50000, tax:4500, total:54500, status:'PENDING' as const, daysAgo_: 2 },
    { id:'inv-015', orgId:'demo-org-004', refId:'demo-app-007', refType:'APPLICATION', type:'COO_APPLICATION' as const, subtotal:50000, tax:4500, total:54500, status:'OVERDUE' as const, daysAgo_: 125 },
  ];

  for (const inv of invoiceDefs) {
    const dueD = inv.status === 'PAID' ? daysAgo(inv.daysAgo_ - 30) : daysFrom(14);
    await prisma.invoice.upsert({
      where: { id: inv.id },
      update: {},
      create: {
        id: inv.id, tenantId: TID, orgId: inv.orgId,
        invoiceNo: `INV-MM-2024-${inv.id.slice(-3).toUpperCase()}`,
        type: inv.type, referenceId: inv.refId, referenceType: inv.refType,
        lineItems: [{ description: inv.type === 'MEMBERSHIP' ? 'Annual Membership Fee' : 'COO Application Fee', qty: 1, unitPrice: inv.subtotal, amount: inv.subtotal }],
        subtotal: inv.subtotal, taxAmount: inv.tax, discountAmount: 0,
        totalAmount: inv.total, currency: 'MMK',
        status: inv.status, dueDate: dueD,
        paidAt: inv.status === 'PAID' ? daysAgo(inv.daysAgo_) : null,
        notes: inv.status === 'OVERDUE' ? 'Payment overdue — follow up required' : null,
      },
    }).catch(() => {});
  }
  console.log(`✅ ${invoiceDefs.length} Invoices`);

  // Payments for paid invoices
  const paidInvoices = invoiceDefs.filter(i => i.status === 'PAID');
  for (const inv of paidInvoices) {
    await prisma.payment.upsert({
      where: { id: `pmt-${inv.id}` },
      update: {},
      create: {
        id: `pmt-${inv.id}`, tenantId: TID, orgId: inv.orgId, invoiceId: inv.id,
        paymentNo: `PMT-MM-2024-${inv.id.slice(-3).toUpperCase()}`,
        amount: inv.total, currency: 'MMK',
        method: 'BANK_TRANSFER', gateway: 'GIRO',
        gatewayTxnId: `TXN-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        status: 'SUCCESS' as any, paidAt: daysAgo(inv.daysAgo_),
        receiptNo: `RCP-MM-2024-${inv.id.slice(-3).toUpperCase()}`,
      },
    }).catch(() => {});
  }
  console.log(`✅ Payments created`);

  // Fee Schedules
  const feeSchedules = [
    { code:'FEE-COO-BASIC',    name:'COO Fee (Basic)',   cooType:'FORM_D' as const,     tierLevel:1, baseAmount:50000 },
    { code:'FEE-COO-PREMIUM',  name:'COO Fee (Premium)', cooType:'FORM_D' as const,     tierLevel:2, baseAmount:35000 },
    { code:'FEE-COO-URGENT',   name:'Urgent Processing', cooType:null,                   tierLevel:null, baseAmount:25000 },
    { code:'FEE-COO-RCEP',     name:'RCEP COO Fee',     cooType:'RCEP_COO' as const,   tierLevel:null, baseAmount:75000 },
    { code:'FEE-COO-EXPRESS',  name:'Express COO Fee',  cooType:null,                   tierLevel:null, baseAmount:100000 },
    { code:'FEE-MEM-BASIC',    name:'Basic Membership', cooType:null,                   tierLevel:1, baseAmount:500000 },
    { code:'FEE-MEM-PREMIUM',  name:'Premium Membership',cooType:null,                  tierLevel:2, baseAmount:1500000 },
    { code:'FEE-MEM-CORP',     name:'Corporate Membership',cooType:null,                tierLevel:3, baseAmount:5000000 },
  ];
  for (const f of feeSchedules) {
    await prisma.feeSchedule.upsert({
      where: { tenantId_code: { tenantId: TID, code: f.code } },
      update: {},
      create: {
        tenantId: TID, ...f, currency: 'MMK', taxRate: 0.0,
        isActive: true, effectiveFrom: daysAgo(365),
      },
    }).catch(() => {});
  }
  console.log(`✅ Fee schedules`);

  // ═══════════════════════════════════════════════════════════
  // 9.  FRAUD ALERTS
  // ═══════════════════════════════════════════════════════════
  const fraudAlerts = [
    { id:'fraud-001', certNo:'COO-CERT-MM-000987', type:'DUPLICATE_SUBMISSION' as const, severity:'HIGH' as const, desc:'Certificate presented at Thai customs with altered HS codes', status:'OPEN' as const },
    { id:'fraud-002', certNo:'COO-CERT-MM-001001', type:'SUSPICIOUS_ACTIVITY' as const, severity:'MEDIUM' as const, desc:'Unusual volume spike — 3 applications in 1 hour for same goods lot', status:'INVESTIGATING' as const },
    { id:'fraud-003', certNo:null, type:'DOCUMENT_TAMPERING' as const, severity:'CRITICAL' as const, desc:'Forged DICA business registration submitted by demo-org-008', status:'RESOLVED' as const },
    { id:'fraud-004', certNo:'COO-CERT-MM-001003', type:'SUSPICIOUS_ACTIVITY' as const, severity:'LOW' as const, desc:'Certificate accessed from unusual IP geolocation (Russia)', status:'OPEN' as const },
    { id:'fraud-005', certNo:null, type:'BLACKLIST_MATCH' as const, severity:'HIGH' as const, desc:'Consignee "Golden Dragon Imports" matches UN sanctions list', status:'INVESTIGATING' as const },
  ];
  for (const f of fraudAlerts) {
    await prisma.fraudAlert.upsert({
      where: { id: f.id },
      update: {},
      create: {
        id: f.id, tenantId: TID, certificateNo: f.certNo,
        alertType: f.type, severity: f.severity, description: f.desc,
        evidenceData: { source: 'SYSTEM_DETECTION', detectedAt: new Date().toISOString() },
        status: f.status,
        investigatedBy: f.status !== 'OPEN' ? officerUser.id : null,
        resolution: f.status === 'RESOLVED' ? 'Certificate revoked. Case referred to authorities.' : null,
        resolvedAt: f.status === 'RESOLVED' ? daysAgo(10) : null,
      },
    }).catch(() => {});
  }
  console.log(`✅ ${fraudAlerts.length} Fraud Alerts`);

  // ═══════════════════════════════════════════════════════════
  // 10. NOTIFICATIONS
  // ═══════════════════════════════════════════════════════════
  const notifDefs = [
    { userId: exporterUser.id, event:'COO_ISSUED' as const,     subject:'Your COO has been issued', body:'Your Certificate of Origin COO-CERT-MM-001001 has been issued successfully.', status:'READ' as const },
    { userId: exporterUser.id, event:'MEMBERSHIP_APPROVED' as const, subject:'Membership Approved', body:'Your Corporate Membership (MCC-2024-0001) has been approved.', status:'READ' as const },
    { userId: exporterUser.id, event:'COO_SUBMITTED' as const,  subject:'Application Received', body:'COO application COO-MM-2024-001009 has been received and is under review.', status:'SENT' as const },
    { userId: exporterUser.id, event:'PAYMENT_RECEIVED' as const, subject:'Payment Confirmed', body:'Payment of MMK 54,500 for invoice INV-MM-2024-007 has been received.', status:'READ' as const },
    { userId: officerUser.id,  event:'TASK_ASSIGNED' as const,  subject:'New Application Assigned', body:'Application COO-MM-2024-001009 has been assigned to you for review.', status:'SENT' as const },
    { userId: officerUser.id,  event:'SLA_BREACHED' as const,   subject:'SLA Breach Alert', body:'Application COO-MM-2024-001011 has breached the 48-hour SLA for document review.', status:'SENT' as const },
    { userId: adminUser.id,    event:'CERTIFICATE_REVOKED' as const, subject:'Certificate Revoked', body:'Certificate COO-CERT-MM-000987 has been revoked. Fraud alert filed.', status:'READ' as const },
    { userId: exporterUser.id, event:'MEMBERSHIP_EXPIRY_REMINDER' as const, subject:'Membership Expiring Soon', body:'Your Corporate Membership expires in 185 days. Renew now to continue services.', status:'PENDING' as const },
    { userId: exporterUser.id, event:'COO_REWORK_REQUIRED' as const, subject:'Rework Required', body:'Application COO-MM-2024-000891 requires rework. Please check the review comments.', status:'SENT' as const },
    { userId: adminUser.id,    event:'KYC_APPROVED' as const,  subject:'KYC Approved', body:'KYC verification for Myanmar Jade & Gems Trading has been approved.', status:'READ' as const },
  ];
  for (let i = 0; i < notifDefs.length; i++) {
    const n = notifDefs[i];
    await prisma.notification.upsert({
      where: { id: `notif-${String(i+1).padStart(3,'0')}` },
      update: {},
      create: {
        id: `notif-${String(i+1).padStart(3,'0')}`,
        tenantId: TID, userId: n.userId,
        channel: 'IN_APP', event: n.event,
        recipient: n.userId, subject: n.subject, body: n.body,
        status: n.status,
        sentAt: n.status !== 'PENDING' ? daysAgo(Math.floor(Math.random() * 20)) : null,
        readAt: n.status === 'READ' ? daysAgo(Math.floor(Math.random() * 10)) : null,
        metadata: { priority: 'normal' },
      },
    }).catch(() => {});
  }
  console.log(`✅ ${notifDefs.length} Notifications`);

  // ═══════════════════════════════════════════════════════════
  // 11. WORKFLOW — Definition + Instances + Tasks
  // ═══════════════════════════════════════════════════════════
  let wfDef = await prisma.workflowDefinition.findFirst({ where: { tenantId: TID, isDefault: true } });
  if (!wfDef) {
    wfDef = await prisma.workflowDefinition.create({
      data: {
        tenantId: TID, name: 'Standard COO Approval Workflow',
        code: 'STD-COO-APPROVAL', description: 'Default 3-step COO approval process',
        version: 1, status: 'PUBLISHED' as any, isDefault: true,
        slaConfig: { docReview: 24, ccbApproval: 48, issuance: 4 },
      },
    });
  }

  // Create workflow steps
  await Promise.all([
    prisma.workflowStep.upsert({
      where: { id: 'wfs-001' },
      update: {},
      create: { id:'wfs-001', definitionId:wfDef.id, stepKey:'DOC_REVIEW', stepType:'REVIEW' as any, name:'Document Review', slaHours:24, roleIds:['DOCUMENT_OFFICER'], isParallel:false, isOptional:false, allowDelegation:true, sortOrder:1 },
    }).catch(() => {}),
    prisma.workflowStep.upsert({
      where: { id: 'wfs-002' },
      update: {},
      create: { id:'wfs-002', definitionId:wfDef.id, stepKey:'CCB_APPROVAL', stepType:'APPROVAL' as any, name:'CCB Officer Approval', slaHours:48, roleIds:['CCB_OFFICER'], isParallel:false, isOptional:false, allowDelegation:true, sortOrder:2 },
    }).catch(() => {}),
    prisma.workflowStep.upsert({
      where: { id: 'wfs-003' },
      update: {},
      create: { id:'wfs-003', definitionId:wfDef.id, stepKey:'ISSUANCE', stepType:'ISSUANCE' as any, name:'Certificate Issuance', slaHours:4, roleIds:['CCB_OFFICER'], isParallel:false, isOptional:false, allowDelegation:false, sortOrder:3 },
    }).catch(() => {}),
  ]);

  // App workflow steps for applications
  const appWorkflowData = [
    { appId:'demo-app-001', steps:[
      { code:'DOC_REVIEW', name:'Document Review', status:'APPROVED', officer:officerUser.id, start:daysAgo(45), end:daysAgo(44), notes:'All documents verified' },
      { code:'CCB_APPROVAL', name:'CCB Officer Approval', status:'APPROVED', officer:officerUser.id, start:daysAgo(44), end:daysAgo(44), notes:'Approved for issuance' },
      { code:'ISSUANCE', name:'Certificate Issuance', status:'COMPLETED', officer:officerUser.id, start:daysAgo(44), end:daysAgo(44), notes:'Certificate issued' },
    ]},
    { appId:'demo-app-009', steps:[
      { code:'DOC_REVIEW', name:'Document Review', status:'APPROVED', officer:officerUser.id, start:daysAgo(3), end:daysAgo(2), notes:'Documents verified' },
      { code:'CCB_APPROVAL', name:'CCB Officer Approval', status:'IN_PROGRESS', officer:officerUser.id, start:daysAgo(2), end:null, notes:null },
    ]},
    { appId:'demo-app-011', steps:[
      { code:'DOC_REVIEW', name:'Document Review', status:'IN_PROGRESS', officer:officerUser.id, start:daysAgo(5), end:null, notes:'Awaiting packing list' },
    ]},
    { appId:'demo-app-012', steps:[
      { code:'DOC_REVIEW', name:'Document Review', status:'PENDING', officer:null, start:null, end:null, notes:null },
    ]},
  ];

  for (const aw of appWorkflowData) {
    for (let si = 0; si < aw.steps.length; si++) {
      const s = aw.steps[si];
      const stepId = `${aw.appId}-step-${si+1}`;
      await prisma.appWorkflowStep.upsert({
        where: { id: stepId },
        update: {},
        create: {
          id: stepId, applicationId: aw.appId, stepCode: s.code, stepName: s.name,
          status: s.status, assignedTo: s.officer ?? undefined,
          startedAt: s.start ?? undefined, completedAt: s.end ?? undefined,
          notes: s.notes ?? undefined,
        },
      }).catch(() => {});
    }
  }
  console.log(`✅ Workflow definitions + application steps`);


  // ═══════════════════════════════════════════════════════════
  // 12. AUDIT LOGS
  // ═══════════════════════════════════════════════════════════
  const auditEntries = [
    { userId:adminUser.id,   action:'AUTH_LOGIN',              entityType:null, entityId:null,        days:0 },
    { userId:exporterUser.id,action:'COO_SUBMITTED',           entityType:'CooApplication', entityId:'demo-app-012', days:1 },
    { userId:officerUser.id, action:'COO_REVIEW_STARTED',      entityType:'CooApplication', entityId:'demo-app-009', days:2 },
    { userId:officerUser.id, action:'COO_APPROVED',            entityType:'CooApplication', entityId:'demo-app-008', days:3 },
    { userId:officerUser.id, action:'COO_ISSUED',              entityType:'CooCertificate', entityId:'demo-app-008-cert', days:3 },
    { userId:adminUser.id,   action:'CERT_REVOKED',            entityType:'CooCertificate', entityId:'demo-app-007-cert', days:5 },
    { userId:adminUser.id,   action:'MEMBERSHIP_APPROVED',     entityType:'Membership', entityId:'demo-mem-002', days:90 },
    { userId:adminUser.id,   action:'KYC_APPROVED',            entityType:'Organization', entityId:'demo-org-001', days:30 },
    { userId:exporterUser.id,action:'COO_SUBMITTED',           entityType:'CooApplication', entityId:'demo-app-013', days:1 },
    { userId:adminUser.id,   action:'FRAUD_ALERT_CREATED',     entityType:'FraudAlert', entityId:'fraud-001', days:5 },
    { userId:officerUser.id, action:'PAYMENT_CONFIRMED',       entityType:'Invoice', entityId:'inv-007', days:44 },
    { userId:adminUser.id,   action:'ROLE_ASSIGNED',           entityType:'User', entityId:officerUser.id, days:200 },
    { userId:exporterUser.id,action:'COO_DRAFT_SAVED',         entityType:'CooApplication', entityId:'demo-app-016', days:0 },
    { userId:officerUser.id, action:'SLA_BREACH_FLAGGED',      entityType:'CooApplication', entityId:'demo-app-011', days:3 },
    { userId:adminUser.id,   action:'FEE_SCHEDULE_UPDATED',    entityType:'FeeSchedule', entityId:null, days:10 },
    { userId:adminUser.id,   action:'MEMBERSHIP_TIER_CREATED', entityType:'MembershipTier', entityId:tierCorporate.id, days:365 },
    { userId:exporterUser.id,action:'AUTH_LOGIN',              entityType:null, entityId:null, days:2 },
    { userId:officerUser.id, action:'AUTH_LOGIN',              entityType:null, entityId:null, days:1 },
    { userId:adminUser.id,   action:'WATCHLIST_SCREENED',      entityType:'Organization', entityId:'demo-org-008', days:7 },
    { userId:adminUser.id,   action:'ORG_SUSPENDED',           entityType:'Organization', entityId:'demo-org-008', days:10 },
  ];

  for (let i = 0; i < auditEntries.length; i++) {
    const e = auditEntries[i];
    await prisma.auditLog.upsert({
      where: { id: `audit-${String(i+1).padStart(3,'0')}` },
      update: {},
      create: {
        id: `audit-${String(i+1).padStart(3,'0')}`,
        tenantId: TID, userId: e.userId, action: e.action,
        entityType: e.entityType, entityId: e.entityId,
        ipAddress: ['192.168.1.100','192.168.1.101','192.168.1.102'][i % 3],
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X) Chrome/120.0',
        createdAt: daysAgo(e.days),
      },
    }).catch(() => {});
  }
  console.log(`✅ ${auditEntries.length} Audit Logs`);

  // ═══════════════════════════════════════════════════════════
  // 13. RISK SCORE HISTORY
  // ═══════════════════════════════════════════════════════════
  const riskHistoryData = [
    { orgId:'demo-org-001', scores:[{s:45,l:'MEDIUM',d:180},{s:32,l:'LOW',d:90},{s:18,l:'LOW',d:30}] },
    { orgId:'demo-org-008', scores:[{s:40,l:'MEDIUM',d:200},{s:58,l:'MEDIUM',d:60},{s:72,l:'HIGH',d:10}] },
  ];
  for (const rh of riskHistoryData) {
    for (const s of rh.scores) {
      await prisma.riskScoreHistory.create({
        data: {
          orgId: rh.orgId, riskScore: s.s, riskLevel: s.l as any,
          factors: { kyc: s.s*0.3, volume: s.s*0.2, document: s.s*0.2, history: s.s*0.15, watchlist: 0, country: s.s*0.15 },
          triggeredBy: 'SCHEDULED', actorId: adminUser.id,
          createdAt: daysAgo(s.d),
        },
      }).catch(() => {});
    }
  }
  console.log(`✅ Risk score history`);

  // ═══════════════════════════════════════════════════════════
  // SUMMARY
  // ═══════════════════════════════════════════════════════════
  console.log('\n══════════════════════════════════════════════════════');
  console.log('  🎉  Myanmar Demo Data — COMPLETE');
  console.log('══════════════════════════════════════════════════════');
  console.log('  Login URL  : http://localhost:5177');
  console.log('  Admin      : admin@coo-system.com / Admin@12345!');
  console.log('  Officer    : officer@coo-system.com / Officer@123!');
  console.log('  Exporter   : exporter@coo-system.com / Exporter@123!');
  console.log('──────────────────────────────────────────────────────');
  console.log('  Orgs       : 8 Myanmar companies');
  console.log('  Memberships: 8 (Active/Pending/Expired/Suspended)');
  console.log('  COO Apps   : 16 (Issued/Review/Submitted/Rejected)');
  console.log('  Certs      : 8 (Active + 1 Revoked)');
  console.log('  Invoices   : 15 (Paid/Pending/Overdue)');
  console.log('  Fraud Alerts: 5');
  console.log('  Notifications: 10');
  console.log('  Audit Logs : 20');
  console.log('══════════════════════════════════════════════════════\n');
}

main()
  .catch(e => { console.error('❌ Demo seed failed:', e); process.exit(1); })
  .finally(() => prisma.$disconnect());
