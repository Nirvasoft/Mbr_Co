import { prisma } from '../../../common/prisma/prisma.service';
import { logger } from '../../../common/utils/logger';
import { CreateTierDto, UpdateTierDto } from '../dto/membership.dto';

// ============================================================
// Tier Service — manage membership tier configuration
// ============================================================

class TierService {
  async list(tenantId: string) {
    return prisma.membershipTier.findMany({
      where: { tenantId },
      orderBy: [{ sortOrder: 'asc' }, { level: 'asc' }],
    });
  }

  async getById(id: string, tenantId: string) {
    const tier = await prisma.membershipTier.findFirst({ where: { id, tenantId } });
    if (!tier) throw Object.assign(new Error('Tier not found'), { statusCode: 404, code: 'TIER_NOT_FOUND' });
    return tier;
  }

  async create(dto: CreateTierDto, tenantId: string) {
    const existing = await prisma.membershipTier.findFirst({ where: { tenantId, code: dto.code } });
    if (existing) throw Object.assign(new Error(`Tier code '${dto.code}' already exists`), { statusCode: 409, code: 'TIER_CODE_EXISTS' });

    const tier = await prisma.membershipTier.create({
      data: { tenantId, ...dto, features: dto.features as any },
    });
    logger.info('Membership tier created', { tierId: tier.id, code: tier.code, tenantId });
    return tier;
  }

  async update(id: string, dto: UpdateTierDto, tenantId: string) {
    await this.getById(id, tenantId);
    const tier = await prisma.membershipTier.update({
      where: { id },
      data: { ...dto, features: dto.features ? (dto.features as any) : undefined },
    });
    logger.info('Membership tier updated', { tierId: id, tenantId });
    return tier;
  }

  async deactivate(id: string, tenantId: string) {
    await this.getById(id, tenantId);
    return prisma.membershipTier.update({ where: { id }, data: { isActive: false } });
  }

  async getActiveTiers(tenantId: string) {
    return prisma.membershipTier.findMany({
      where: { tenantId, isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { level: 'asc' }],
    });
  }
}

export const tierService = new TierService();
