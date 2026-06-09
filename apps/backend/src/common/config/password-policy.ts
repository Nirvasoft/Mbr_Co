export const PASSWORD_POLICY = {
  minLength: 12,
  maxLength: 128,
  requireUppercase: true,
  requireLowercase: true,
  requireNumbers: true,
  requireSpecialChars: true,
  specialChars: '!@#$%^&*()_+-=[]{}|;:,.<>?',
  preventCommonPasswords: true,
  preventPersonalInfo: true,
  historyCount: 12,
  maxAgeDays: 90,
  minAgeDays: 1,
  lockoutAttempts: 5,
  lockoutDurationMinutes: 30,
} as const;

export const SESSION_POLICY = {
  accessTokenTtlSeconds: 15 * 60,        // 15 minutes
  refreshTokenTtlDays: 7,
  refreshTokenRememberDays: 30,
  maxConcurrentSessions: 5,
  idleTimeoutSeconds: 30 * 60,           // 30 minutes
  absoluteTimeoutSeconds: 8 * 60 * 60,   // 8 hours
} as const;

export const MFA_POLICY = {
  totpWindowSteps: 1,                     // ±1 step (30s each)
  otpDigits: 6,
  otpTtlSeconds: 300,
  maxOtpAttempts: 3,
  otpRateLimitRequests: 3,
  otpRateLimitWindowSeconds: 600,
} as const;

export const RATE_LIMITS = {
  login: { points: 5, duration: 300 },
  loginPerUser: { points: 10, duration: 900 },
  otpSend: { points: 3, duration: 600 },
  passwordReset: { points: 3, duration: 3600 },
  apiKey: { points: 1000, duration: 60 },
} as const;

// Common passwords blocklist (abbreviated — extend in production)
export const COMMON_PASSWORDS = new Set([
  'password123!', 'Password1!', 'Passw0rd!', 'Admin1234!',
  'Welcome1!', 'Qwerty123!', 'Letmein1!', 'Changeme1!',
]);
