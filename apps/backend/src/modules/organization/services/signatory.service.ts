import { prisma } from '../../../common/prisma/prisma.service';
import { logger } from '../../../common/utils/logger';
import { AddSignatoryDto, UpdateSignatoryDto } from '../dto/organization.dto';

export class SignatoryService {

  async list(orgId: string) {
    return prisma.authorizedSignatory.findMany({
      where: { orgId, isActive: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async add(orgId: string, dto: AddSignatoryDto) {
    // Validate authority window if provided
    if (dto.authorizedFrom && dto.authorizedTo) {
      if (dto.authorizedFrom >= dto.authorizedTo) {
        throw new Error('authorizedFrom must be before authorizedTo');
      }
    }

    const signatory = await prisma.authorizedSignatory.create({
      data: {
        orgId,
        firstName:      dto.firstName,
        lastName:       dto.lastName,
        designation:    dto.designation,
        email:          dto.email,
        nric:           dto.nric,
        passportNo:     dto.passportNo,
        authorizedFrom: dto.authorizedFrom,
        authorizedTo:   dto.authorizedTo,
        certificateDn:  dto.certificateDn,
        userId:         dto.userId,
        isActive:       true,
      },
    });
    logger.info('Signatory added', { orgId, signatoryId: signatory.id });
    return signatory;
  }

  async update(orgId: string, signatoryId: string, dto: UpdateSignatoryDto) {
    const existing = await prisma.authorizedSignatory.findFirst({
      where: { id: signatoryId, orgId, isActive: true },
    });
    if (!existing) throw new Error('Signatory not found');

    if (dto.authorizedFrom && dto.authorizedTo && dto.authorizedFrom >= dto.authorizedTo) {
      throw new Error('authorizedFrom must be before authorizedTo');
    }

    return prisma.authorizedSignatory.update({
      where: { id: signatoryId },
      data: { ...dto, updatedAt: new Date() },
    });
  }

  async deactivate(orgId: string, signatoryId: string, actorId: string) {
    const existing = await prisma.authorizedSignatory.findFirst({
      where: { id: signatoryId, orgId, isActive: true },
    });
    if (!existing) throw new Error('Signatory not found');

    await prisma.authorizedSignatory.update({
      where: { id: signatoryId },
      data: { isActive: false, updatedAt: new Date() },
    });
    logger.info('Signatory deactivated', { orgId, signatoryId, actorId });
  }

  /** Store a signature file reference (key from S3/MinIO or mock) */
  async uploadSignature(orgId: string, signatoryId: string, fileKey: string) {
    const existing = await prisma.authorizedSignatory.findFirst({
      where: { id: signatoryId, orgId, isActive: true },
    });
    if (!existing) throw new Error('Signatory not found');

    return prisma.authorizedSignatory.update({
      where: { id: signatoryId },
      data: { signatureUrl: fileKey, updatedAt: new Date() },
    });
  }

  /** Check if a signatory is currently authorized (within validity window) */
  isCurrentlyAuthorized(signatory: { authorizedFrom: Date | null; authorizedTo: Date | null; isActive: boolean }): boolean {
    if (!signatory.isActive) return false;
    const now = new Date();
    if (signatory.authorizedFrom && now < signatory.authorizedFrom) return false;
    if (signatory.authorizedTo   && now > signatory.authorizedTo)   return false;
    return true;
  }
}

export const signatoryService = new SignatoryService();
