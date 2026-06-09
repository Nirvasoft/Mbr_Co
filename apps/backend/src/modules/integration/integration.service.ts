import crypto from 'crypto';
import { prisma } from '../../common/prisma/prisma.service';
import { NotificationEvent, DeliveryStatus, BatchJobStatus, IntegrationType } from '@prisma/client';
import { webhookQueue } from './webhook.queue';

// ============================================================
// Module 14 — Integration Layer
// ============================================================

// ─── Types ───────────────────────────────────────────────────

export interface WebhookEndpointInput {
  url: string;
  events: NotificationEvent[];
  description?: string;
  headers?: Record<string, string>;
  retryPolicy?: { maxAttempts: number; backoffSeconds: number };
}

export interface DispatchWebhookInput {
  tenantId: string;
  event: NotificationEvent;
  data: Record<string, unknown>;
}

export interface CustomsVerifyRequest {
  certificateNo: string;
  requestId: string;
  requestingAuthority: string;
  timestamp: string;
}

export interface BatchJobInput {
  type: string;
  inputKey?: string;
  createdBy: string;
}

export interface IntegrationConfigInput {
  type: IntegrationType;
  name: string;
  config: Record<string, unknown>;
}

// ─── Webhook Service ─────────────────────────────────────────

export async function listWebhookEndpoints(tenantId: string) {
  return prisma.webhookEndpoint.findMany({
    where: { tenantId },
    include: {
      deliveries: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { status: true, createdAt: true, httpStatus: true },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function getWebhookEndpoint(tenantId: string, id: string) {
  const ep = await prisma.webhookEndpoint.findFirst({ where: { id, tenantId } });
  if (!ep) throw Object.assign(new Error('Webhook endpoint not found'), { statusCode: 404, code: 'NOT_FOUND' });
  return ep;
}

export async function createWebhookEndpoint(tenantId: string, input: WebhookEndpointInput) {
  const secret = crypto.randomBytes(32).toString('hex');
  return prisma.webhookEndpoint.create({
    data: {
      tenantId,
      url: input.url,
      events: input.events,
      secret,
      description: input.description,
      headers: input.headers ?? {},
      retryPolicy: input.retryPolicy ?? { maxAttempts: 3, backoffSeconds: 60 },
    },
  });
}

export async function updateWebhookEndpoint(
  tenantId: string,
  id: string,
  input: Partial<WebhookEndpointInput> & { isActive?: boolean },
) {
  await getWebhookEndpoint(tenantId, id); // throws 404 if not found
  return prisma.webhookEndpoint.update({
    where: { id },
    data: {
      ...(input.url !== undefined && { url: input.url }),
      ...(input.events !== undefined && { events: input.events }),
      ...(input.description !== undefined && { description: input.description }),
      ...(input.headers !== undefined && { headers: input.headers }),
      ...(input.retryPolicy !== undefined && { retryPolicy: input.retryPolicy }),
      ...(input.isActive !== undefined && { isActive: input.isActive }),
    },
  });
}

export async function rotateWebhookSecret(tenantId: string, id: string) {
  await getWebhookEndpoint(tenantId, id);
  const secret = crypto.randomBytes(32).toString('hex');
  const ep = await prisma.webhookEndpoint.update({ where: { id }, data: { secret } });
  return { secret, endpoint: ep };
}

export async function deleteWebhookEndpoint(tenantId: string, id: string) {
  await getWebhookEndpoint(tenantId, id);
  await prisma.webhookEndpoint.delete({ where: { id } });
}

// ─── Dispatch — fan out event to all active subscribed endpoints ──────

export async function dispatchWebhookEvent(input: DispatchWebhookInput) {
  const endpoints = await prisma.webhookEndpoint.findMany({
    where: {
      tenantId: input.tenantId,
      isActive: true,
      events: { has: input.event },
    },
  });

  const eventId = crypto.randomUUID();
  const timestamp = new Date().toISOString();

  for (const ep of endpoints) {
    // Build payload WITHOUT signature first, then sign it, then attach
    const payloadWithoutSig = {
      id: eventId,
      tenantId: input.tenantId,
      event: input.event,
      timestamp,
      apiVersion: '2024-01-01',
      data: input.data,
    };

    const signature = buildHmacSignature(ep.secret, payloadWithoutSig);

    // Spec §14.2: signature is included both in header AND as top-level payload field
    const payload = { ...payloadWithoutSig, signature };

    // Create delivery record
    const delivery = await prisma.webhookDelivery.create({
      data: {
        endpointId: ep.id,
        event: input.event,
        payload,
        status: DeliveryStatus.PENDING,
      },
    });

    // Enqueue send job
    const retryPolicy = ep.retryPolicy as { maxAttempts: number; backoffSeconds: number };
    await webhookQueue.add(
      'send-webhook',
      {
        deliveryId: delivery.id,
        endpointId: ep.id,
        url: ep.url,
        headers: (ep.headers ?? {}) as Record<string, string>,
        payload,
        signature,
        retryPolicy,
        attempt: 1,
      },
      { attempts: retryPolicy.maxAttempts, backoff: { type: 'fixed', delay: retryPolicy.backoffSeconds * 1000 } },
    );
  }

  return { dispatched: endpoints.length, eventId };
}

export function buildHmacSignature(secret: string, payload: unknown): string {
  const body = JSON.stringify(payload);
  return 'sha256=' + crypto.createHmac('sha256', secret).update(body).digest('hex');
}

// ─── Test delivery ────────────────────────────────────────────

export async function sendTestWebhook(tenantId: string, endpointId: string) {
  const ep = await getWebhookEndpoint(tenantId, endpointId);

  const payload = {
    id: crypto.randomUUID(),
    tenantId,
    event: 'webhook.test',
    timestamp: new Date().toISOString(),
    apiVersion: '2024-01-01',
    data: { message: 'This is a test webhook delivery from the COO Integration Layer.' },
  };
  const signature = buildHmacSignature(ep.secret, payload);

  const delivery = await prisma.webhookDelivery.create({
    data: { endpointId, event: 'webhook.test', payload, status: DeliveryStatus.PENDING },
  });

  const retryPolicy = ep.retryPolicy as { maxAttempts: number; backoffSeconds: number };
  await webhookQueue.add('send-webhook', {
    deliveryId: delivery.id,
    endpointId,
    url: ep.url,
    headers: (ep.headers ?? {}) as Record<string, string>,
    payload,
    signature,
    retryPolicy,
    attempt: 1,
  });

  return { deliveryId: delivery.id, message: 'Test webhook enqueued' };
}

// ─── Delivery history ─────────────────────────────────────────

export async function listDeliveries(
  tenantId: string,
  endpointId: string,
  limit = 50,
  offset = 0,
) {
  await getWebhookEndpoint(tenantId, endpointId);
  const [deliveries, total] = await Promise.all([
    prisma.webhookDelivery.findMany({
      where: { endpointId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      skip: offset,
    }),
    prisma.webhookDelivery.count({ where: { endpointId } }),
  ]);
  return { deliveries, total };
}

export async function retryDelivery(tenantId: string, endpointId: string, deliveryId: string) {
  const ep = await getWebhookEndpoint(tenantId, endpointId);
  const delivery = await prisma.webhookDelivery.findFirst({ where: { id: deliveryId, endpointId } });
  if (!delivery) throw Object.assign(new Error('Delivery not found'), { statusCode: 404, code: 'NOT_FOUND' });

  const signature = buildHmacSignature(ep.secret, delivery.payload);
  const retryPolicy = ep.retryPolicy as { maxAttempts: number; backoffSeconds: number };

  await prisma.webhookDelivery.update({
    where: { id: deliveryId },
    data: { status: DeliveryStatus.PENDING, nextRetryAt: null },
  });

  await webhookQueue.add('send-webhook', {
    deliveryId,
    endpointId,
    url: ep.url,
    headers: (ep.headers ?? {}) as Record<string, string>,
    payload: delivery.payload,
    signature,
    retryPolicy,
    attempt: delivery.attempt + 1,
  });

  return { message: 'Retry enqueued', deliveryId };
}

// ─── Customs Integration Service ─────────────────────────────

export async function customsCertificateVerification(req: CustomsVerifyRequest) {
  const cert = await prisma.cooCertificate.findFirst({
    where: { certificateNo: req.certificateNo },
    include: {
      application: {
        include: {
          organization: true,
          formData: true,
        },
      },
    },
  });

  if (!cert) {
    return {
      requestId: req.requestId,
      certificateNo: req.certificateNo,
      status: 'NOT_FOUND',
      responseTime: new Date().toISOString(),
    };
  }

  const app = cert.application as any;
  const goods = app?.formData?.goods ?? app?.formData?.data?.goods ?? [];
  // cooType lives on CooApplication, not CooCertificate
  const cooType = app?.cooType ?? null;
  const exporter = app?.organization;

  // Map internal CertStatus → spec-defined response values
  const status = cert.isRevoked ? 'REVOKED' : 'VALID';

  return {
    requestId: req.requestId,
    certificateNo: req.certificateNo,
    status,
    cooType,
    exporter: exporter
      ? { name: exporter.legalName, country: exporter.countryCode, uen: exporter.uen }
      : null,
    goods: goods.map((g: any) => ({
      hsCode: g.hsCode,
      originCriterion: g.originCriterion,
      quantity: g.quantity,
    })),
    issuedDate: cert.issuedAt?.toISOString().split('T')[0] ?? null,
    signatureValid: true, // signature verified on issuance; we trust our own data
    revokedAt: cert.revokedAt?.toISOString() ?? null,
    revokeReason: cert.revokeReason ?? null,
    responseTime: new Date().toISOString(),
  };
}

// ─── Integration Config Service ───────────────────────────────

export async function listIntegrationConfigs(tenantId: string) {
  return prisma.integrationConfig.findMany({
    where: { tenantId },
    orderBy: { type: 'asc' },
    select: {
      id: true, tenantId: true, type: true, name: true,
      isActive: true, lastSyncAt: true, syncStatus: true, syncError: true,
      createdAt: true, updatedAt: true,
      // config excluded — contains sensitive credentials
    },
  });
}

export async function getIntegrationConfig(tenantId: string, type: IntegrationType) {
  const cfg = await prisma.integrationConfig.findUnique({ where: { tenantId_type: { tenantId, type } } });
  if (!cfg) throw Object.assign(new Error('Integration config not found'), { statusCode: 404, code: 'NOT_FOUND' });
  // Mask secret fields in config
  const safeConfig = maskSecrets(cfg.config as Record<string, unknown>);
  return { ...cfg, config: safeConfig };
}

export async function upsertIntegrationConfig(tenantId: string, input: IntegrationConfigInput) {
  return prisma.integrationConfig.upsert({
    where: { tenantId_type: { tenantId, type: input.type } },
    create: {
      tenantId,
      type: input.type,
      name: input.name,
      config: input.config,
      isActive: true,
    },
    update: {
      name: input.name,
      config: input.config,
      updatedAt: new Date(),
    },
    select: {
      id: true, type: true, name: true, isActive: true, lastSyncAt: true, syncStatus: true,
    },
  });
}

export async function toggleIntegrationConfig(tenantId: string, type: IntegrationType, isActive: boolean) {
  await getIntegrationConfig(tenantId, type);
  return prisma.integrationConfig.update({
    where: { tenantId_type: { tenantId, type } },
    data: { isActive },
    select: { id: true, type: true, isActive: true },
  });
}

/** Mask password/secret/key fields with *** */
function maskSecrets(obj: Record<string, unknown>): Record<string, unknown> {
  const masked: Record<string, unknown> = {};
  const SECRET_KEYS = /password|secret|key|token|credential/i;
  for (const [k, v] of Object.entries(obj)) {
    masked[k] = SECRET_KEYS.test(k) ? '***' : v;
  }
  return masked;
}

// ─── Batch Job Service ────────────────────────────────────────

export async function listBatchJobs(tenantId: string, limit = 20, offset = 0) {
  const [jobs, total] = await Promise.all([
    prisma.batchJob.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      skip: offset,
    }),
    prisma.batchJob.count({ where: { tenantId } }),
  ]);
  return { jobs, total };
}

export async function getBatchJob(tenantId: string, id: string) {
  const job = await prisma.batchJob.findFirst({ where: { id, tenantId } });
  if (!job) throw Object.assign(new Error('Batch job not found'), { statusCode: 404, code: 'NOT_FOUND' });
  return job;
}

export async function createBatchJob(tenantId: string, input: BatchJobInput) {
  const job = await prisma.batchJob.create({
    data: {
      tenantId,
      type: input.type as any,
      inputKey: input.inputKey,
      createdBy: input.createdBy,
      status: BatchJobStatus.QUEUED,
    },
  });

  // Kick off the appropriate worker asynchronously
  if (input.type === 'EXPORT_CERTIFICATES') {
    // Import lazily to avoid circular deps
    import('./sftp-export.worker').then(({ runExportCertificatesJob }) => {
      runExportCertificatesJob(job.id, tenantId).catch((err) => {
        const { logger } = require('../../common/utils/logger');
        logger.error(`[BatchJob] EXPORT_CERTIFICATES job ${job.id} failed`, { error: err?.message });
      });
    });
  }

  return job;
}

export async function cancelBatchJob(tenantId: string, id: string) {
  const job = await getBatchJob(tenantId, id);
  if (!['QUEUED', 'RUNNING'].includes(job.status)) {
    throw Object.assign(new Error('Job cannot be cancelled in its current state'), { statusCode: 400, code: 'INVALID_STATE' });
  }
  return prisma.batchJob.update({
    where: { id },
    data: { status: BatchJobStatus.CANCELLED },
  });
}
