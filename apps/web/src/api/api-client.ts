/**
 * api-client.ts  — Single fetch wrapper with automatic token refresh.
 *
 * All API modules MUST use `apiFetch` / `apiFetchRaw` from this file
 * instead of calling `fetch()` directly.  This ensures:
 *   1. Bearer token is always fresh from tokenStorage.
 *   2. On 401 the refresh flow runs once, retries the original request,
 *      and updates both tokenStorage AND the Zustand auth store.
 *   3. On unrecoverable 401 the user is redirected to /login.
 */

import { tokenStorage } from './auth.api';

// ─── Singleton refresh state ───────────────────────────────────

let isRefreshing = false;
let pendingQueue: Array<{ resolve: (token: string) => void; reject: (err: unknown) => void }> = [];

function drainQueue(err: unknown, token: string | null) {
  pendingQueue.forEach(p => (err ? p.reject(err) : p.resolve(token!)));
  pendingQueue = [];
}

async function doRefresh(): Promise<string> {
  const refreshToken = tokenStorage.getRefresh();
  if (!refreshToken) throw new Error('No refresh token');

  const res = await fetch('/api/v1/auth/refresh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });

  if (!res.ok) throw new Error('Refresh failed');
  const json = await res.json();
  const newToken: string = json.data?.accessToken;
  if (!newToken) throw new Error('No access token in refresh response');

  // Persist to storage
  tokenStorage.setAccess(newToken);

  // Update Zustand store without creating a circular import — use a
  // dynamic import so this module stays decoupled from the store.
  import('../store/auth.store').then(({ useAuthStore }) => {
    (useAuthStore.getState() as any).setTokens(newToken, refreshToken);
  });

  return newToken;
}

// ─── Core fetch wrapper ────────────────────────────────────────

export async function apiFetch<T = unknown>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const token = tokenStorage.getAccess();
  const headers = new Headers(options.headers as HeadersInit);
  headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const res = await fetch(url, { ...options, headers });

  if (res.status !== 401) {
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      throw new Error((json as any).message ?? `HTTP ${res.status}`);
    }
    const json = await res.json();
    return (json.data ?? json) as T;
  }

  // ── 401: attempt token refresh ────────────────────────────────
  if (isRefreshing) {
    // Queue this request until the ongoing refresh completes
    const newToken = await new Promise<string>((resolve, reject) => {
      pendingQueue.push({ resolve, reject });
    });
    headers.set('Authorization', `Bearer ${newToken}`);
    const retryRes = await fetch(url, { ...options, headers });
    if (!retryRes.ok) {
      const json = await retryRes.json().catch(() => ({}));
      throw new Error((json as any).message ?? `HTTP ${retryRes.status}`);
    }
    const json = await retryRes.json();
    return (json.data ?? json) as T;
  }

  isRefreshing = true;
  let freshToken: string;
  try {
    freshToken = await doRefresh();
    drainQueue(null, freshToken);
  } catch (err) {
    drainQueue(err, null);
    isRefreshing = false;
    tokenStorage.clear();
    import('../store/auth.store').then(({ useAuthStore }) => {
      const s = useAuthStore.getState() as any;
      s.setTokens('', '');           // clear store
    });
    window.location.href = '/login';
    throw err;
  }
  isRefreshing = false;

  // Retry original request with new token
  headers.set('Authorization', `Bearer ${freshToken}`);
  const retryRes = await fetch(url, { ...options, headers });
  if (!retryRes.ok) {
    const json = await retryRes.json().catch(() => ({}));
    throw new Error((json as any).message ?? `HTTP ${retryRes.status}`);
  }
  const json = await retryRes.json();
  return (json.data ?? json) as T;
}

/** Like apiFetch but returns the raw Response (for streaming / blob). */
export async function apiFetchRaw(url: string, options: RequestInit = {}): Promise<Response> {
  const token = tokenStorage.getAccess();
  const headers = new Headers(options.headers as HeadersInit);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return fetch(url, { ...options, headers });
}
