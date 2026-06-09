import bcrypt from 'bcryptjs';
import { prisma } from '../../../common/prisma/prisma.service';
import {
  PASSWORD_POLICY,
  COMMON_PASSWORDS,
} from '../../../common/config/password-policy';

const SALT_ROUNDS = 12;

export class PasswordService {
  // ---- Hashing ----

  async hash(plaintext: string): Promise<string> {
    return bcrypt.hash(plaintext, SALT_ROUNDS);
  }

  async verify(plaintext: string, hash: string): Promise<boolean> {
    return bcrypt.compare(plaintext, hash);
  }

  // ---- Policy Validation ----

  validate(
    password: string,
    context?: { email?: string; firstName?: string; lastName?: string },
  ): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (password.length < PASSWORD_POLICY.minLength) {
      errors.push(`Password must be at least ${PASSWORD_POLICY.minLength} characters.`);
    }
    if (password.length > PASSWORD_POLICY.maxLength) {
      errors.push(`Password must be no more than ${PASSWORD_POLICY.maxLength} characters.`);
    }
    if (PASSWORD_POLICY.requireUppercase && !/[A-Z]/.test(password)) {
      errors.push('Password must contain at least one uppercase letter.');
    }
    if (PASSWORD_POLICY.requireLowercase && !/[a-z]/.test(password)) {
      errors.push('Password must contain at least one lowercase letter.');
    }
    if (PASSWORD_POLICY.requireNumbers && !/\d/.test(password)) {
      errors.push('Password must contain at least one number.');
    }
    if (
      PASSWORD_POLICY.requireSpecialChars &&
      !new RegExp(`[${escapeRegex(PASSWORD_POLICY.specialChars)}]`).test(password)
    ) {
      errors.push('Password must contain at least one special character.');
    }

    if (PASSWORD_POLICY.preventCommonPasswords && COMMON_PASSWORDS.has(password)) {
      errors.push('Password is too common. Please choose a different password.');
    }

    if (PASSWORD_POLICY.preventPersonalInfo && context) {
      const lower = password.toLowerCase();
      if (context.email && lower.includes(context.email.split('@')[0].toLowerCase())) {
        errors.push('Password must not contain your email address.');
      }
      if (context.firstName && lower.includes(context.firstName.toLowerCase())) {
        errors.push('Password must not contain your first name.');
      }
      if (context.lastName && lower.includes(context.lastName.toLowerCase())) {
        errors.push('Password must not contain your last name.');
      }
    }

    return { valid: errors.length === 0, errors };
  }

  // ---- History Check ----

  async isPasswordInHistory(userId: string, plaintext: string): Promise<boolean> {
    const history = await prisma.passwordHistory.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: PASSWORD_POLICY.historyCount,
    });

    for (const record of history) {
      if (await bcrypt.compare(plaintext, record.passwordHash)) {
        return true;
      }
    }
    return false;
  }

  async addToHistory(userId: string, passwordHash: string): Promise<void> {
    await prisma.passwordHistory.create({ data: { userId, passwordHash } });
    await this.pruneHistory(userId);
  }

  async pruneHistory(userId: string): Promise<void> {
    const allHistory = await prisma.passwordHistory.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    if (allHistory.length > PASSWORD_POLICY.historyCount) {
      const toDelete = allHistory.slice(PASSWORD_POLICY.historyCount);
      await prisma.passwordHistory.deleteMany({
        where: { id: { in: toDelete.map((h) => h.id) } },
      });
    }
  }

  // ---- Strength score (0-100) for UI ----

  getStrengthScore(password: string): number {
    let score = 0;
    if (password.length >= 12) score += 20;
    if (password.length >= 16) score += 10;
    if (/[A-Z]/.test(password)) score += 15;
    if (/[a-z]/.test(password)) score += 15;
    if (/\d/.test(password)) score += 15;
    if (/[^A-Za-z\d]/.test(password)) score += 20;
    if (password.length >= 20) score += 5;
    return Math.min(score, 100);
  }
}

function escapeRegex(str: string): string {
  return str.replace(/[-[\]/{}()*+?.\\^$|]/g, '\\$&');
}

export const passwordService = new PasswordService();
