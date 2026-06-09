// ============================================================
// Auth Types — COO Issuance System
// ============================================================

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  displayName?: string;
  avatarUrl?: string;
  mfaEnabled: boolean;
  mfaMethod?: MfaMethod;
  isEmailVerified: boolean;
  roles: string[];
}

export type MfaMethod = 'TOTP' | 'SMS' | 'EMAIL' | 'WEBAUTHN';

export interface LoginCredentials {
  email: string;
  password: string;
  captchaToken?: string;
  deviceFingerprint?: string;
  rememberDevice?: boolean;
}

export interface LoginResponse {
  status: 'success' | 'mfa_required';
  data: LoginSuccessData | MfaRequiredData;
}

export interface LoginSuccessData {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  tokenType: string;
  user: User;
}

export interface MfaRequiredData {
  mfaToken: string;
  mfaMethod: MfaMethod;
  maskedPhone?: string;
  expiresIn: number;
}

export interface MfaVerifyCredentials {
  mfaToken: string;
  code: string;
  deviceFingerprint?: string;
  trustDevice?: boolean;
}

export interface RefreshResponse {
  status: 'success';
  data: {
    accessToken: string;
    expiresIn: number;
    tokenType: string;
  };
}

export interface UserDevice {
  id: string;
  deviceFingerprint: string;
  deviceName?: string;
  deviceType: 'DESKTOP' | 'MOBILE' | 'TABLET' | 'API';
  osName?: string;
  browserName?: string;
  isTrusted: boolean;
  lastSeenAt: string;
  createdAt: string;
}

export interface UserSession {
  id: string;
  ipAddress: string;
  userAgent?: string;
  isActive: boolean;
  createdAt: string;
  lastActivityAt: string;
  device?: UserDevice;
}

export interface SsoProvider {
  id: string;
  name: string;
  iconUrl: string;
  enabled: boolean;
}

export interface ApiError {
  status: 'error';
  code: string;
  message: string;
  data?: Record<string, unknown>;
  errors?: Record<string, string[]>;
}

export interface PasswordStrength {
  score: number; // 0-100
  label: 'Very Weak' | 'Weak' | 'Fair' | 'Strong' | 'Very Strong';
  color: string;
}
