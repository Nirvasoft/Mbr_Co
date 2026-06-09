import { prisma } from '../../common/prisma/prisma.service';
import { CooType, FederationRole, FederationType } from '@prisma/client';
import { auditLog } from '../../common/audit/audit.logger'; // §17.1 G6

// ── DTOs ──────────────────────────────────────────────────────────────────

export interface UpdateTenantConfigDto {
  branding?: {
    logo?: string;
    primaryColor?: string;
    appName?: string;
    domain?: string;
  };
  features?: Record<string, boolean>;
  cooTypes?: CooType[];
  defaultLanguage?: string;
  supportedLang?: string[];
  timeZone?: string;
  currency?: string;
  country?: string;
  subscriptionPlan?: string;
  subscriptionExpiry?: string; // ISO date string
  customDomain?: string;
  ssoConfig?: Record<string, unknown> | null;
  emailConfig?: Record<string, unknown> | null;
  paymentConfig?: Record<string, unknown> | null;
  apiRateLimit?: number;
  storageQuotaGb?: number;
}

export interface CreateFederationDto {
  name: string;
  code: string;
  type: FederationType;
  config?: Record<string, unknown>;
}

export interface AddFederationMemberDto {
  tenantId: string;
  role?: FederationRole;
}

// ── TenantConfig service ──────────────────────────────────────────────────

export class TenantService {
  /**
   * Get TenantConfig for the given tenantId.
   * Auto-creates a default config if one doesn't exist yet.
   */
  async getTenantConfig(tenantId: string) {
    // Use upsert so the first call is always safe
    const config = await (prisma as any).tenantConfig.upsert({
      where:  { tenantId },
      create: {
        tenantId,
        branding:         {},
        features:         {},
        cooTypes:         [],
        defaultLanguage:  'en',
        supportedLang:    ['en'],
        timeZone:         'Asia/Singapore',
        currency:         'SGD',
        country:          'SG',
        subscriptionPlan: 'BASIC',
        apiRateLimit:     1000,
        storageQuotaGb:   50,
      },
      update: {}, // no-op update — just returns existing
    });

    // Also pull tenant name/code for context
    const tenant = await (prisma as any).tenant.findUnique({
      where:  { id: tenantId },
      select: { id: true, code: true, name: true, domain: true },
    });

    return { ...config, tenant };
  }

  /**
   * Update TenantConfig fields (partial update — only provided fields are changed).
   */
  async updateTenantConfig(tenantId: string, dto: UpdateTenantConfigDto) {
    // Ensure config exists first
    await this.getTenantConfig(tenantId);

    const updateData: Record<string, unknown> = {};

    if (dto.branding          !== undefined) updateData['branding']          = dto.branding;
    if (dto.features          !== undefined) updateData['features']          = dto.features;
    if (dto.cooTypes          !== undefined) updateData['cooTypes']          = dto.cooTypes;
    if (dto.defaultLanguage   !== undefined) updateData['defaultLanguage']   = dto.defaultLanguage;
    if (dto.supportedLang     !== undefined) updateData['supportedLang']     = dto.supportedLang;
    if (dto.timeZone          !== undefined) updateData['timeZone']          = dto.timeZone;
    if (dto.currency          !== undefined) updateData['currency']          = dto.currency;
    if (dto.country           !== undefined) updateData['country']           = dto.country;
    if (dto.subscriptionPlan  !== undefined) updateData['subscriptionPlan']  = dto.subscriptionPlan;
    if (dto.subscriptionExpiry !== undefined)
      updateData['subscriptionExpiry'] = dto.subscriptionExpiry ? new Date(dto.subscriptionExpiry) : null;
    if (dto.customDomain      !== undefined) updateData['customDomain']      = dto.customDomain;
    if (dto.ssoConfig         !== undefined) updateData['ssoConfig']         = dto.ssoConfig;
    if (dto.emailConfig       !== undefined) updateData['emailConfig']       = dto.emailConfig;
    if (dto.paymentConfig     !== undefined) updateData['paymentConfig']     = dto.paymentConfig;
    if (dto.apiRateLimit      !== undefined) updateData['apiRateLimit']      = dto.apiRateLimit;
    if (dto.storageQuotaGb    !== undefined) updateData['storageQuotaGb']    = dto.storageQuotaGb;

    const result = await (prisma as any).tenantConfig.update({
      where: { tenantId },
      data:  updateData,
    });

    // §17.1 G6 — CONFIG_CHANGED audit (changedKeys captured for forensic detail)
    auditLog({ tenantId, action: 'CONFIG_CHANGED', entityType: 'TenantConfig',
      metadata: { changedKeys: Object.keys(updateData) } });

    return result;
  }

  // ── Federation ──────────────────────────────────────────────────────────

  async listFederations(tenantId: string) {
    const memberships = await (prisma as any).federationTenant.findMany({
      where:   { tenantId },
      include: {
        federation: {
          include: {
            tenants: {
              select: { tenantId: true, role: true, joinedAt: true },
            },
          },
        },
      },
    });
    return memberships.map((m: any) => ({
      ...m.federation,
      myRole:    m.role,
      myJoinedAt: m.joinedAt,
      memberCount: m.federation.tenants.length,
    }));
  }

  async getFederation(id: string) {
    const fed = await (prisma as any).federation.findUnique({
      where:   { id },
      include: {
        tenants: {
          include: {
            // Can't join Tenant model directly in FederationTenant without explicit relation
            // so we pull tenantId and resolve separately
          },
        },
      },
    });
    if (!fed) return null;

    // Enrich members with tenant details
    const tenantIds = fed.tenants.map((t: any) => t.tenantId);
    const tenants   = await (prisma as any).tenant.findMany({
      where:  { id: { in: tenantIds } },
      select: { id: true, code: true, name: true, domain: true },
    });
    const tenantMap = Object.fromEntries(tenants.map((t: any) => [t.id, t]));

    return {
      ...fed,
      tenants: fed.tenants.map((m: any) => ({
        ...m,
        tenant: tenantMap[m.tenantId] ?? null,
      })),
    };
  }

  async createFederation(dto: CreateFederationDto) {
    return (prisma as any).federation.create({
      data: {
        name:     dto.name,
        code:     dto.code.toUpperCase(),
        type:     dto.type,
        config:   dto.config ?? {},
        isActive: true,
      },
    });
  }

  async addFederationMember(federationId: string, dto: AddFederationMemberDto) {
    // Verify federation exists
    const fed = await (prisma as any).federation.findUnique({ where: { id: federationId } });
    if (!fed) throw new Error('Federation not found');

    // Verify target tenant exists
    const tenant = await (prisma as any).tenant.findUnique({ where: { id: dto.tenantId } });
    if (!tenant) throw new Error('Tenant not found');

    return (prisma as any).federationTenant.upsert({
      where: {
        federationId_tenantId: {
          federationId,
          tenantId: dto.tenantId,
        },
      },
      create: {
        federationId,
        tenantId: dto.tenantId,
        role:     dto.role ?? FederationRole.MEMBER,
      },
      update: {
        role: dto.role ?? FederationRole.MEMBER,
      },
    });
  }

  async removeFederationMember(federationId: string, tenantId: string) {
    return (prisma as any).federationTenant.delete({
      where: {
        federationId_tenantId: { federationId, tenantId },
      },
    });
  }

  async listFederationMembers(federationId: string) {
    const fed = await this.getFederation(federationId);
    if (!fed) throw new Error('Federation not found');
    return fed.tenants;
  }

  async updateFederationStatus(id: string, isActive: boolean) {
    return (prisma as any).federation.update({
      where: { id },
      data:  { isActive },
    });
  }
}

export const tenantService = new TenantService();
