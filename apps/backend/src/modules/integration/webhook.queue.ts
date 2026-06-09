import { Queue, Worker, Job } from 'bullmq';
import axios from 'axios';
import { prisma } from '../../common/prisma/prisma.service';
import { DeliveryStatus } from '@prisma/client';
import { logger } from '../../common/utils/logger';

// ============================================================
// Module 14 — Webhook Delivery Queue (BullMQ)
// ============================================================

const QUEUE_NAME = 'webhook-deliveries';

const redisConnection = {
  host: process.env.REDIS_HOST ?? '127.0.0.1',
  port: parseInt(process.env.REDIS_PORT ?? '6379', 10),
  password: process.env.REDIS_PASSWORD,
};

// ─── Queue ────────────────────────────────────────────────────

export const webhookQueue = new Queue(QUEUE_NAME, {
  connection: redisConnection,
  defaultJobOptions: {
    removeOnComplete: { count: 500 },
    removeOnFail:    { count: 200 },
  },
});

// ─── Job payload type ─────────────────────────────────────────

interface WebhookJobData {
  deliveryId: string;
  endpointId: string;
  url: string;
  headers: Record<string, string>;
  payload: unknown;
  signature: string;
  retryPolicy: { maxAttempts: number; backoffSeconds: number };
  attempt: number;
}

// ─── Worker ───────────────────────────────────────────────────

export function startWebhookWorker() {
  const worker = new Worker<WebhookJobData>(
    QUEUE_NAME,
    async (job: Job<WebhookJobData>) => {
      const { deliveryId, url, headers, payload, signature, retryPolicy, attempt } = job.data;

      const start = Date.now();

      try {
        const response = await axios.post(url, payload, {
          headers: {
            'Content-Type': 'application/json',
            'X-Webhook-Signature': signature,
            'X-Webhook-Delivery': deliveryId,
            ...headers,
          },
          timeout: 10_000, // 10 s
          validateStatus: () => true, // don't throw on 4xx/5xx — we capture them
        });

        const durationMs = Date.now() - start;
        const success = response.status >= 200 && response.status < 300;

        await prisma.webhookDelivery.update({
          where: { id: deliveryId },
          data: {
            httpStatus: response.status,
            response: JSON.stringify(response.data).slice(0, 4096),
            durationMs,
            deliveredAt: success ? new Date() : undefined,
            status: success ? DeliveryStatus.DELIVERED : DeliveryStatus.FAILED,
            attempt,
          },
        });

        if (!success) {
          logger.warn(`[Webhook] Delivery ${deliveryId} got HTTP ${response.status}`, { url });
          throw new Error(`HTTP ${response.status}`); // triggers BullMQ retry
        }

        logger.info(`[Webhook] Delivery ${deliveryId} succeeded in ${durationMs}ms`);
      } catch (err: any) {
        const durationMs = Date.now() - start;

        // Compute next retry time
        const nextAttempt = attempt + 1;
        const willRetry = nextAttempt <= retryPolicy.maxAttempts;
        const nextRetryAt = willRetry
          ? new Date(Date.now() + retryPolicy.backoffSeconds * 1000 * attempt)
          : undefined;

        await prisma.webhookDelivery.update({
          where: { id: deliveryId },
          data: {
            durationMs,
            status: DeliveryStatus.FAILED,
            attempt,
            nextRetryAt: nextRetryAt ?? null,
          },
        });

        logger.error(`[Webhook] Delivery ${deliveryId} failed (attempt ${attempt}): ${err.message}`);

        if (willRetry) throw err; // re-throw so BullMQ can retry
      }
    },
    {
      connection: redisConnection,
      concurrency: 10,
    },
  );

  worker.on('failed', (job, err) => {
    if (job) {
      logger.error(`[Webhook] Job ${job.id} permanently failed after ${job.attemptsMade} attempts: ${err.message}`);
    }
  });

  logger.info('[Webhook] Worker started');
  return worker;
}
