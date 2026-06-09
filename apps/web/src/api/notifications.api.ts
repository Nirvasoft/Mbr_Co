// ============================================================
// notifications.api.ts — Module 11: Notifications & Communication
// Uses apiClient from auth.api (axios with auto-refresh interceptor)
// ============================================================

import { apiClient } from './auth.api';

// ---- Types ----

export type NotifChannel = 'EMAIL' | 'SMS' | 'PUSH' | 'IN_APP' | 'WHATSAPP';
export type NotifStatus = 'PENDING' | 'SENT' | 'READ' | 'FAILED' | 'CANCELLED';
export type NotificationEvent =
  | 'USER_REGISTERED' | 'USER_MFA_OTP' | 'PASSWORD_RESET'
  | 'MEMBERSHIP_APPLIED' | 'MEMBERSHIP_APPROVED' | 'MEMBERSHIP_REJECTED'
  | 'MEMBERSHIP_EXPIRY_REMINDER' | 'MEMBERSHIP_EXPIRED'
  | 'COO_SUBMITTED' | 'COO_APPROVED' | 'COO_REJECTED' | 'COO_ISSUED'
  | 'COO_REWORK_REQUIRED' | 'PAYMENT_RECEIVED' | 'PAYMENT_FAILED'
  | 'DOCUMENT_REQUIRED' | 'SLA_BREACHED' | 'TASK_ASSIGNED'
  | 'CERTIFICATE_REVOKED' | 'KYC_APPROVED' | 'KYC_REJECTED';

export interface Notification {
  id: string;
  tenantId: string;
  userId?: string;
  orgId?: string;
  channel: NotifChannel;
  event: NotificationEvent;
  recipient: string;
  subject?: string;
  body: string;
  status: NotifStatus;
  attempts: number;
  sentAt?: string;
  readAt?: string;
  failureReason?: string;
  metadata?: Record<string, any>;
  externalId?: string;
  createdAt: string;
}

export interface NotificationTemplate {
  id: string;
  tenantId: string;
  code: string;
  event: NotificationEvent;
  channel: NotifChannel;
  subject?: Record<string, string>;
  bodyHtml?: Record<string, string>;
  bodySms?: Record<string, string>;
  bodyPush?: Record<string, string>;
  isActive: boolean;
  variables: string[];
  createdAt: string;
  updatedAt: string;
}

export interface NotifListResult {
  items: Notification[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

// ---- Notifications API ----

export const notificationsApi = {
  list: (params?: {
    channel?: NotifChannel;
    status?: NotifStatus;
    page?: number;
    limit?: number;
  }): Promise<NotifListResult> => {
    const q = new URLSearchParams();
    if (params?.channel) q.set('channel', params.channel);
    if (params?.status) q.set('status', params.status);
    if (params?.page) q.set('page', String(params.page));
    if (params?.limit) q.set('limit', String(params.limit));
    return apiClient.get<{ data: NotifListResult }>(`/notifications?${q.toString()}`).then(r => r.data.data);
  },

  getUnreadCount: (): Promise<{ count: number }> =>
    apiClient.get<{ data: { count: number } }>(`/notifications/unread-count`).then(r => r.data.data),

  markRead: (id: string): Promise<Notification> =>
    apiClient.post<{ data: Notification }>(`/notifications/${id}/read`).then(r => r.data.data),

  markAllRead: (): Promise<{ updated: number }> =>
    apiClient.post<{ data: { updated: number } }>(`/notifications/read-all`).then(r => r.data.data),
};

// ---- Template API ----

export const notifTemplatesApi = {
  list: (): Promise<NotificationTemplate[]> =>
    apiClient.get<{ data: NotificationTemplate[] }>(`/notifications/templates`).then(r => r.data.data),

  create: (body: Partial<NotificationTemplate>): Promise<NotificationTemplate> =>
    apiClient.post<{ data: NotificationTemplate }>(`/notifications/templates`, body).then(r => r.data.data),

  update: (id: string, body: Partial<NotificationTemplate>): Promise<NotificationTemplate> =>
    apiClient.patch<{ data: NotificationTemplate }>(`/notifications/templates/${id}`, body).then(r => r.data.data),
};
