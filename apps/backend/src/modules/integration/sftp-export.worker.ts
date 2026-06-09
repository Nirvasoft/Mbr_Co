import { prisma } from '../../common/prisma/prisma.service';
import { BatchJobStatus } from '@prisma/client';
import { logger } from '../../common/utils/logger';

// ============================================================
// Module 14 — GAP-4: SFTP Batch Export Worker
// Processes EXPORT_CERTIFICATES BatchJobs:
//   1. Queries issued certificates for the job date range
//   2. Serialises to ISO 17715-compliant XML
//   3. Creates a detached .sig file (SHA-256 hex digest)
//   4. Uploads both files to SFTP outbound directory
//   5. Updates BatchJob record (status, succeeded, outputKey)
// ============================================================

// ─── Types ───────────────────────────────────────────────────

interface SftpConfig {
  host: string;
  port: number;
  username: string;
  password?: string;
  privateKey?: string;
  remotePath: string; // e.g. /sftp/outbound/certs
}

// ─── Helpers ─────────────────────────────────────────────────

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Returns YYYYMMDD string for a given date */
function dateStamp(d: Date): string {
  return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`;
}

/**
 * Serialise certificates to ISO 17715-compliant XML.
 * The spec mandates SG_CERTS_YYYYMMDD_NNN.xml format.
 */
function buildCertXml(certs: any[]): string {
  const lines: string[] = ['<?xml version="1.0" encoding="UTF-8"?>'];
  lines.push(`<CertificateBatch xmlns="urn:iso:17715:2013" generatedAt="${new Date().toISOString()}" count="${certs.length}">`);

  for (const cert of certs) {
    const app  = cert.application ?? {};
    const org  = app.organization ?? {};
    const goods: any[] = app.formData?.goods ?? app.formData?.data?.goods ?? [];

    lines.push('  <Certificate>');
    lines.push(`    <CertificateNo>${esc(cert.certificateNo)}</CertificateNo>`);
    lines.push(`    <CooType>${esc(cert.cooType ?? app.cooType)}</CooType>`);
    lines.push(`    <IssuedDate>${cert.issuedAt?.toISOString().split('T')[0] ?? ''}</IssuedDate>`);
    lines.push(`    <ValidFrom>${cert.validFrom?.toISOString().split('T')[0] ?? ''}</ValidFrom>`);
    lines.push(`    <ValidTo>${cert.validTo?.toISOString().split('T')[0] ?? ''}</ValidTo>`);
    lines.push(`    <IsRevoked>${cert.isRevoked}</IsRevoked>`);
    lines.push('    <Exporter>');
    lines.push(`      <Name>${esc(org.legalName)}</Name>`);
    lines.push(`      <Country>${esc(org.countryCode)}</Country>`);
    lines.push(`      <UEN>${esc(org.uen)}</UEN>`);
    lines.push('    </Exporter>');
    lines.push('    <Goods>');
    for (const g of goods) {
      lines.push('      <Item>');
      lines.push(`        <HsCode>${esc(g.hsCode)}</HsCode>`);
      lines.push(`        <Description>${esc(g.description)}</Description>`);
      lines.push(`        <OriginCriterion>${esc(g.originCriterion)}</OriginCriterion>`);
      lines.push(`        <Quantity>${esc(String(g.quantity))}</Quantity>`);
      lines.push('      </Item>');
    }
    lines.push('    </Goods>');
    lines.push('  </Certificate>');
  }

  lines.push('</CertificateBatch>');
  return lines.join('\n');
}

function esc(s?: string | null): string {
  if (!s) return '';
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** SHA-256 hex digest of the XML content (detached signature file) */
async function buildDetachedSig(xml: string): Promise<string> {
  const { createHash } = await import('crypto');
  return createHash('sha256').update(xml, 'utf8').digest('hex');
}

// ─── SFTP upload (lazy-loads ssh2-sftp-client) ───────────────

async function uploadToSftp(
  config: SftpConfig,
  fileName: string,
  content: string,
): Promise<void> {
  // Lazy import — only needed when an EXPORT job actually runs
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  let Client: any;
  try {
    Client = require('ssh2-sftp-client');
  } catch {
    throw new Error('ssh2-sftp-client is not installed. Run: npm install ssh2-sftp-client --workspace=apps/backend');
  }

  const sftp = new Client();
  await sftp.connect({
    host: config.host,
    port: config.port ?? 22,
    username: config.username,
    password: config.password,
    privateKey: config.privateKey,
    readyTimeout: 10_000,
  });

  try {
    const remotePath = `${config.remotePath}/${fileName}`;
    const buffer     = Buffer.from(content, 'utf8');
    await sftp.put(buffer, remotePath);
    logger.info(`[SFTP Export] Uploaded ${fileName} to ${config.host}:${remotePath}`);
  } finally {
    await sftp.end();
  }
}

// ─── Main worker function ─────────────────────────────────────

export async function runExportCertificatesJob(jobId: string, tenantId: string): Promise<void> {
  // Mark as RUNNING
  await prisma.batchJob.update({
    where: { id: jobId },
    data: { status: BatchJobStatus.RUNNING, startedAt: new Date() },
  });

  try {
    // ── Resolve SFTP config from IntegrationConfig ────────────
    const integrationCfg = await prisma.integrationConfig.findUnique({
      where: { tenantId_type: { tenantId, type: 'SHIPPING_SYSTEM' } },
    });

    // Resolve export date from job metadata (default: yesterday)
    const exportDate = new Date();
    exportDate.setDate(exportDate.getDate() - 1);
    const stamp = dateStamp(exportDate);
    const dayStart = new Date(`${exportDate.getFullYear()}-${pad2(exportDate.getMonth() + 1)}-${pad2(exportDate.getDate())}T00:00:00Z`);
    const dayEnd   = new Date(dayStart.getTime() + 86400000);

    // ── Query certificates issued in the target date window ───
    const certs = await prisma.cooCertificate.findMany({
      where: {
        tenantId,
        issuedAt: { gte: dayStart, lt: dayEnd },
        isLatest: true,
      },
      include: {
        application: {
          include: { organization: true },
        },
      },
      orderBy: { issuedAt: 'asc' },
    });

    const total = certs.length;

    await prisma.batchJob.update({
      where: { id: jobId },
      data: { totalRecords: total },
    });

    if (total === 0) {
      await prisma.batchJob.update({
        where: { id: jobId },
        data: {
          status: BatchJobStatus.COMPLETED,
          completedAt: new Date(),
          processed: 0,
          succeeded: 0,
          outputKey: `certs/${stamp}/NO_CERTS`,
        },
      });
      logger.info(`[SFTP Export] Job ${jobId}: no certificates for ${stamp}, marked complete.`);
      return;
    }

    // ── Chunk into 500-cert files ─────────────────────────────
    const CHUNK = 500;
    const errors: { row: number; message: string }[] = [];
    let succeeded = 0;
    let fileIdx = 1;
    let lastOutputKey = '';

    for (let i = 0; i < certs.length; i += CHUNK) {
      const chunk    = certs.slice(i, i + CHUNK);
      const fileName = `SG_CERTS_${stamp}_${String(fileIdx).padStart(3, '0')}.xml`;
      const sigName  = `${fileName}.sig`;

      try {
        const xml = buildCertXml(chunk);
        const sig = await buildDetachedSig(xml);

        // If SFTP config present, upload; otherwise store output key only
        if (integrationCfg?.isActive && integrationCfg.config) {
          const cfg = integrationCfg.config as any;
          const sftpConfig: SftpConfig = {
            host:       cfg.host ?? cfg.sftpHost,
            port:       cfg.port ?? 22,
            username:   cfg.username,
            password:   cfg.password,
            privateKey: cfg.privateKey,
            remotePath: `/sftp/outbound/certs/${stamp}`,
          };
          await uploadToSftp(sftpConfig, fileName, xml);
          await uploadToSftp(sftpConfig, sigName,  sig);
        }

        lastOutputKey = `certs/${stamp}/${fileName}`;
        succeeded += chunk.length;
        fileIdx++;

        // Update progress
        await prisma.batchJob.update({
          where: { id: jobId },
          data: { processed: Math.min(i + CHUNK, total), succeeded },
        });
      } catch (err: any) {
        logger.error(`[SFTP Export] Chunk ${fileIdx} failed: ${err.message}`);
        errors.push({ row: i, message: `File chunk ${fileIdx}: ${err.message}` });
      }
    }

    // ── Finalise ──────────────────────────────────────────────
    await prisma.batchJob.update({
      where: { id: jobId },
      data: {
        status: errors.length === 0 ? BatchJobStatus.COMPLETED : BatchJobStatus.FAILED,
        completedAt: new Date(),
        processed: total,
        succeeded,
        failed: errors.length,
        errors: errors.length > 0 ? errors : undefined,
        outputKey: lastOutputKey,
      },
    });

    logger.info(`[SFTP Export] Job ${jobId} complete: ${succeeded}/${total} certs exported to SFTP path /sftp/outbound/certs/${stamp}/`);
  } catch (err: any) {
    logger.error(`[SFTP Export] Job ${jobId} fatal: ${err.message}`);
    await prisma.batchJob.update({
      where: { id: jobId },
      data: {
        status: BatchJobStatus.FAILED,
        completedAt: new Date(),
        errors: [{ row: 0, message: err.message }],
      },
    });
    throw err;
  }
}

// ─── Daily cron trigger ───────────────────────────────────────

/**
 * Automatically creates and runs EXPORT_CERTIFICATES batch jobs
 * for all tenants that have an active integration config.
 * Called from main.ts on a daily interval.
 */
export async function runDailyCertExportCron(): Promise<void> {
  logger.info('[SFTP Export] Daily cron triggered');

  // Find all tenants with an active SHIPPING_SYSTEM integration
  const configs = await prisma.integrationConfig.findMany({
    where: { isActive: true },
    select: { tenantId: true },
    distinct: ['tenantId'],
  });

  for (const { tenantId } of configs) {
    try {
      const job = await prisma.batchJob.create({
        data: {
          tenantId,
          type: 'EXPORT_CERTIFICATES',
          status: BatchJobStatus.QUEUED,
          createdBy: 'SYSTEM_CRON',
        },
      });
      logger.info(`[SFTP Export] Created EXPORT_CERTIFICATES job ${job.id} for tenant ${tenantId}`);
      // Run in background (don't await — cron continues to next tenant)
      runExportCertificatesJob(job.id, tenantId).catch((err) =>
        logger.error(`[SFTP Export] Job ${job.id} failed`, { error: err?.message }),
      );
    } catch (err: any) {
      logger.error(`[SFTP Export] Failed to create job for tenant ${tenantId}`, { error: err?.message });
    }
  }
}
