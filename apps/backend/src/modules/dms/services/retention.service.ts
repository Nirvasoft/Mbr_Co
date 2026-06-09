import { prisma } from '../../../common/prisma/prisma.service';
import { logger } from '../../../common/utils/logger';
import { auditLog } from '../../../common/audit/audit.logger';

// ============================================================
// Retention Service — Enforces document retention policies
//
// Call retentionService.enforce() on a schedule (e.g. daily cron).
// In production, wire this to node-cron or a BullMQ repeating job.
// ============================================================

export type RetentionAction = 'ARCHIVE' | 'DELETE';

export interface RetentionPolicy {
  action:      RetentionAction;
  description: string;
}

// Built-in named policies (tenants can also store custom policy strings)
const NAMED_POLICIES: Record<string, RetentionPolicy> = {
  'ARCHIVE_1Y': { action: 'ARCHIVE', description: 'Archive after 1 year' },
  'ARCHIVE_3Y': { action: 'ARCHIVE', description: 'Archive after 3 years' },
  'ARCHIVE_7Y': { action: 'ARCHIVE', description: 'Archive after 7 years' },
  'DELETE_1Y':  { action: 'DELETE',  description: 'Delete after 1 year'  },
  'DELETE_3Y':  { action: 'DELETE',  description: 'Delete after 3 years' },
  'DELETE_7Y':  { action: 'DELETE',  description: 'Delete after 7 years' },
};

function resolvePolicy(policyStr: string | null): RetentionAction | null {
  if (!policyStr) return null;
  return NAMED_POLICIES[policyStr]?.action ?? null;
}

class RetentionService {

  // ── Main enforcer — call on schedule ─────────────────────────
  async enforce(tenantId?: string): Promise<{ archived: number; deleted: number }> {
    const now  = new Date();
    const stats = { archived: 0, deleted: 0 };

    logger.info('Retention enforcement started', { tenantId: tenantId ?? 'ALL' });

    // 1. Find documents whose retainUntil has passed
    const expired = await prisma.document.findMany({
      where: {
        retainUntil: { lte: now },
        status:      { notIn: ['DELETED', 'ARCHIVED'] },
        deletedAt:   null,
        ...(tenantId ? { tenantId } : {}),
      },
      select: {
        id: true, tenantId: true, name: true, type: true,
        retentionPolicy: true, retainUntil: true,
      },
    });

    logger.info(`Found ${expired.length} expired documents to process`);

    for (const doc of expired) {
      const action = resolvePolicy(doc.retentionPolicy);

      if (action === 'DELETE') {
        await prisma.document.update({
          where: { id: doc.id },
          data:  { status: 'DELETED', deletedAt: now },
        });
        auditLog({
          tenantId:   doc.tenantId,
          userId:     'SYSTEM',
          action:     'DOCUMENT_RETENTION_DELETE',
          resource:   'Document',
          resourceId: doc.id,
          metadata:   { name: doc.name, type: doc.type, policy: doc.retentionPolicy, retainUntil: doc.retainUntil },
        });
        stats.deleted++;
        logger.info('Retention: document deleted', { id: doc.id, policy: doc.retentionPolicy });

      } else {
        // Default action for any policy or no mapped action = ARCHIVE
        await prisma.document.update({
          where: { id: doc.id },
          data:  { status: 'ARCHIVED' },
        });
        auditLog({
          tenantId:   doc.tenantId,
          userId:     'SYSTEM',
          action:     'DOCUMENT_RETENTION_ARCHIVE',
          resource:   'Document',
          resourceId: doc.id,
          metadata:   { name: doc.name, type: doc.type, policy: doc.retentionPolicy, retainUntil: doc.retainUntil },
        });
        stats.archived++;
        logger.info('Retention: document archived', { id: doc.id, policy: doc.retentionPolicy });
      }
    }

    logger.info('Retention enforcement complete', stats);
    return stats;
  }

  // ── Preview: list docs due for retention action in next N days ─
  async preview(tenantId: string, withinDays = 30) {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() + withinDays);

    return prisma.document.findMany({
      where: {
        tenantId,
        retainUntil: { lte: cutoff },
        status:      { notIn: ['DELETED', 'ARCHIVED'] },
        deletedAt:   null,
      },
      select: {
        id: true, name: true, type: true,
        retentionPolicy: true, retainUntil: true, status: true,
      },
      orderBy: { retainUntil: 'asc' },
    });
  }

  // ── Set retention policy on a document ───────────────────────
  async setPolicy(
    docId:    string,
    tenantId: string,
    policy:   string,
    retainUntil: Date,
  ) {
    const doc = await prisma.document.findFirst({
      where: { id: docId, tenantId, deletedAt: null },
    });
    if (!doc) throw Object.assign(new Error('Document not found'), { statusCode: 404, code: 'NOT_FOUND' });

    return prisma.document.update({
      where: { id: docId },
      data:  { retentionPolicy: policy, retainUntil },
    });
  }
}

export const retentionService = new RetentionService();

// ── Schedule: daily enforcement ───────────────────────────────
// Wire this to your cron runner. Example with node-cron:
//
//   import cron from 'node-cron';
//   cron.schedule('0 2 * * *', () => retentionService.enforce());
//
// For now, schedule with setInterval if the server process is long-lived:
// (disabled by default — set RETENTION_ENFORCE=true to activate)

if (process.env.RETENTION_ENFORCE === 'true') {
  const INTERVAL_MS = 24 * 60 * 60 * 1000; // every 24 hours
  setInterval(() => {
    retentionService.enforce().catch(err => logger.error('Retention enforce failed', err));
  }, INTERVAL_MS);
  logger.info('Retention enforcement scheduled (every 24h)');
}
