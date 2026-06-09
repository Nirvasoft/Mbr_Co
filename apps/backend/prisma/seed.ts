import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { seedSystemRoles } from '../src/modules/admin/admin.service';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // ─── Default Tenant ────────────────────────────────────────
  const tenant = await prisma.tenant.upsert({
    where: { code: 'DEFAULT' },
    update: {},
    create: {
      code:     'DEFAULT',
      name:     'COO System (Default)',
      domain:   'localhost',
      isActive: true,
    },
  });
  console.log(`✅ Tenant: ${tenant.name} (${tenant.id})`);

  // ─── Seed System Roles + Permissions (RolePermission table) ──
  // This populates Permission rows and RolePermission join rows so
  // requirePermission() guards work correctly.
  await seedSystemRoles(tenant.id);
  console.log('✅ System roles + permissions seeded (RolePermission table populated)');

  // ─── Build roleMap from DB (seeded roles) ──────────────────
  const roleMap: Record<string, string> = {};
  const seededRoles = await prisma.role.findMany({ where: { tenantId: tenant.id } });
  for (const r of seededRoles) {
    roleMap[r.code] = r.id;
    console.log(`✅ Role ready: ${r.name} (${r.code})`);
  }

  // ─── Super Admin User ──────────────────────────────────────
  const adminEmail    = process.env.SEED_ADMIN_EMAIL    || 'admin@coo-system.com';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@12345!';
  const passwordHash  = await bcrypt.hash(adminPassword, 12);

  const admin = await prisma.user.upsert({
    where:  { tenantId_email: { tenantId: tenant.id, email: adminEmail } },
    update: {},
    create: {
      tenantId:          tenant.id,
      email:             adminEmail,
      firstName:         'System',
      lastName:          'Admin',
      displayName:       'System Admin',
      passwordHash,
      isActive:          true,
      isEmailVerified:   true,
      passwordChangedAt: new Date(),
    },
  });
  console.log(`✅ Admin user: ${adminEmail}`);
  console.log(`   Password:   ${adminPassword}`);

  // Assign SUPER_ADMIN role (using role ID from seeded roles)
  const superAdminRoleId = roleMap['SUPER_ADMIN'];
  if (superAdminRoleId) {
    await prisma.userRole.upsert({
      where:  { userId_roleId_tenantId: { userId: admin.id, roleId: superAdminRoleId, tenantId: tenant.id } },
      update: {},
      create: { tenantId: tenant.id, userId: admin.id, roleId: superAdminRoleId },
    });
    console.log('✅ SUPER_ADMIN role assigned to admin user');
  } else {
    console.warn('⚠️  SUPER_ADMIN role not found in roleMap — check seedSystemRoles output');
  }

  // ─── Sample Organizations ──────────────────────────────────
  const org1 = await prisma.organization.upsert({
    where:  { id: 'seed-org-001-myanmar-star-trading' },
    update: {},
    create: {
      id:           'seed-org-001-myanmar-star-trading',
      tenantId:     tenant.id,
      legalName:    'Myanmar Star Trading Co., Ltd.',
      tradeName:    'MyStar Trading',
      uen:          'MM-DICA-999001',
      countryCode:  'MM',
      businessType: 'TRADING',
      industryCode: '4690',
      status:       'ACTIVE',
      riskScore:    28,
      riskLevel:    'LOW',
    },
  });

  await prisma.orgAddress.upsert({
    where:  { id: 'seed-addr-001' },
    update: {},
    create: {
      id:          'seed-addr-001',
      orgId:       org1.id,
      type:        'REGISTERED',
      line1:       'No. 56, Merchant Street',
      city:        'Yangon',
      postalCode:  '11181',
      countryCode: 'MM',
      isPrimary:   true,
    },
  });

  await prisma.kycRecord.upsert({
    where:  { id: 'seed-kyc-001' },
    update: {},
    create: {
      id:           'seed-kyc-001',
      orgId:        org1.id,
      status:       'APPROVED',
      level:        1,
      reviewedBy:   admin.id,
      reviewedAt:   new Date('2026-01-15'),
      notes:        'All documents verified',
      nextReviewAt: new Date('2027-01-15'),
    },
  });

  await prisma.organizationUser.upsert({
    where:  { userId_orgId: { userId: admin.id, orgId: org1.id } },
    update: {},
    create: { userId: admin.id, orgId: org1.id, orgRole: 'ORG_OWNER', isOwner: true },
  });

  // Pending KYC org
  const org2 = await prisma.organization.upsert({
    where:  { id: 'seed-org-002-sg-exports' },
    update: {},
    create: {
      id:           'seed-org-002-sg-exports',
      tenantId:     tenant.id,
      legalName:    'SG Premium Exports Pte. Ltd.',
      uen:          '202400001A',
      countryCode:  'SG',
      businessType: 'EXPORT_TRADING',
      industryCode: '4690',
      status:       'PENDING_KYC',
      riskScore:    55,
      riskLevel:    'MEDIUM',
    },
  });

  await prisma.kycRecord.upsert({
    where:  { id: 'seed-kyc-002' },
    update: {},
    create: { id: 'seed-kyc-002', orgId: org2.id, status: 'IN_REVIEW', level: 1 },
  });

  await prisma.organizationUser.upsert({
    where:  { userId_orgId: { userId: admin.id, orgId: org2.id } },
    update: {},
    create: { userId: admin.id, orgId: org2.id, orgRole: 'ORG_OWNER', isOwner: true },
  });

  console.log(`✅ Sample org (ACTIVE):      ${org1.legalName}`);
  console.log(`✅ Sample org (PENDING_KYC): ${org2.legalName}`);
  console.log('\n🎉 Seeding complete!');
  console.log('\n──────────────────────────────────────────');
  console.log(`   Login URL : http://localhost:5177`);
  console.log(`   Email     : ${adminEmail}`);
  console.log(`   Password  : ${adminPassword}`);
  console.log('──────────────────────────────────────────\n');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
