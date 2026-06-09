import { prisma } from '../../../common/prisma/prisma.service';
import { logger } from '../../../common/utils/logger';
import { riskScoringService } from './risk-scoring.service';
import { orgEventBus } from '../../../common/events/org-event.bus';
import { auditLog } from '../../../common/audit/audit.logger';
import {
  CreateOrganizationDto, UpdateOrganizationDto, OrgFilterDto,
  AddContactDto, UpdateContactDto, AddOrgMemberDto, StatusChangeDto,
} from '../dto/organization.dto';
import { OrgRole, Prisma } from '@prisma/client';

export class OrganizationError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode = 400,
  ) {
    super(message);
    this.name = 'OrganizationError';
  }
}

export class OrganizationService {

  // ============================================================
  // CREATE
  // ============================================================
  async create(dto: CreateOrganizationDto, tenantId: string, creatorUserId: string) {
    // Uniqueness check: UEN within tenant
    if (dto.uen) {
      const existing = await prisma.organization.findFirst({
        where: { tenantId, uen: dto.uen, deletedAt: null },
      });
      if (existing) {
        throw new OrganizationError('UEN_DUPLICATE', `An organization with UEN ${dto.uen} already exists.`, 409);
      }
    }

    const org = await prisma.$transaction(async (tx) => {
      // 1. Create org
      const newOrg = await tx.organization.create({
        data: {
          tenantId,
          parentId:           dto.parentId,
          type:               dto.type || 'COMPANY',
          legalName:          dto.legalName,
          tradeName:          dto.tradeName,
          uen:                dto.uen,
          taxId:              dto.taxId,
          registrationNumber: dto.registrationNumber,
          countryCode:        dto.countryCode,
          incorporationDate:  dto.incorporationDate,
          businessType:       dto.businessType,
          industryCode:       dto.industryCode,
          exportLicenseNo:    dto.exportLicenseNo,
          exportLicenseExpiry: dto.exportLicenseExpiry,
        },
      });

      // 2. Add primary address if provided
      if (dto.address) {
        await tx.orgAddress.create({
          data: {
            orgId:       newOrg.id,
            type:        dto.address.type || 'REGISTERED',
            line1:       dto.address.line1,
            line2:       dto.address.line2,
            city:        dto.address.city,
            state:       dto.address.state,
            postalCode:  dto.address.postalCode,
            countryCode: dto.address.countryCode,
            isPrimary:   true,
          },
        });
      }

      // 3. Add primary contact if provided
      if (dto.contactPerson) {
        await tx.contactPerson.create({
          data: {
            orgId:       newOrg.id,
            ...dto.contactPerson,
            isPrimary:   true,
          },
        });
      }

      // 4. Create initial KYC record
      await tx.kycRecord.create({
        data: { orgId: newOrg.id, status: 'PENDING', level: 1 },
      });

      // 5. Assign creator as ORG_OWNER
      await tx.organizationUser.create({
        data: {
          userId:  creatorUserId,
          orgId:   newOrg.id,
          orgRole: 'ORG_OWNER',
          isOwner: true,
        },
      });

      return newOrg;
    });

    // Async: initial risk score (don't block the response)
    riskScoringService.calculateAndPersist(org.id).catch((e) =>
      logger.error('Initial risk score failed', { orgId: org.id, error: e }),
    );

    // Emit event
    orgEventBus.publish({
      type: 'organization.created',
      payload: { orgId: org.id, tenantId, legalName: org.legalName, countryCode: org.countryCode },
    });

    // Audit log
    auditLog({ tenantId, userId: creatorUserId, action: 'ORG_CREATE', resource: 'Organization', resourceId: org.id,
      metadata: { legalName: org.legalName, countryCode: org.countryCode, uen: org.uen } });

    logger.info('Organization created', { orgId: org.id, legalName: org.legalName, tenantId });
    return this.findById(org.id, tenantId);
  }

  // ============================================================
  // FIND ALL (paginated + filtered)
  // ============================================================
  async findAll(filters: OrgFilterDto, tenantId: string) {
    const { search, status, riskLevel, countryCode, page, limit, sortBy, order } = filters;
    const skip = (page - 1) * limit;

    const where: Prisma.OrganizationWhereInput = {
      tenantId,
      deletedAt: null,
      ...(status     && { status }),
      ...(riskLevel  && { riskLevel }),
      ...(countryCode && { countryCode }),
      ...(search && {
        OR: [
          { legalName:          { contains: search, mode: 'insensitive' } },
          { tradeName:          { contains: search, mode: 'insensitive' } },
          { uen:                { contains: search, mode: 'insensitive' } },
          { registrationNumber: { contains: search, mode: 'insensitive' } },
        ],
      }),
    };

    const [data, total] = await Promise.all([
      prisma.organization.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: order },
        include: {
          addresses:     { where: { isPrimary: true } },
          contactPersons:{ where: { isPrimary: true, isActive: true } },
          kycRecords:    { orderBy: { createdAt: 'desc' }, take: 1 },
          _count:        { select: { branches: true, users: true } },
        },
      }),
      prisma.organization.count({ where }),
    ]);

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  // ============================================================
  // FIND BY ID
  // ============================================================
  async findById(id: string, tenantId: string) {
    const org = await prisma.organization.findFirst({
      where: { id, tenantId, deletedAt: null },
      include: {
        addresses:     true,
        contactPersons:{ where: { isActive: true } },
        signatories:   { where: { isActive: true } },
        documents:     { orderBy: { createdAt: 'desc' } },
        kycRecords:    { orderBy: { createdAt: 'desc' } },
        watchlistEntries: { where: { isActive: true } },
        users:         { include: { user: { select: { id: true, email: true, firstName: true, lastName: true, avatarUrl: true } } } },
        branches:      { where: { deletedAt: null }, select: { id: true, legalName: true, type: true, status: true } },
        parent:        { select: { id: true, legalName: true } },
      },
    });

    if (!org) throw new OrganizationError('NOT_FOUND', 'Organization not found.', 404);
    return org;
  }

  // ============================================================
  // UPDATE
  // ============================================================
  async update(id: string, dto: UpdateOrganizationDto, tenantId: string, actorId: string) {
    await this.ensureExists(id, tenantId);
    const org = await prisma.organization.update({
      where: { id },
      data: { ...dto },
    });
    orgEventBus.publish({ type: 'organization.updated', payload: { orgId: id, tenantId, changes: dto } });
    auditLog({ tenantId, userId: actorId, action: 'ORG_UPDATE', resource: 'Organization', resourceId: id, metadata: dto });
    logger.info('Organization updated', { orgId: id, actorId });
    return org;
  }

  // ============================================================
  // SOFT DELETE
  // ============================================================
  async softDelete(id: string, tenantId: string, actorId: string) {
    await this.ensureExists(id, tenantId);
    await prisma.organization.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    orgEventBus.publish({ type: 'organization.deleted', payload: { orgId: id, tenantId } });
    auditLog({ tenantId, userId: actorId, action: 'ORG_DELETE', resource: 'Organization', resourceId: id });
    logger.info('Organization soft deleted', { orgId: id, actorId });
  }

  // ============================================================
  // STATUS CHANGES
  // ============================================================
  async suspend(id: string, reason: string, tenantId: string, actorId: string) {
    await this.ensureExists(id, tenantId);
    const org = await prisma.organization.update({
      where: { id },
      data: { status: 'SUSPENDED' },
    });
    orgEventBus.publish({ type: 'organization.suspended', payload: { orgId: id, tenantId, reason, actorId } });
    auditLog({ tenantId, userId: actorId, action: 'ORG_SUSPEND', resource: 'Organization', resourceId: id, metadata: { reason } });
    logger.info('Organization suspended', { orgId: id, actorId, reason });
    return org;
  }

  async activate(id: string, tenantId: string, actorId: string) {
    await this.ensureExists(id, tenantId);
    const org = await prisma.organization.update({
      where: { id },
      data: { status: 'ACTIVE' },
    });
    orgEventBus.publish({ type: 'organization.activated', payload: { orgId: id, tenantId, actorId } });
    auditLog({ tenantId, userId: actorId, action: 'ORG_ACTIVATE', resource: 'Organization', resourceId: id });
    logger.info('Organization activated', { orgId: id, actorId });
    return org;
  }

  async blacklist(id: string, reason: string, tenantId: string, actorId: string) {
    await this.ensureExists(id, tenantId);
    const org = await prisma.organization.update({
      where: { id },
      data: {
        status:          'BLACKLISTED',
        isBlacklisted:   true,
        blacklistReason: reason,
        blacklistedAt:   new Date(),
      },
    });
    orgEventBus.publish({ type: 'organization.blacklisted', payload: { orgId: id, tenantId, reason, actorId } });
    auditLog({ tenantId, userId: actorId, action: 'ORG_BLACKLIST', resource: 'Organization', resourceId: id, metadata: { reason } });
    logger.info('Organization blacklisted', { orgId: id, actorId, reason });
    return org;
  }

  // ============================================================
  // BRANCH MANAGEMENT
  // ============================================================
  async getBranchTree(id: string, tenantId: string): Promise<any> {
    const org = await prisma.organization.findFirst({
      where: { id, tenantId, deletedAt: null },
      include: {
        branches: {
          where: { deletedAt: null },
          include: {
            branches: { where: { deletedAt: null } }, // 2 levels deep
          },
        },
      },
    });
    if (!org) throw new OrganizationError('NOT_FOUND', 'Organization not found.', 404);
    return org;
  }

  // ============================================================
  // ADDRESS MANAGEMENT  (Gap 2 fix)
  // ============================================================
  async listAddresses(orgId: string, tenantId: string) {
    await this.ensureExists(orgId, tenantId);
    return prisma.orgAddress.findMany({ where: { orgId }, orderBy: { isPrimary: 'desc' } });
  }

  async addAddress(orgId: string, dto: {
    type: string; line1: string; line2?: string; city: string;
    state?: string; postalCode: string; countryCode: string; isPrimary?: boolean;
  }, tenantId: string) {
    await this.ensureExists(orgId, tenantId);
    if (dto.isPrimary) {
      await prisma.orgAddress.updateMany({ where: { orgId }, data: { isPrimary: false } });
    }
    return prisma.orgAddress.create({ data: { orgId, ...(dto as any) } });
  }

  async updateAddress(orgId: string, addressId: string, dto: {
    type?: string; line1?: string; line2?: string; city?: string;
    state?: string; postalCode?: string; countryCode?: string; isPrimary?: boolean;
  }, tenantId: string) {
    await this.ensureExists(orgId, tenantId);
    if (dto.isPrimary) {
      await prisma.orgAddress.updateMany({ where: { orgId }, data: { isPrimary: false } });
    }
    return prisma.orgAddress.update({ where: { id: addressId }, data: dto as any });
  }

  async deleteAddress(orgId: string, addressId: string, tenantId: string) {
    await this.ensureExists(orgId, tenantId);
    // Don't delete primary address if it's the only one
    const address = await prisma.orgAddress.findUnique({ where: { id: addressId } });
    if (!address) throw new OrganizationError('NOT_FOUND', 'Address not found.', 404);
    if (address.isPrimary) {
      const count = await prisma.orgAddress.count({ where: { orgId } });
      if (count <= 1) throw new OrganizationError('LAST_ADDRESS', 'Cannot delete the only primary address.', 400);
    }
    await prisma.orgAddress.delete({ where: { id: addressId } });
  }

  // ============================================================
  // CONTACT PERSONS
  // ============================================================
  async addContact(orgId: string, dto: AddContactDto, tenantId: string) {
    await this.ensureExists(orgId, tenantId);
    if (dto.isPrimary) {
      // Gap P2 #12: enforce isPrimary uniqueness at application level
      const existingPrimary = await prisma.contactPerson.findFirst({ where: { orgId, isPrimary: true, isActive: true } });
      if (existingPrimary) {
        await prisma.contactPerson.updateMany({ where: { orgId }, data: { isPrimary: false } });
      }
    }
    return prisma.contactPerson.create({ data: { orgId, ...dto } });
  }

  async updateContact(orgId: string, contactId: string, dto: UpdateContactDto, tenantId: string) {
    await this.ensureExists(orgId, tenantId);
    if (dto.isPrimary) {
      await prisma.contactPerson.updateMany({ where: { orgId }, data: { isPrimary: false } });
    }
    return prisma.contactPerson.update({ where: { id: contactId }, data: dto });
  }

  async deleteContact(orgId: string, contactId: string, tenantId: string) {
    await this.ensureExists(orgId, tenantId);
    await prisma.contactPerson.update({ where: { id: contactId }, data: { isActive: false } });
  }

  async listContacts(orgId: string, tenantId: string) {
    await this.ensureExists(orgId, tenantId);
    return prisma.contactPerson.findMany({ where: { orgId, isActive: true } });
  }

  // ============================================================
  // ORG MEMBERS (Users linked to Org)
  // ============================================================
  async addMember(orgId: string, dto: AddOrgMemberDto, tenantId: string, actorId: string) {
    await this.ensureExists(orgId, tenantId);
    const existing = await prisma.organizationUser.findUnique({ where: { userId_orgId: { userId: dto.userId, orgId } } });
    if (existing) throw new OrganizationError('MEMBER_EXISTS', 'User is already a member of this organization.', 409);

    return prisma.organizationUser.create({
      data: {
        userId:  dto.userId,
        orgId,
        orgRole: dto.orgRole || 'ORG_MEMBER',
        isOwner: dto.orgRole === 'ORG_OWNER',
      },
      include: { user: { select: { id: true, email: true, firstName: true, lastName: true } } },
    });
  }

  async removeMember(orgId: string, userId: string, tenantId: string, actorId: string) {
    await this.ensureExists(orgId, tenantId);
    await prisma.organizationUser.delete({ where: { userId_orgId: { userId, orgId } } });
  }

  async listMembers(orgId: string, tenantId: string) {
    await this.ensureExists(orgId, tenantId);
    return prisma.organizationUser.findMany({
      where: { orgId },
      include: { user: { select: { id: true, email: true, firstName: true, lastName: true, avatarUrl: true } } },
    });
  }

  // ============================================================
  // PRIVATE HELPERS
  // ============================================================
  private async ensureExists(id: string, tenantId: string) {
    const org = await prisma.organization.findFirst({ where: { id, tenantId, deletedAt: null } });
    if (!org) throw new OrganizationError('NOT_FOUND', 'Organization not found.', 404);
    return org;
  }
}

export const organizationService = new OrganizationService();
