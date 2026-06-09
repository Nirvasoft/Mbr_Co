import { prisma } from '../prisma/prisma.service';
import { logger } from '../utils/logger';

// ============================================================
// Audit Logger Helper  (Module 12 upgrade)
//
// Provides a single entry point for writing audit log entries
// consistently across all modules.
// ============================================================

export interface AuditParams {
  tenantId:    string;
  userId?:     string;
  orgId?:      string;           // Module 12: org context
  action:      string;           // e.g. 'APPLICATION_APPROVED'
  entityType?: string;           // Module 12: e.g. 'CooApplication'
  entityId?:   string;           // Module 12: entity PK
  resource?:   string;           // legacy alias for entityType
  resourceId?: string;           // legacy alias for entityId
  oldValues?:  Record<string, any>; // Module 12: before-state snapshot
  newValues?:  Record<string, any>; // Module 12: after-state snapshot
  ipAddress?:  string;
  userAgent?:  string;
  sessionId?:  string;           // Module 12: session correlation
  metadata?:   Record<string, any>;
}

export async function writeAuditLog(params: AuditParams): Promise<void> {
  // GAP-2 fix: warn when entityType is missing so callers are nudged to supply it
  if (!params.entityType && !params.resource) {
    logger.warn('[Audit] entityType not supplied', { action: params.action });
  }
  try {
    await prisma.auditLog.create({
      data: {
        tenantId:   params.tenantId,
        userId:     params.userId,
        orgId:      params.orgId,
        action:     params.action,
        entityType: params.entityType ?? params.resource,  // spec field; fall back to legacy
        entityId:   params.entityId   ?? params.resourceId,
        resource:   params.resource   ?? params.entityType, // keep legacy populated
        resourceId: params.resourceId ?? params.entityId,
        oldValues:  params.oldValues  as any,
        newValues:  params.newValues  as any,
        ipAddress:  params.ipAddress,
        userAgent:  params.userAgent,
        sessionId:  params.sessionId,
        metadata:   params.metadata   as any,
      },
    });
  } catch (err: any) {
    // Never crash the main flow — log and continue
    logger.error('Audit log write failed', { action: params.action, error: err?.message });
  }
}

/** Convenience: fire-and-forget audit log (does not await). */
export function auditLog(params: AuditParams): void {
  writeAuditLog(params).catch(() => {});
}
