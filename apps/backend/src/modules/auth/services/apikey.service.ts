import crypto from 'crypto';
import { prisma } from '../../../common/prisma/prisma.service';
import { logger } from '../../../common/utils/logger';

// ============================================================
// API Key format:  coo_<6-char prefix>_<40-char secret>
//   e.g. coo_a3f91b_d8e2f0c4b1a9e7d3c5b2a4f6e8d0c2b4a6e8d0c2
// The secret part is stored as SHA-256 hash in DB.
// ============================================================

const PREFIX_LEN = 6;
const SECRET_LEN = 40;
const KEY_PREFIX = 'coo_';

const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

export class ApiKeyService {

  /** Generate a new raw API key — returned ONCE to the user, never stored plain */
  generateRawKey(): { raw: string; prefix: string; hash: string } {
    const prefix  = crypto.randomBytes(3).toString('hex');              // 6 hex chars
    const secret  = crypto.randomBytes(SECRET_LEN / 2).toString('hex'); // 40 hex chars
    const raw     = `${KEY_PREFIX}${prefix}_${secret}`;
    const hash    = sha256(raw);
    return { raw, prefix, hash };
  }

  /** Create an API key record */
  async create(params: {
    userId: string;
    tenantId: string;
    name: string;
    scopes: string[];
    expiresAt?: Date;
    ipWhitelist?: string[];
  }) {
    const { raw, prefix, hash } = this.generateRawKey();

    const key = await prisma.apiKey.create({
      data: {
        userId:      params.userId,
        tenantId:    params.tenantId,
        name:        params.name,
        keyHash:     hash,
        keyPrefix:   `${KEY_PREFIX}${prefix}`,
        scopes:      params.scopes,
        expiresAt:   params.expiresAt,
        ipWhitelist: params.ipWhitelist ?? [],
        isActive:    true,
      },
    });

    logger.info('API key created', { id: key.id, name: key.name, userId: params.userId });

    // Return the raw key ONCE — it cannot be recovered later
    return { key, rawKey: raw };
  }

  /** Validate an API key from incoming request — returns ApiKey record or null */
  async validate(rawKey: string, ipAddress: string): Promise<{
    valid: boolean;
    key?: any;
    error?: string;
  }> {
    if (!rawKey.startsWith(KEY_PREFIX)) {
      return { valid: false, error: 'Invalid API key format.' };
    }

    const hash = sha256(rawKey);

    const key = await prisma.apiKey.findUnique({
      where: { keyHash: hash },
      include: { user: { include: { roles: { include: { role: true } } } } },
    });

    if (!key) return { valid: false, error: 'API key not found.' };
    if (!key.isActive) return { valid: false, error: 'API key is revoked.' };
    if (key.expiresAt && key.expiresAt < new Date()) {
      return { valid: false, error: 'API key has expired.' };
    }

    // IP whitelist check
    if (key.ipWhitelist.length > 0 && !key.ipWhitelist.includes(ipAddress)) {
      logger.warn('API key IP whitelist violation', { keyId: key.id, ipAddress });
      return { valid: false, error: 'IP address not whitelisted for this API key.' };
    }

    // Update last used
    await prisma.apiKey.update({
      where: { id: key.id },
      data: { lastUsedAt: new Date() },
    });

    return { valid: true, key };
  }

  /** List API keys for a user (never returns hashes) */
  async listForUser(userId: string, tenantId: string) {
    return prisma.apiKey.findMany({
      where: { userId, tenantId },
      select: {
        id: true, name: true, keyPrefix: true, scopes: true,
        isActive: true, expiresAt: true, lastUsedAt: true,
        ipWhitelist: true, createdAt: true, revokedAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Revoke an API key */
  async revoke(keyId: string, userId: string): Promise<void> {
    const key = await prisma.apiKey.findFirst({ where: { id: keyId, userId } });
    if (!key) throw new Error('API key not found or not owned by user.');

    await prisma.apiKey.update({
      where: { id: keyId },
      data: { isActive: false, revokedAt: new Date() },
    });
  }

  /** Rotate an API key — revoke old, create new with same config */
  async rotate(keyId: string, userId: string, tenantId: string) {
    const existing = await prisma.apiKey.findFirst({ where: { id: keyId, userId, isActive: true } });
    if (!existing) throw new Error('API key not found or already revoked.');

    // Revoke old
    await prisma.apiKey.update({
      where: { id: keyId },
      data: { isActive: false, revokedAt: new Date() },
    });

    // Create new with same config
    return this.create({
      userId,
      tenantId,
      name:        `${existing.name} (rotated)`,
      scopes:      existing.scopes,
      expiresAt:   existing.expiresAt ?? undefined,
      ipWhitelist: existing.ipWhitelist,
    });
  }
}

export const apiKeyService = new ApiKeyService();
