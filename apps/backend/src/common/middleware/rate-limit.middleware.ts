import { Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { RATE_LIMITS } from '../config/password-policy';

// ============================================================
// IP-based rate limiters
// ============================================================

/** 5 login attempts per 5 minutes per IP */
export const loginRateLimiter = rateLimit({
  windowMs: RATE_LIMITS.login.duration * 1000,
  max: RATE_LIMITS.login.points,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 'error',
    code: 'RATE_LIMIT_EXCEEDED',
    message: 'Too many login attempts. Please try again later.',
  },
  keyGenerator: (req) => req.ip || 'unknown',
});

/** 3 OTP send attempts per 10 minutes per IP */
export const otpSendRateLimiter = rateLimit({
  windowMs: RATE_LIMITS.otpSend.duration * 1000,
  max: RATE_LIMITS.otpSend.points,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 'error',
    code: 'RATE_LIMIT_EXCEEDED',
    message: 'Too many OTP requests. Please wait before requesting again.',
  },
});

/** 3 password reset attempts per hour */
export const passwordResetRateLimiter = rateLimit({
  windowMs: RATE_LIMITS.passwordReset.duration * 1000,
  max: RATE_LIMITS.passwordReset.points,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 'error',
    code: 'RATE_LIMIT_EXCEEDED',
    message: 'Too many password reset requests.',
  },
});

/** General API key rate limiter: 1000 req/min */
export const apiKeyRateLimiter = rateLimit({
  windowMs: RATE_LIMITS.apiKey.duration * 1000,
  max: RATE_LIMITS.apiKey.points,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req as any).apiKeyId || req.ip || 'unknown',
});

// ============================================================
// Per-user login rate limiter (in-memory)
// Spec: 10 attempts per 15 minutes per user (email)
// ============================================================

interface UserRateBucket {
  count: number;
  resetAt: number; // epoch ms
}

const perUserStore = new Map<string, UserRateBucket>();
const PER_USER_MAX       = RATE_LIMITS.loginPerUser.points;  // 10
const PER_USER_WINDOW_MS = RATE_LIMITS.loginPerUser.duration * 1000; // 15 min

// Prune expired entries every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of perUserStore.entries()) {
    if (bucket.resetAt <= now) perUserStore.delete(key);
  }
}, 5 * 60 * 1000);

/**
 * Check + increment per-user login rate limit.
 * Returns { allowed: true } or { allowed: false, retryAfterMs }
 */
export function checkPerUserLoginLimit(email: string): { allowed: boolean; retryAfterMs?: number } {
  const key = `login:${email.toLowerCase()}`;
  const now = Date.now();
  let bucket = perUserStore.get(key);

  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 1, resetAt: now + PER_USER_WINDOW_MS };
    perUserStore.set(key, bucket);
    return { allowed: true };
  }

  bucket.count++;
  if (bucket.count > PER_USER_MAX) {
    return { allowed: false, retryAfterMs: bucket.resetAt - now };
  }
  return { allowed: true };
}

/** Clear per-user limit on successful login (optional — prevents lockout after success) */
export function clearPerUserLoginLimit(email: string): void {
  perUserStore.delete(`login:${email.toLowerCase()}`);
}

