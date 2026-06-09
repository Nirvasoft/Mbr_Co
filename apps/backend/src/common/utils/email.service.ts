import nodemailer from 'nodemailer';
import { config } from '../config/auth.config';
import { logger } from '../utils/logger';

// ---- Transport ----
function createTransport() {
  if (config.isDev) {
    // In dev, log emails to console — no SMTP required
    return nodemailer.createTransport({ jsonTransport: true });
  }
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.mailtrap.io',
    port: parseInt(process.env.SMTP_PORT || '587'),
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

const transporter = createTransport();
const FROM = process.env.SMTP_FROM || '"COO System" <no-reply@coo-system.com>';
const APP_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

// ============================================================
// Email Templates
// ============================================================

export const emailService = {
  async sendPasswordReset(to: string, firstName: string, token: string): Promise<void> {
    const resetUrl = `${APP_URL}/auth/reset-password?token=${token}`;
    const subject = 'Reset your COO System password';
    const html = `
      <div style="font-family:Inter,sans-serif;max-width:520px;margin:0 auto;padding:32px;background:#0f1729;color:#eef0f8;border-radius:16px">
        <h2 style="font-size:24px;font-weight:700;margin-bottom:8px">Reset your password</h2>
        <p style="color:#a0a8c8;margin-bottom:24px">Hi ${firstName}, we received a request to reset your password.</p>
        <a href="${resetUrl}" style="display:inline-block;padding:14px 28px;background:linear-gradient(135deg,#4f72fa,#6a4cff);color:#fff;text-decoration:none;border-radius:10px;font-weight:600;font-size:15px">
          Reset Password
        </a>
        <p style="color:#6b748f;font-size:13px;margin-top:24px">
          This link expires in <strong style="color:#a0a8c8">1 hour</strong>.<br>
          If you didn't request this, you can safely ignore this email.
        </p>
        <p style="color:#6b748f;font-size:12px;margin-top:16px">Or copy this URL: ${resetUrl}</p>
      </div>`;

    if (config.isDev) {
      logger.info(`[DEV EMAIL] Password reset for ${to}\nURL: ${resetUrl}`);
      return;
    }
    await transporter.sendMail({ from: FROM, to, subject, html });
  },

  async sendEmailVerification(to: string, firstName: string, code: string): Promise<void> {
    const subject = 'Verify your email — COO System';
    const html = `
      <div style="font-family:Inter,sans-serif;max-width:520px;margin:0 auto;padding:32px;background:#0f1729;color:#eef0f8;border-radius:16px">
        <h2 style="font-size:24px;font-weight:700;margin-bottom:8px">Verify your email</h2>
        <p style="color:#a0a8c8;margin-bottom:24px">Hi ${firstName}, enter this code to verify your email address:</p>
        <div style="font-size:36px;font-weight:700;letter-spacing:12px;color:#4f72fa;text-align:center;padding:24px;background:rgba(79,114,250,0.08);border-radius:12px;border:1px solid rgba(79,114,250,0.2);font-family:monospace">
          ${code}
        </div>
        <p style="color:#6b748f;font-size:13px;margin-top:24px">This code expires in <strong style="color:#a0a8c8">5 minutes</strong>.</p>
      </div>`;

    if (config.isDev) {
      logger.info(`[DEV EMAIL] Email verification for ${to}: ${code}`);
      return;
    }
    await transporter.sendMail({ from: FROM, to, subject, html });
  },

  async sendOtpEmail(to: string, code: string, purpose: string): Promise<void> {
    const subject = `Your ${purpose === 'LOGIN' ? 'login' : 'verification'} code — COO System`;
    const html = `
      <div style="font-family:Inter,sans-serif;max-width:520px;margin:0 auto;padding:32px;background:#0f1729;color:#eef0f8;border-radius:16px">
        <h2 style="font-size:24px;font-weight:700;margin-bottom:8px">Your one-time code</h2>
        <div style="font-size:40px;font-weight:700;letter-spacing:14px;color:#00d4aa;text-align:center;padding:24px;background:rgba(0,212,170,0.08);border-radius:12px;border:1px solid rgba(0,212,170,0.2);font-family:monospace">
          ${code}
        </div>
        <p style="color:#6b748f;font-size:13px;margin-top:24px">This code expires in <strong style="color:#a0a8c8">5 minutes</strong>. Do not share it with anyone.</p>
      </div>`;

    if (config.isDev) {
      logger.info(`[DEV EMAIL] OTP for ${to} (${purpose}): ${code}`);
      return;
    }
    await transporter.sendMail({ from: FROM, to, subject, html });
  },

  async sendPasswordChangedAlert(to: string, firstName: string, ipAddress: string): Promise<void> {
    const subject = 'Your password was changed — COO System';
    const html = `
      <div style="font-family:Inter,sans-serif;max-width:520px;margin:0 auto;padding:32px;background:#0f1729;color:#eef0f8;border-radius:16px">
        <h2 style="font-size:24px;font-weight:700;margin-bottom:8px">Password changed</h2>
        <p style="color:#a0a8c8">Hi ${firstName}, your password was changed at ${new Date().toUTCString()} from IP <code>${ipAddress}</code>.</p>
        <p style="color:#a0a8c8;margin-top:12px">If this was not you, please contact support immediately and reset your password.</p>
      </div>`;

    if (config.isDev) {
      logger.info(`[DEV EMAIL] Password changed alert for ${to}`);
      return;
    }
    await transporter.sendMail({ from: FROM, to, subject, html });
  },
};
