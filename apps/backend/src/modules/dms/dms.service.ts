import crypto from 'crypto';
import { prisma } from '../../common/prisma/prisma.service';
import { logger } from '../../common/utils/logger';
import { auditLog } from '../../common/audit/audit.logger';
import { storageService } from './services/storage.service';
import { virusScanService } from './services/virus-scan.service';
import { ocrService } from './services/ocr.service';

// ============================================================
// DMS Service — Document Management core
// ============================================================

export interface UploadDto {
  type:          string;
  subType?:      string;
  name?:         string;
  description?:  string;
  applicationId?:string;
  orgId?:        string;
  tags?:         string[];
  userAgent?:    string;   // G4: capture browser/client agent
}

export interface ListFilters {
  applicationId?: string;
  orgId?:         string;
  type?:          string;
  status?:        string;
  page?:          number;
  limit?:         number;
}

function sha256(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

// Resolve tenant code from tenantId for storage key namespacing
async function getTenantCode(tenantId: string): Promise<string> {
  const t = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { code: true } });
  return t?.code ?? 'default';
}

class DmsService {

  // ── Upload a new document ──────────────────────────────────────
  async upload(
    file:     Express.Multer.File,
    dto:      UploadDto,
    tenantId: string,
    userId:   string,
    ip?:      string,
    userAgent?: string,   // G4
  ) {
    const buffer   = file.buffer;
    const checksum = sha256(buffer);
    const tenantCode = await getTenantCode(tenantId);

    // Duplicate detection: same checksum + same application
    const duplicate = await prisma.document.findFirst({
      where: {
        tenantId,
        checksum,
        status:       { not: 'DELETED' },
        applicationId:dto.applicationId ?? null,
      },
    });

    const fileKey = storageService.buildKey(tenantCode, file.originalname);
    await storageService.upload(buffer, fileKey, file.mimetype);

    const doc = await prisma.document.create({
      data: {
        tenantId,
        orgId:         dto.orgId         ?? null,
        applicationId: dto.applicationId ?? null,
        type:          dto.type as any,
        subType:       dto.subType       ?? null,
        name:          dto.name          ?? file.originalname,
        originalName:  file.originalname,
        description:   dto.description   ?? null,
        fileKey,
        mimeType:      file.mimetype,
        sizeBytes:     BigInt(file.size),
        checksum,
        status:        'ACTIVE',
        tags:          dto.tags ?? [],
        uploadedBy:    userId,
        duplicateOf:   duplicate?.id ?? null,
        aiClassification: dto.type,   // Use declared type as initial classification
      },
    });

    // Access log
    await this.logAccess(doc.id, userId, 'UPLOAD', ip, userAgent);

    auditLog({
      tenantId, userId,
      action:     'DOCUMENT_UPLOAD',
      resource:   'Document',
      resourceId: doc.id,
      metadata:   { type: dto.type, name: doc.name, sizeBytes: file.size, duplicate: !!duplicate },
    });

    // Async post-processing: virus scan + OCR
    setImmediate(async () => {
      try { await virusScanService.scan(doc.id, buffer); } catch {}
      try { await ocrService.process(doc.id, file.mimetype); } catch {}
    });

    logger.info('Document uploaded', { documentId: doc.id, type: dto.type, size: file.size });

    return {
      ...doc,
      sizeBytes: Number(doc.sizeBytes),
      checksum:  `sha256:${checksum}`,   // G2: spec-required prefix
      viewUrl:   storageService.getSignedUrl(fileKey),
    };
  }

  // ── List documents with filters ────────────────────────────────
  async list(tenantId: string, filters: ListFilters) {
    const page  = filters.page  ?? 1;
    const limit = Math.min(filters.limit ?? 20, 100);
    const skip  = (page - 1) * limit;

    const where: any = {
      tenantId,
      status: { not: 'DELETED' },
      deletedAt: null,
    };
    if (filters.applicationId) where.applicationId = filters.applicationId;
    if (filters.orgId)         where.orgId         = filters.orgId;
    if (filters.type)          where.type           = filters.type;
    if (filters.status)        where.status         = filters.status;

    const [total, items] = await Promise.all([
      prisma.document.count({ where }),
      prisma.document.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take:    limit,
        select: {
          id: true, tenantId: true, orgId: true, applicationId: true,
          type: true, subType: true, name: true, originalName: true,
          description: true, mimeType: true, sizeBytes: true, checksum: true,
          version: true, status: true, isVirusSafe: true, ocrStatus: true,
          tags: true, uploadedBy: true, duplicateOf: true,
          createdAt: true, updatedAt: true,
        },
      }),
    ]);

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      items: items.map(i => ({ ...i, sizeBytes: Number(i.sizeBytes) })),
    };
  }

  // ── Get single document with signed URL ───────────────────────
  async getById(id: string, tenantId: string, userId: string, ip?: string, userAgent?: string) {
    const doc = await prisma.document.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!doc) throw Object.assign(new Error('Document not found'), { statusCode: 404, code: 'NOT_FOUND' });

    await this.logAccess(id, userId, 'VIEW', ip, userAgent);

    return {
      ...doc,
      sizeBytes: Number(doc.sizeBytes),
      checksum:  doc.checksum.startsWith('sha256:') ? doc.checksum : `sha256:${doc.checksum}`,
      viewUrl:   storageService.getSignedUrl(doc.fileKey),
    };
  }

  // ── Stream file download ───────────────────────────────────────
  async getStream(id: string, tenantId: string, userId: string, ip?: string, userAgent?: string) {
    const doc = await prisma.document.findFirst({
      where: { id, tenantId, deletedAt: null },
      select: { fileKey: true, mimeType: true, originalName: true },
    });
    if (!doc) throw Object.assign(new Error('Document not found'), { statusCode: 404, code: 'NOT_FOUND' });

    await this.logAccess(id, userId, 'DOWNLOAD', ip, userAgent);

    // §17.1 G7 — also write to AuditLog so downloads appear in audit-summary dataExports count
    auditLog({ tenantId, userId, action: 'DOCUMENT_DOWNLOAD',
      resource: 'Document', resourceId: id,
      ipAddress: ip, userAgent,
      metadata: { originalName: doc.originalName, mimeType: doc.mimeType } });

    return {
      stream:       storageService.getStream(doc.fileKey),
      mimeType:     doc.mimeType,
      originalName: doc.originalName,
    };
  }

  // ── Soft delete ────────────────────────────────────────────────
  async delete(id: string, tenantId: string, userId: string) {
    const doc = await prisma.document.findFirst({ where: { id, tenantId, deletedAt: null } });
    if (!doc) throw Object.assign(new Error('Document not found'), { statusCode: 404, code: 'NOT_FOUND' });

    await prisma.document.update({
      where: { id },
      data:  { status: 'DELETED', deletedAt: new Date() },
    });

    await this.logAccess(id, userId, 'DELETE');

    auditLog({
      tenantId, userId,
      action:     'DOCUMENT_DELETE',
      resource:   'Document',
      resourceId: id,
      metadata:   { name: doc.name, type: doc.type },
    });

    logger.info('Document soft-deleted', { documentId: id });
  }

  // ── Update metadata (G6) ──────────────────────────────────────
  async updateMetadata(
    id:       string,
    tenantId: string,
    userId:   string,
    dto: {
      name?:            string;
      description?:     string;
      tags?:            string[];
      retentionPolicy?: string;
      retainUntil?:     string;
    },
  ) {
    const doc = await prisma.document.findFirst({ where: { id, tenantId, deletedAt: null } });
    if (!doc) throw Object.assign(new Error('Document not found'), { statusCode: 404, code: 'NOT_FOUND' });

    const updated = await prisma.document.update({
      where: { id },
      data: {
        ...(dto.name            !== undefined ? { name:            dto.name }                        : {}),
        ...(dto.description     !== undefined ? { description:     dto.description }                 : {}),
        ...(dto.tags            !== undefined ? { tags:            dto.tags }                        : {}),
        ...(dto.retentionPolicy !== undefined ? { retentionPolicy: dto.retentionPolicy }             : {}),
        ...(dto.retainUntil     !== undefined ? { retainUntil:     new Date(dto.retainUntil) }       : {}),
      },
    });

    auditLog({
      tenantId, userId,
      action:     'DOCUMENT_METADATA_UPDATE',
      resource:   'Document',
      resourceId: id,
      metadata:   dto,
    });

    logger.info('Document metadata updated', { documentId: id, fields: Object.keys(dto) });
    return { ...updated, sizeBytes: Number(updated.sizeBytes) };
  }

  // ── Replace (new version) ─────────────────────────────────────
  async replace(
    id:         string,
    file:       Express.Multer.File,
    dto:        { changeNote?: string },
    tenantId:   string,
    userId:     string,
    ip?:        string,
    userAgent?: string,   // G4
  ) {
    const existing = await prisma.document.findFirst({ where: { id, tenantId, deletedAt: null } });
    if (!existing) throw Object.assign(new Error('Document not found'), { statusCode: 404, code: 'NOT_FOUND' });

    const buffer   = file.buffer;
    const checksum = sha256(buffer);
    const tenantCode = await getTenantCode(tenantId);
    const fileKey  = storageService.buildKey(tenantCode, file.originalname);
    await storageService.upload(buffer, fileKey, file.mimetype);

    const newVersion = existing.version + 1;

    // Save old version record
    await prisma.documentVersion.create({
      data: {
        documentId: id,
        version:    existing.version,
        fileKey:    existing.fileKey,
        sizeBytes:  existing.sizeBytes,
        checksum:   existing.checksum,
        uploadedBy: existing.uploadedBy,
        changeNote: dto.changeNote ?? null,
      },
    });

    const updated = await prisma.document.update({
      where: { id },
      data: {
        fileKey,
        mimeType:    file.mimetype,
        sizeBytes:   BigInt(file.size),
        checksum,
        version:     newVersion,
        status:      'ACTIVE',
        uploadedBy:  userId,
        isVirusSafe: null,
        ocrStatus:   'PENDING',
      },
    });

    await this.logAccess(id, userId, 'REPLACE', ip, userAgent);

    // Async post-processing for new file
    setImmediate(async () => {
      try { await virusScanService.scan(id, buffer); } catch {}
      try { await ocrService.process(id, file.mimetype); } catch {}
    });

    logger.info('Document replaced (new version)', { documentId: id, version: newVersion });

    return {
      ...updated,
      sizeBytes: Number(updated.sizeBytes),
      checksum:  `sha256:${checksum}`,   // G2: spec-required prefix
      viewUrl:   storageService.getSignedUrl(fileKey),
    };
  }

  // ── OCR result ────────────────────────────────────────────────
  async getOcrResult(id: string, tenantId: string) {
    const doc = await prisma.document.findFirst({ where: { id, tenantId, deletedAt: null } });
    if (!doc) throw Object.assign(new Error('Document not found'), { statusCode: 404, code: 'NOT_FOUND' });
    return ocrService.getResult(id);
  }

  // ── Version history ───────────────────────────────────────────
  async getVersions(id: string, tenantId: string) {
    const doc = await prisma.document.findFirst({ where: { id, tenantId, deletedAt: null }, select: { id: true } });
    if (!doc) throw Object.assign(new Error('Document not found'), { statusCode: 404, code: 'NOT_FOUND' });

    return prisma.documentVersion.findMany({
      where:   { documentId: id },
      orderBy: { version: 'desc' },
    });
  }

  // ── Access log ────────────────────────────────────────────────
  async getAccessLog(id: string, tenantId: string) {
    const doc = await prisma.document.findFirst({ where: { id, tenantId, deletedAt: null }, select: { id: true } });
    if (!doc) throw Object.assign(new Error('Document not found'), { statusCode: 404, code: 'NOT_FOUND' });

    return prisma.documentAccess.findMany({
      where:   { documentId: id },
      orderBy: { createdAt: 'desc' },
      take:    100,
    });
  }

  // ── Internal: log access (G4: captures userAgent) ──────────────
  private async logAccess(documentId: string, userId: string, action: string, ip?: string, userAgent?: string) {
    try {
      await prisma.documentAccess.create({
        data: {
          documentId,
          userId,
          action:    action as any,
          ipAddress: ip        ?? null,
          userAgent: userAgent ?? null,  // G4: now populated from request header
        },
      });
    } catch { /* non-critical */ }
  }
}

export const dmsService = new DmsService();
