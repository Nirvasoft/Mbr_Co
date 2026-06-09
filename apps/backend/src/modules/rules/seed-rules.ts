/**
 * Seed script — Module 5 sample HS Code Rules & Country Rules
 * Run: npx ts-node --project tsconfig.json src/modules/rules/seed-rules.ts
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Find first tenant
  const tenant = await prisma.tenant.findFirst({ select: { id: true, code: true } });
  if (!tenant) { console.log('No tenant found — create a tenant first'); return; }
  console.log(`Seeding rules for tenant: ${tenant.code} (${tenant.id})`);

  const TENANT_ID    = tenant.id;
  const NOW          = new Date('2024-01-01');
  const FAR_FUTURE   = new Date('2099-12-31');

  // ── 1. HS Code Rules — Chapter 61 (Knitted Apparel) ──────────
  const hsRules = [
    {
      tradeAgreement: 'ASEAN_ATIGA',
      hsChapter: '61', hsCode: '6110.20',
      description: 'Jerseys, pullovers of cotton',
      originCriteria: ['CTC', 'RVC'], rvcThreshold: 40, ctcLevel: 'CS' as const,
      psrRule: 'CC or RVC 40%',
      effectiveFrom: NOW, effectiveTo: FAR_FUTURE, sourceDocument: 'ATIGA Annex 3',
    },
    {
      tradeAgreement: 'ASEAN_ATIGA',
      hsChapter: '61', hsCode: '6109.10',
      description: 'T-shirts of cotton',
      originCriteria: ['CTC', 'RVC'], rvcThreshold: 40, ctcLevel: 'CC' as const,
      psrRule: 'CC or RVC 40%',
      effectiveFrom: NOW, effectiveTo: FAR_FUTURE, sourceDocument: 'ATIGA Annex 3',
    },
    {
      tradeAgreement: 'RCEP',
      hsChapter: '61', hsCode: '6110.20',
      description: 'Jerseys, pullovers of cotton',
      originCriteria: ['CTC', 'RVC'], rvcThreshold: 40, ctcLevel: 'CH' as const,
      psrRule: 'CTH or RVC 40%',
      effectiveFrom: NOW, effectiveTo: FAR_FUTURE, sourceDocument: 'RCEP Annex 2B',
    },
    // Chapter 84 — Machinery
    {
      tradeAgreement: 'ASEAN_ATIGA',
      hsChapter: '84', hsCode: '8471.30',
      description: 'Portable computers (≤10kg)',
      originCriteria: ['RVC', 'CTC'], rvcThreshold: 40, ctcLevel: 'CH' as const,
      psrRule: 'CTH or RVC 40%',
      effectiveFrom: NOW, effectiveTo: FAR_FUTURE, sourceDocument: 'ATIGA Annex 3',
    },
    {
      tradeAgreement: 'RCEP',
      hsChapter: '84', hsCode: '8471.30',
      description: 'Portable computers (≤10kg)',
      originCriteria: ['RVC'], rvcThreshold: 40, ctcLevel: null,
      psrRule: 'RVC 40%',
      effectiveFrom: NOW, effectiveTo: FAR_FUTURE, sourceDocument: 'RCEP Annex 2B',
    },
    // Chapter 85 — Electronics
    {
      tradeAgreement: 'ASEAN_ATIGA',
      hsChapter: '85', hsCode: '8542.31',
      description: 'Processors and controllers (ICs)',
      originCriteria: ['WO', 'RVC'], rvcThreshold: 35, ctcLevel: null,
      psrRule: 'WO or RVC 35%',
      effectiveFrom: NOW, effectiveTo: FAR_FUTURE, sourceDocument: 'ATIGA Annex 3',
    },
    // Chapter 87 — Vehicles
    {
      tradeAgreement: 'ASEAN_ATIGA',
      hsChapter: '87', hsCode: '8703.22',
      description: 'Motor cars, cylinder capacity > 1000cc ≤ 1500cc',
      originCriteria: ['RVC'], rvcThreshold: 40, ctcLevel: null,
      psrRule: 'RVC 40%',
      effectiveFrom: NOW, effectiveTo: FAR_FUTURE, sourceDocument: 'ATIGA Annex 3',
    },
    {
      tradeAgreement: 'RCEP',
      hsChapter: '87', hsCode: '8703.22',
      description: 'Motor cars, cylinder capacity > 1000cc ≤ 1500cc',
      originCriteria: ['RVC'], rvcThreshold: 35, ctcLevel: null,
      psrRule: 'RVC 35%',
      effectiveFrom: NOW, effectiveTo: FAR_FUTURE, sourceDocument: 'RCEP Annex 2B',
    },
  ];

  for (const rule of hsRules) {
    await prisma.hsCodeRule.upsert({
      where: { tenantId_tradeAgreement_hsCode: { tenantId: TENANT_ID, tradeAgreement: rule.tradeAgreement, hsCode: rule.hsCode! } },
      create: { tenantId: TENANT_ID, ...rule, ctcLevel: rule.ctcLevel as any },
      update: { originCriteria: rule.originCriteria, rvcThreshold: rule.rvcThreshold, psrRule: rule.psrRule },
    });
    console.log(`  ✓ HS ${rule.hsCode} / ${rule.tradeAgreement}`);
  }

  // ── 2. Country Rules (ASEAN trade routes) ────────────────────
  const countryPairs = [
    { from: 'SG', to: 'MY', agreement: 'ASEAN_ATIGA', status: 'OPEN',       preferentialRate: 0.0 },
    { from: 'SG', to: 'TH', agreement: 'ASEAN_ATIGA', status: 'OPEN',       preferentialRate: 0.0 },
    { from: 'SG', to: 'ID', agreement: 'ASEAN_ATIGA', status: 'OPEN',       preferentialRate: 0.0 },
    { from: 'SG', to: 'VN', agreement: 'ASEAN_ATIGA', status: 'OPEN',       preferentialRate: 0.0 },
    { from: 'SG', to: 'PH', agreement: 'ASEAN_ATIGA', status: 'OPEN',       preferentialRate: 0.0 },
    { from: 'SG', to: 'CN', agreement: 'RCEP',         status: 'OPEN',       preferentialRate: 0.05 },
    { from: 'SG', to: 'JP', agreement: 'RCEP',         status: 'OPEN',       preferentialRate: 0.0 },
    { from: 'SG', to: 'KR', agreement: 'RCEP',         status: 'OPEN',       preferentialRate: 0.0 },
    { from: 'SG', to: 'AU', agreement: 'RCEP',         status: 'OPEN',       preferentialRate: 0.0 },
  ];

  for (const cr of countryPairs) {
    await prisma.countryRule.upsert({
      where: { tenantId_fromCountry_toCountry_tradeAgreement: {
        tenantId: TENANT_ID, fromCountry: cr.from, toCountry: cr.to, tradeAgreement: cr.agreement,
      }},
      create: {
        tenantId: TENANT_ID,
        fromCountry: cr.from, toCountry: cr.to, tradeAgreement: cr.agreement,
        status: cr.status as any,
        preferentialRate: cr.preferentialRate.toString() as any,
        effectiveFrom: NOW, effectiveTo: FAR_FUTURE,
        notes: `Standard ${cr.agreement} preferential route`,
      },
      update: { status: cr.status as any },
    });
    console.log(`  ✓ Route ${cr.from}→${cr.to} / ${cr.agreement}`);
  }

  // ── 3. Sample RuleSet — AUTO_APPROVAL ────────────────────────
  const existing = await prisma.ruleSet.findFirst({ where: { tenantId: TENANT_ID, code: 'AUTO_APPROVE_BASIC' } });
  if (!existing) {
    const rs = await prisma.ruleSet.create({
      data: {
        tenantId: TENANT_ID,
        code: 'AUTO_APPROVE_BASIC',
        name: 'Auto-Approval — Basic Goods',
        description: 'Auto-approve applications for single item, low value, non-sensitive goods',
        type: 'AUTO_APPROVAL',
        status: 'ACTIVE',
        publishedAt: NOW,
        rules: [],
        ruleEntries: {
          create: [
            {
              priority: 1,
              name: 'Low value single item',
              description: 'Auto-approve if FOB ≤ 5,000 USD and single item',
              conditions: [
                { field: 'totalFobValue', operator: '<=', value: 5000 },
                { field: 'goodsCount',    operator: '==', value: 1    },
              ],
              actions: [{ type: 'AUTO_APPROVE', remarks: 'Auto-approved: low value single item' }],
              isActive: true,
            },
            {
              priority: 2,
              name: 'Wholly obtained goods',
              description: 'Auto-approve if all goods are wholly obtained',
              conditions: [
                { field: 'allWhollyObtained', operator: '==', value: true },
              ],
              actions: [{ type: 'AUTO_APPROVE', remarks: 'Auto-approved: wholly obtained goods' }],
              isActive: true,
            },
          ],
        },
      },
    });
    console.log(`  ✓ RuleSet: ${rs.code}`);
  }

  console.log('\n✅ Module 5 seed complete');
}

main()
  .catch(err => { console.error(err); process.exit(1); })
  .finally(() => prisma.$disconnect());
