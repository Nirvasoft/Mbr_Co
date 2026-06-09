import crypto from 'crypto';
import { prisma } from '../../common/prisma/prisma.service';
import { passwordService } from './services/password.service';
import { tokenService } from './services/token.service';
import { sessionService } from './services/session.service';
import { deviceService } from './services/device.service';
import { mfaService } from './services/mfa.service';
import { captchaService } from './services/captcha.service';
import { PASSWORD_POLICY, SESSION_POLICY } from '../../common/config/password-policy';
import { logger } from '../../common/utils/logger';
import { emailService } from '../../common/utils/email.service';
import { checkPerUserLoginLimit, clearPerUserLoginLimit } from '../../common/middleware/rate-limit.middleware';
import { LoginDto, MfaVerifyDto, RefreshTokenDto, ForgotPasswordDto, ResetPasswordDto, ChangePasswordDto } from './dto/auth.dto';
import { OtpPurpose, DeviceType } from '@prisma/client';

// ---- Custom Error ----
export class AuthError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode = 401,
    public data?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

// ---- Helpers ----
const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const secureToken = () => crypto.randomBytes(32).toString('hex'); // 64-char hex

export class AuthService {
  // ============================================================
  // LOGIN
  // ============================================================

  async login(dto: LoginDto, ipAddress: string, userAgent: string, tenantId: string) {
    // 1. Per-user rate limit (10 per 15 min) before any DB query
    const perUserCheck = checkPerUserLoginLimit(dto.email);
    if (!perUserCheck.allowed) {
      const retryAfterSecs = Math.ceil((perUserCheck.retryAfterMs || 0) / 1000);
      throw new AuthError(
        'PER_USER_RATE_LIMIT',
        `Too many login attempts for this account. Try again in ${Math.ceil(retryAfterSecs / 60)} minute(s).`,
        429,
        { retryAfterSeconds: retryAfterSecs },
      );
    }

    // 2. Captcha
    const captchaResult = await captchaService.verify(dto.captchaToken);
    if (!captchaResult.success) {
      throw new AuthError('CAPTCHA_FAILED', captchaResult.error || 'Captcha verification failed.', 400);
    }

    // 3. Find user
    const user = await prisma.user.findUnique({
      where: { tenantId_email: { tenantId, email: dto.email.toLowerCase() } },
      include: { roles: { include: { role: true } } },
    });

    if (!user) {
      // Constant-time delay to prevent timing attacks / user enumeration
      await passwordService.hash('dummy-prevent-timing');
      throw new AuthError('INVALID_CREDENTIALS', 'Invalid email or password.', 401);
    }

    // 3. Account lock check
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const minutesLeft = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
      throw new AuthError('ACCOUNT_LOCKED', `Account locked. Try again in ${minutesLeft} minute(s).`, 423, {
        lockedUntil: user.lockedUntil.toISOString(),
      });
    }

    // 4. Active check
    if (!user.isActive) {
      throw new AuthError('ACCOUNT_INACTIVE', 'Account is inactive. Contact support.', 403);
    }

    // 5. Password verification
    const passwordOk = user.passwordHash
      ? await passwordService.verify(dto.password, user.passwordHash)
      : false;

    if (!passwordOk) {
      const newCount = user.failedLoginCount + 1;
      const updates: Record<string, unknown> = { failedLoginCount: newCount };

      if (newCount >= PASSWORD_POLICY.lockoutAttempts) {
        updates.lockedUntil = new Date(Date.now() + PASSWORD_POLICY.lockoutDurationMinutes * 60 * 1000);
        updates.failedLoginCount = 0;
      }

      await prisma.user.update({ where: { id: user.id }, data: updates as any });

      // §17.1 — audit failed login for compliance report (failedLogins counter)
      await this.audit(tenantId, user.id, 'AUTH_LOGIN_FAILED', ipAddress, userAgent);

      const remaining = Math.max(0, PASSWORD_POLICY.lockoutAttempts - newCount);
      throw new AuthError('INVALID_CREDENTIALS', 'Invalid email or password.', 401, { remainingAttempts: remaining });
    }

    // 6. Reset failed count
    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date(), lastLoginIp: ipAddress },
    });

    // 7. mustChangePassword check — force change before anything else
    if (user.mustChangePassword) {
      throw new AuthError(
        'MUST_CHANGE_PASSWORD',
        'You must change your password before logging in.',
        403,
        { mustChangePassword: true },
      );
    }

    // 8. Password expiry check (90-day max age)
    if (user.passwordChangedAt) {
      const ageMs = Date.now() - user.passwordChangedAt.getTime();
      const ageDays = ageMs / (1000 * 60 * 60 * 24);
      if (ageDays > PASSWORD_POLICY.maxAgeDays) {
        throw new AuthError(
          'PASSWORD_EXPIRED',
          `Your password expired ${Math.floor(ageDays - PASSWORD_POLICY.maxAgeDays)} day(s) ago. Please reset it.`,
          403,
          { passwordExpired: true },
        );
      }
    }

    // 9. Device management
    const uaInfo = deviceService.parseUserAgent(userAgent);
    let device = null;
    if (dto.deviceFingerprint) {
      const result = await deviceService.upsertDevice(user.id, {
        fingerprint: dto.deviceFingerprint,
        type: uaInfo.type,
        osName: uaInfo.osName,
        browserName: uaInfo.browserName,
        ipAddress,
      });
      device = result.device;
    }

    const roles = user.roles.map((ur) => ur.role.code);

    // 10. MFA check
    if (user.mfaEnabled) {
      const mfaToken = tokenService.signMfaToken(user.id, tenantId, user.mfaMethod);

      let maskedPhone: string | undefined;
      if (user.mfaMethod === 'SMS' && user.phone) {
        maskedPhone = user.phone.replace(/(\+\d{2,4})\d+(\d{4})/, '$1****$2');
        const { code } = await mfaService.issueOtp(user.id, OtpPurpose.LOGIN, ipAddress);
        await mfaService.sendSmsOtp(user.phone, code);
      } else if (user.mfaMethod === 'EMAIL') {
        const { code } = await mfaService.issueOtp(user.id, OtpPurpose.LOGIN, ipAddress);
        await emailService.sendOtpEmail(user.email, code, 'LOGIN');
      }

      return {
        status: 'mfa_required',
        data: { mfaToken, mfaMethod: user.mfaMethod, maskedPhone, expiresIn: 300 },
      };
    }

    // 11. Issue session
    const { accessToken, refreshToken, expiresIn } = await sessionService.createSession({
      userId: user.id,
      tenantId,
      ipAddress,
      userAgent,
      deviceId: device?.id,
      rememberDevice: dto.rememberDevice,
      roles,
    });

    await this.audit(tenantId, user.id, 'AUTH_LOGIN', ipAddress, userAgent);

    // Clear per-user rate limit counter on successful login
    clearPerUserLoginLimit(dto.email);

    return {
      status: 'success',
      data: {
        accessToken,
        refreshToken,
        expiresIn,
        tokenType: 'Bearer',
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          displayName: user.displayName,
          avatarUrl: user.avatarUrl,
          mfaEnabled: user.mfaEnabled,
          roles,
        },
      },
    };
  }

  // ============================================================
  // MFA VERIFY
  // ============================================================

  async verifyMfa(dto: MfaVerifyDto, ipAddress: string, userAgent: string) {
    let payload: any;
    try {
      payload = tokenService.verifyMfaToken(dto.mfaToken);
    } catch {
      throw new AuthError('INVALID_MFA_TOKEN', 'Invalid or expired MFA token.', 401);
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: { roles: { include: { role: true } } },
    });
    if (!user) throw new AuthError('USER_NOT_FOUND', 'User not found.', 404);

    let verified = false;
    if (user.mfaMethod === 'TOTP' && user.mfaSecret) {
      verified = mfaService.verifyTotp(user.mfaSecret, dto.code);
      if (!verified) {
        throw new AuthError('INVALID_MFA_CODE', 'Invalid TOTP code.', 401);
      }
    } else {
      const result = await mfaService.verifyOtp(user.id, dto.code, OtpPurpose.LOGIN);
      if (!result.valid) {
        throw new AuthError('INVALID_MFA_CODE', result.error || 'Invalid MFA code.', 401, {
          attemptsLeft: result.attemptsLeft,
        });
      }
    }

    // Device trust
    let deviceId: string | undefined;
    if (dto.deviceFingerprint) {
      const uaInfo = deviceService.parseUserAgent(userAgent);
      const { device } = await deviceService.upsertDevice(user.id, {
        fingerprint: dto.deviceFingerprint,
        type: uaInfo.type,
        osName: uaInfo.osName,
        browserName: uaInfo.browserName,
        ipAddress,
      });
      deviceId = device.id;
      if (dto.trustDevice) await deviceService.trustDevice(device.id);
    }

    const roles = user.roles.map((ur) => ur.role.code);
    const { accessToken, refreshToken, expiresIn } = await sessionService.createSession({
      userId: user.id,
      tenantId: payload.tid,
      ipAddress,
      userAgent,
      deviceId,
      roles,
    });

    await this.audit(payload.tid, user.id, 'AUTH_MFA_VERIFY', ipAddress, userAgent);

    return { status: 'success', data: { accessToken, refreshToken, expiresIn, tokenType: 'Bearer' } };
  }

  // ============================================================
  // REFRESH TOKEN
  // ============================================================

  async refreshToken(dto: RefreshTokenDto, ipAddress: string) {
    const hash = tokenService.hashToken(dto.refreshToken);
    const session = await sessionService.findSessionByRefreshHash(hash);

    if (!session || !session.isActive) {
      throw new AuthError('INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired.', 401);
    }
    if (session.refreshExpiresAt && session.refreshExpiresAt < new Date()) {
      await sessionService.revokeSession(session.id, 'EXPIRED');
      throw new AuthError('REFRESH_TOKEN_EXPIRED', 'Session expired. Please log in again.', 401);
    }

    const user = session.user;
    const roles = user.roles.map((ur) => ur.role.code);

    const accessToken = tokenService.signAccessToken({ sub: user.id, tid: session.tenantId, roles, sid: session.id });
    const accessTokenHash = tokenService.hashToken(accessToken);

    await prisma.userSession.update({
      where: { id: session.id },
      data: { tokenHash: accessTokenHash, lastActivityAt: new Date() },
    });

    return { status: 'success', data: { accessToken, expiresIn: SESSION_POLICY.accessTokenTtlSeconds, tokenType: 'Bearer' } };
  }

  // ============================================================
  // LOGOUT
  // ============================================================

  async logout(sessionId: string, userId: string, allDevices: boolean, ipAddress: string, userAgent: string) {
    const session = await prisma.userSession.findUnique({ where: { id: sessionId } });

    if (allDevices) {
      await sessionService.revokeAllUserSessions(userId, 'LOGOUT_ALL');
    } else {
      await sessionService.revokeSession(sessionId, 'MANUAL_LOGOUT');
    }

    await this.audit(session?.tenantId || '', userId, allDevices ? 'AUTH_LOGOUT_ALL' : 'AUTH_LOGOUT', ipAddress, userAgent);
    return { status: 'success', message: 'Logged out successfully.' };
  }

  // ============================================================
  // FORGOT PASSWORD
  // ============================================================

  async forgotPassword(dto: ForgotPasswordDto, tenantId: string, ipAddress: string) {
    // Always return success to prevent email enumeration
    const user = await prisma.user.findUnique({
      where: { tenantId_email: { tenantId, email: dto.email.toLowerCase() } },
    });

    if (user && user.isActive) {
      const rawToken = secureToken();
      const tokenHash = sha256(rawToken);
      const expiry = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

      await prisma.user.update({
        where: { id: user.id },
        data: { passwordResetToken: tokenHash, passwordResetExpiry: expiry },
      });

      await emailService.sendPasswordReset(user.email, user.firstName, rawToken);
      await this.audit(tenantId, user.id, 'AUTH_PASSWORD_RESET_REQUEST', ipAddress, '');
      logger.info(`Password reset requested for ${user.email}`);
    }

    return { status: 'success', message: 'If that email is registered, a reset link has been sent.' };
  }

  // ============================================================
  // RESET PASSWORD (from email link)
  // ============================================================

  async resetPassword(dto: ResetPasswordDto, ipAddress: string) {
    const tokenHash = sha256(dto.token);

    const user = await prisma.user.findFirst({
      where: {
        passwordResetToken: tokenHash,
        passwordResetExpiry: { gt: new Date() },
        isActive: true,
      },
    });

    if (!user) {
      throw new AuthError('INVALID_RESET_TOKEN', 'Reset link is invalid or has expired.', 400);
    }

    // Validate new password
    const policyResult = passwordService.validate(dto.newPassword, {
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
    });
    if (!policyResult.valid) {
      throw new AuthError('PASSWORD_POLICY_VIOLATION', policyResult.errors[0], 400, { errors: policyResult.errors });
    }

    // Check history
    const inHistory = await passwordService.isPasswordInHistory(user.id, dto.newPassword);
    if (inHistory) {
      throw new AuthError('PASSWORD_HISTORY_VIOLATION', `Cannot reuse your last ${PASSWORD_POLICY.historyCount} passwords.`, 400);
    }

    const newHash = await passwordService.hash(dto.newPassword);

    await prisma.$transaction([
      // Update password + clear reset token
      prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash: newHash,
          passwordChangedAt: new Date(),
          mustChangePassword: false,
          passwordResetToken: null,
          passwordResetExpiry: null,
          failedLoginCount: 0,
          lockedUntil: null,
        },
      }),
      // Add to history
      prisma.passwordHistory.create({ data: { userId: user.id, passwordHash: newHash } }),
      // Revoke all sessions for security
      prisma.userSession.updateMany({
        where: { userId: user.id, isActive: true },
        data: { isActive: false, revokedAt: new Date(), revokedReason: 'PASSWORD_RESET' },
      }),
    ]);

    // Prune old history
    await passwordService.pruneHistory(user.id);

    await emailService.sendPasswordChangedAlert(user.email, user.firstName, ipAddress);
    await this.audit('', user.id, 'AUTH_PASSWORD_RESET', ipAddress, '');

    return { status: 'success', message: 'Password reset successfully. Please log in with your new password.' };
  }

  // ============================================================
  // CHANGE PASSWORD (authenticated)
  // ============================================================

  async changePassword(
    dto: ChangePasswordDto,
    userId: string,
    sessionId: string,
    tenantId: string,
    ipAddress: string,
    userAgent: string,
  ) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AuthError('USER_NOT_FOUND', 'User not found.', 404);

    // Verify current password
    const currentOk = user.passwordHash
      ? await passwordService.verify(dto.currentPassword, user.passwordHash)
      : false;
    if (!currentOk) {
      throw new AuthError('INVALID_CREDENTIALS', 'Current password is incorrect.', 401);
    }

    // Min age (1 day)
    if (user.passwordChangedAt) {
      const ageMs = Date.now() - user.passwordChangedAt.getTime();
      const ageDays = ageMs / (1000 * 60 * 60 * 24);
      if (ageDays < PASSWORD_POLICY.minAgeDays) {
        throw new AuthError(
          'PASSWORD_TOO_RECENT',
          `You must wait at least ${PASSWORD_POLICY.minAgeDays} day(s) between password changes.`,
          400,
        );
      }
    }

    // Policy validation
    const policyResult = passwordService.validate(dto.newPassword, {
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
    });
    if (!policyResult.valid) {
      throw new AuthError('PASSWORD_POLICY_VIOLATION', policyResult.errors[0], 400, { errors: policyResult.errors });
    }

    // History check
    const inHistory = await passwordService.isPasswordInHistory(user.id, dto.newPassword);
    if (inHistory) {
      throw new AuthError('PASSWORD_HISTORY_VIOLATION', `Cannot reuse your last ${PASSWORD_POLICY.historyCount} passwords.`, 400);
    }

    const newHash = await passwordService.hash(dto.newPassword);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash: newHash,
          passwordChangedAt: new Date(),
          mustChangePassword: false,
        },
      }),
      prisma.passwordHistory.create({ data: { userId: user.id, passwordHash: newHash } }),
      // Revoke all OTHER sessions (keep current)
      prisma.userSession.updateMany({
        where: { userId: user.id, isActive: true, id: { not: sessionId } },
        data: { isActive: false, revokedAt: new Date(), revokedReason: 'PASSWORD_CHANGED' },
      }),
    ]);

    await passwordService.pruneHistory(user.id);
    await emailService.sendPasswordChangedAlert(user.email, user.firstName, ipAddress);
    await this.audit(tenantId, user.id, 'AUTH_PASSWORD_CHANGE', ipAddress, userAgent);

    return { status: 'success', message: 'Password changed successfully.' };
  }

  // ============================================================
  // MFA ENROLL — TOTP
  // ============================================================

  async enrollMfaTotp(userId: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AuthError('USER_NOT_FOUND', 'User not found.', 404);
    if (user.mfaEnabled) {
      throw new AuthError('MFA_ALREADY_ENABLED', 'MFA is already enabled. Disable it first.', 409);
    }

    const secret = mfaService.generateTotpSecret();
    const uri = mfaService.generateTotpUri(user.email, secret);
    const qrCodeDataUrl = await mfaService.generateQrCodeDataUrl(uri);

    // Save pending secret (not yet active — user must verify first)
    await prisma.user.update({
      where: { id: userId },
      data: { mfaSecret: secret, mfaMethod: 'TOTP' },
    });

    return {
      status: 'success',
      data: { secret, uri, qrCodeDataUrl, message: 'Scan the QR code and verify with a TOTP code to activate.' },
    };
  }

  async confirmMfaTotp(userId: string, code: string, tenantId: string, ipAddress: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.mfaSecret) {
      throw new AuthError('MFA_NOT_INITIATED', 'Start enrollment first.', 400);
    }
    if (user.mfaEnabled) {
      throw new AuthError('MFA_ALREADY_ENABLED', 'MFA is already active.', 409);
    }

    const valid = mfaService.verifyTotp(user.mfaSecret, code);
    if (!valid) {
      throw new AuthError('INVALID_MFA_CODE', 'Invalid TOTP code. Please try again.', 401);
    }

    await prisma.user.update({
      where: { id: userId },
      data: { mfaEnabled: true },
    });

    await this.audit(tenantId, userId, 'AUTH_MFA_ENROLL', ipAddress, '');
    return { status: 'success', message: 'MFA enabled successfully.' };
  }

  async disableMfa(userId: string, currentPassword: string, tenantId: string, ipAddress: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AuthError('USER_NOT_FOUND', 'User not found.', 404);
    if (!user.mfaEnabled) throw new AuthError('MFA_NOT_ENABLED', 'MFA is not enabled.', 400);

    // Require password confirmation
    const ok = user.passwordHash ? await passwordService.verify(currentPassword, user.passwordHash) : false;
    if (!ok) throw new AuthError('INVALID_CREDENTIALS', 'Password is incorrect.', 401);

    await prisma.user.update({
      where: { id: userId },
      data: { mfaEnabled: false, mfaSecret: null },
    });

    await this.audit(tenantId, userId, 'AUTH_MFA_DISABLE', ipAddress, '');
    return { status: 'success', message: 'MFA disabled successfully.' };
  }

  // ============================================================
  // MFA RESEND OTP
  // ============================================================

  async resendOtp(mfaTokenJwt: string, ipAddress: string) {
    let payload: any;
    try {
      payload = tokenService.verifyMfaToken(mfaTokenJwt);
    } catch {
      throw new AuthError('INVALID_MFA_TOKEN', 'Invalid or expired MFA token.', 401);
    }

    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) throw new AuthError('USER_NOT_FOUND', 'User not found.', 404);

    if (user.mfaMethod === 'TOTP') {
      throw new AuthError('TOTP_NO_RESEND', 'TOTP codes cannot be resent — use your authenticator app.', 400);
    }

    const { code } = await mfaService.issueOtp(user.id, OtpPurpose.LOGIN, ipAddress);

    if (user.mfaMethod === 'SMS' && user.phone) {
      await mfaService.sendSmsOtp(user.phone, code);
    } else {
      await emailService.sendOtpEmail(user.email, code, 'LOGIN');
    }

    return { status: 'success', message: 'Code resent.' };
  }

  // ============================================================
  // SSO (stubs)
  // ============================================================

  async getSsoProviders(_tenantId: string) {
    return {
      providers: [
        { id: 'google', name: 'Google', iconUrl: '/icons/google.svg', enabled: false },
        { id: 'microsoft', name: 'Microsoft Entra', iconUrl: '/icons/microsoft.svg', enabled: false },
      ],
    };
  }

  // ============================================================
  // AUDIT
  // ============================================================

  private async audit(tenantId: string, userId: string, action: string, ipAddress: string, userAgent: string) {
    try {
      if (!tenantId) return; // skip if no tenant context
      await prisma.auditLog.create({
        data: { tenantId, userId, action, ipAddress, userAgent },
      });
    } catch (e) {
      logger.error('Audit log failed', { action, userId, error: e });
    }
  }
}

export const authService = new AuthService();
