import axios from 'axios';

// ============================================================
// Module 14 — Integration Layer API Client
// ============================================================

const BASE = import.meta.env.VITE_API_URL ?? '/api/v1';

function getHeaders() {
  const token = localStorage.getItem('accessToken');
  return { Authorization: `Bearer ${token}` };
}

// ─── Types ───────────────────────────────────────────────────

export interface WebhookEndpoint {
  id: string;
  tenantId: string;
  url: string;
  events: string[];
  isActive: boolean;
  description?: string;
  headers?: Record<string, string>;
  retryPolicy: { maxAttempts: number; backoffSeconds: number };
  createdAt: string;
  updatedAt: string;
  deliveries?: WebhookDelivery[];
}

export interface WebhookDelivery {
  id: string;
  endpointId: string;
  event: string;
  payload: Record<string, unknown>;
  httpStatus?: number;
  response?: string;
  attempt: number;
  deliveredAt?: string;
  nextRetryAt?: string;
  status: 'PENDING' | 'DELIVERED' | 'FAILED';
  durationMs?: number;
  createdAt: string;
}

export interface IntegrationConfig {
  id: string;
  type: string;
  name: string;
  isActive: boolean;
  lastSyncAt?: string;
  syncStatus?: string;
  syncError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BatchJob {
  id: string;
  tenantId: string;
  type: string;
  status: 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  inputKey?: string;
  outputKey?: string;
  totalRecords?: number;
  processed: number;
  succeeded: number;
  failed: number;
  errors?: { row: number; message: string }[];
  startedAt?: string;
  completedAt?: string;
  createdBy: string;
  createdAt: string;
}

// ─── Webhooks ────────────────────────────────────────────────

export const integrationApi = {
  // Webhook endpoints
  listWebhooks: async (): Promise<WebhookEndpoint[]> => {
    const { data } = await axios.get(`${BASE}/integration/webhooks`, { headers: getHeaders() });
    return data.data;
  },

  getWebhook: async (id: string): Promise<WebhookEndpoint> => {
    const { data } = await axios.get(`${BASE}/integration/webhooks/${id}`, { headers: getHeaders() });
    return data.data;
  },

  createWebhook: async (payload: {
    url: string;
    events: string[];
    description?: string;
    headers?: Record<string, string>;
    retryPolicy?: { maxAttempts: number; backoffSeconds: number };
  }): Promise<WebhookEndpoint> => {
    const { data } = await axios.post(`${BASE}/integration/webhooks`, payload, { headers: getHeaders() });
    return data.data;
  },

  updateWebhook: async (id: string, payload: Partial<WebhookEndpoint>): Promise<WebhookEndpoint> => {
    const { data } = await axios.put(`${BASE}/integration/webhooks/${id}`, payload, { headers: getHeaders() });
    return data.data;
  },

  deleteWebhook: async (id: string): Promise<void> => {
    await axios.delete(`${BASE}/integration/webhooks/${id}`, { headers: getHeaders() });
  },

  rotateSecret: async (id: string): Promise<{ secret: string; message: string }> => {
    const { data } = await axios.post(`${BASE}/integration/webhooks/${id}/rotate-secret`, {}, { headers: getHeaders() });
    return data.data;
  },

  testWebhook: async (id: string): Promise<{ deliveryId: string; message: string }> => {
    const { data } = await axios.post(`${BASE}/integration/webhooks/${id}/test`, {}, { headers: getHeaders() });
    return data.data;
  },

  listDeliveries: async (id: string, limit = 50, offset = 0): Promise<{ deliveries: WebhookDelivery[]; total: number }> => {
    const { data } = await axios.get(`${BASE}/integration/webhooks/${id}/deliveries`, {
      headers: getHeaders(),
      params: { limit, offset },
    });
    return data.data;
  },

  retryDelivery: async (endpointId: string, deliveryId: string): Promise<{ message: string }> => {
    const { data } = await axios.post(
      `${BASE}/integration/webhooks/${endpointId}/deliveries/${deliveryId}/retry`,
      {},
      { headers: getHeaders() },
    );
    return data.data;
  },

  // Integration configs
  listConfigs: async (): Promise<IntegrationConfig[]> => {
    const { data } = await axios.get(`${BASE}/integration/configs`, { headers: getHeaders() });
    return data.data;
  },

  getConfig: async (type: string): Promise<IntegrationConfig> => {
    const { data } = await axios.get(`${BASE}/integration/configs/${type}`, { headers: getHeaders() });
    return data.data;
  },

  upsertConfig: async (payload: { type: string; name: string; config: Record<string, unknown> }): Promise<IntegrationConfig> => {
    const { data } = await axios.post(`${BASE}/integration/configs`, payload, { headers: getHeaders() });
    return data.data;
  },

  toggleConfig: async (type: string, isActive: boolean): Promise<IntegrationConfig> => {
    const { data } = await axios.patch(`${BASE}/integration/configs/${type}/toggle`, { isActive }, { headers: getHeaders() });
    return data.data;
  },

  // Batch jobs
  listBatchJobs: async (limit = 20, offset = 0): Promise<{ jobs: BatchJob[]; total: number }> => {
    const { data } = await axios.get(`${BASE}/integration/batch-jobs`, {
      headers: getHeaders(),
      params: { limit, offset },
    });
    return data.data;
  },

  getBatchJob: async (id: string): Promise<BatchJob> => {
    const { data } = await axios.get(`${BASE}/integration/batch-jobs/${id}`, { headers: getHeaders() });
    return data.data;
  },

  createBatchJob: async (payload: { type: string; inputKey?: string }): Promise<BatchJob> => {
    const { data } = await axios.post(`${BASE}/integration/batch-jobs`, payload, { headers: getHeaders() });
    return data.data;
  },

  cancelBatchJob: async (id: string): Promise<BatchJob> => {
    const { data } = await axios.post(`${BASE}/integration/batch-jobs/${id}/cancel`, {}, { headers: getHeaders() });
    return data.data;
  },
};
