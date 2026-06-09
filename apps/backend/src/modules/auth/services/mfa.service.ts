import { authenticator } from 'otplib';
import crypto from 'crypto';
import { prisma } from '../../../common/prisma/prisma.service';
import { OtpPurpose, OtpType } from '@prisma/client';
import { MFA_POLICY } from '../../../common/config/password-policy';
import { config } from '../../../common/config/auth.config';
import { logger } from '../../../common/utils/logger';

export class MfaService {
  // ============================================================
  // TOTP (RFC 6238 — Time-based OTP via speakeasy/otplib)
  // ============================================================

  generateTotpSecret(): string {
    return authenticator.generateSecret(32);
  }

  generateTotpUri(email: string, secret: string): string {
    return authenticator.keyuri(email, config.totp.issuer, secret);
  }

  verifyTotp(secret: string, token: string): boolean {
    authenticator.options = { window: MFA_POLICY.totpWindowSteps };
    return authenticator.verify({ token, secret });
  }

  // ============================================================
  // SMS / Email OTP
  // ============================================================

  private generateOtpCode(digits = MFA_POLICY.otpDigits): string {
    const max = Math.pow(10, digits);
    const code = crypto.randomInt(0, max).toString().padStart(digits, '0');
    return code;
  }

  async issueOtp(
    userId: string,
    purpose: OtpPurpose,
    ipAddress?: string,
  ): Promise<{ code: string; expiresAt: Date }> {
    // Invalidate existing OTPs for same user+purpose
    await prisma.mfaToken.updateMany({
      where: { userId, purpose, isUsed: false },
      data: { isUsed: true, usedAt: new Date() },
    });

    const code = this.generateOtpCode();
    const expiresAt = new Date(Date.now() + MFA_POLICY.otpTtlSeconds * 1000);

    await prisma.mfaToken.create({
      data: {
        userId,
        code,
        type: OtpType.NUMERIC,
        purpose,
        isUsed: false,
        expiresAt,
        ipAddress,
      },
    });

    return { code, expiresAt };
  }

  async verifyOtp(
    userId: string,
    code: string,
    purpose: OtpPurpose,
  ): Promise<{ valid: boolean; error?: string; attemptsLeft?: number }> {
    // Check if there's a valid unexpired token for this user+purpose
    const latestToken = await prisma.mfaToken.findFirst({
      where: { userId, purpose, isUsed: false, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });

    if (!latestToken) {
      return { valid: false, error: 'OTP code has expired. Please request a new code.' };
    }

    // Check lockout
    if (latestToken.lockedAt) {
      return { valid: false, error: 'Too many failed attempts. Please request a new code.' };
    }

    // Validate code
    if (latestToken.code !== code) {
      const newAttempts = latestToken.failedAttempts + 1;
      const maxAttempts = MFA_POLICY.maxOtpAttempts ?? 3;
      const shouldLock = newAttempts >= maxAttempts;

      await prisma.mfaToken.update({
        where: { id: latestToken.id },
        data: {
          failedAttempts: newAttempts,
          lockedAt: shouldLock ? new Date() : undefined,
          // Also mark as used when locked to prevent further attempts
          isUsed: shouldLock ? true : false,
        },
      });

      const attemptsLeft = Math.max(0, maxAttempts - newAttempts);
      if (shouldLock) {
        return { valid: false, error: 'Too many failed attempts. Please request a new code.', attemptsLeft: 0 };
      }
      return { valid: false, error: 'Invalid OTP code.', attemptsLeft };
    }

    // Mark as used
    await prisma.mfaToken.update({
      where: { id: latestToken.id },
      data: { isUsed: true, usedAt: new Date() },
    });

    return { valid: true };
  }


  // ============================================================
  // SMS delivery (Twilio stub — returns code for dev logging)
  // ============================================================

  async sendSmsOtp(phone: string, code: string): Promise<void> {
    if (config.isDev || !config.twilio.accountSid) {
      logger.info(`[DEV] SMS OTP for ${phone}: ${code}`);
      return;
    }

    // Production: wire Twilio here
    logger.warn('Twilio not configured — SMS not sent');
  }

  // ============================================================
  // Email OTP delivery
  // ============================================================

  async sendEmailOtp(email: string, code: string, purpose: OtpPurpose): Promise<void> {
    if (config.isDev) {
      logger.info(`[DEV] Email OTP for ${email} (${purpose}): ${code}`);
      return;
    }
    // Production: use nodemailer / Sendgrid here
    logger.warn('Email not configured — OTP not sent');
  }

  // ============================================================
  // QR Code generation for TOTP enrollment
  // ============================================================

  async generateQrCodeDataUrl(uri: string): Promise<string> {
    const QRCode = await import('qrcode');
    return QRCode.toDataURL(uri);
  }
}

export const mfaService = new MfaService();
