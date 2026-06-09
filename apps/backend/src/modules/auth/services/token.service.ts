import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { config } from '../../../common/config/auth.config';
import { SESSION_POLICY } from '../../../common/config/password-policy';

export interface AccessTokenPayload {
  sub: string;       // userId
  tid: string;       // tenantId
  roles: string[];
  sid: string;       // sessionId
  type: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  tid: string;
  sid: string;
  type: 'refresh';
}

export interface MfaTokenPayload {
  sub: string;
  tid: string;
  purpose: 'mfa_challenge';
  method: string;
  exp: number;
}

export class TokenService {
  // ---- Access Token ----

  signAccessToken(payload: Omit<AccessTokenPayload, 'type'>): string {
    return jwt.sign({ ...payload, type: 'access' }, config.jwt.accessSecret, {
      expiresIn: config.jwt.accessExpiresIn,
    } as jwt.SignOptions);
  }

  verifyAccessToken(token: string): AccessTokenPayload {
    const decoded = jwt.verify(token, config.jwt.accessSecret) as AccessTokenPayload;
    if (decoded.type !== 'access') throw new Error('Invalid token type');
    return decoded;
  }

  // ---- Refresh Token ----

  generateRefreshToken(): string {
    return crypto.randomBytes(48).toString('base64url');
  }

  hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  signRefreshToken(payload: Omit<RefreshTokenPayload, 'type'>, rememberDevice = false): string {
    const expiresIn = rememberDevice
      ? config.jwt.refreshRememberExpiresIn
      : config.jwt.refreshExpiresIn;
    return jwt.sign({ ...payload, type: 'refresh' }, config.jwt.refreshSecret, {
      expiresIn,
    } as jwt.SignOptions);
  }

  verifyRefreshToken(token: string): RefreshTokenPayload {
    const decoded = jwt.verify(token, config.jwt.refreshSecret) as RefreshTokenPayload;
    if (decoded.type !== 'refresh') throw new Error('Invalid token type');
    return decoded;
  }

  // ---- MFA Temporary Token ----

  signMfaToken(userId: string, tenantId: string, method: string): string {
    return jwt.sign(
      { sub: userId, tid: tenantId, purpose: 'mfa_challenge', method },
      config.jwt.accessSecret,
      { expiresIn: '5m' } as jwt.SignOptions,
    );
  }

  verifyMfaToken(token: string): MfaTokenPayload {
    const decoded = jwt.verify(token, config.jwt.accessSecret) as MfaTokenPayload;
    if ((decoded as any).purpose !== 'mfa_challenge') throw new Error('Invalid MFA token');
    return decoded;
  }

  // ---- Expiry helpers ----

  getRefreshExpiry(rememberDevice = false): Date {
    const days = rememberDevice
      ? SESSION_POLICY.refreshTokenRememberDays
      : SESSION_POLICY.refreshTokenTtlDays;
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d;
  }

  getAccessExpiry(): Date {
    const d = new Date();
    d.setSeconds(d.getSeconds() + SESSION_POLICY.accessTokenTtlSeconds);
    return d;
  }
}

export const tokenService = new TokenService();
