import { prisma } from '../../../common/prisma/prisma.service';
import { tokenService } from './token.service';
import { SESSION_POLICY } from '../../../common/config/password-policy';

export class SessionService {
  async createSession(params: {
    userId: string;
    tenantId: string;
    ipAddress: string;
    userAgent?: string;
    deviceId?: string;
    rememberDevice?: boolean;
    roles: string[];
  }) {
    const { userId, tenantId, ipAddress, userAgent, deviceId, rememberDevice = false, roles } = params;

    // Enforce max concurrent sessions
    const activeSessions = await prisma.userSession.count({
      where: { userId, isActive: true },
    });

    if (activeSessions >= SESSION_POLICY.maxConcurrentSessions) {
      // Revoke oldest session
      const oldest = await prisma.userSession.findFirst({
        where: { userId, isActive: true },
        orderBy: { createdAt: 'asc' },
      });
      if (oldest) {
        await prisma.userSession.update({
          where: { id: oldest.id },
          data: { isActive: false, revokedAt: new Date(), revokedReason: 'MAX_SESSIONS_EXCEEDED' },
        });
      }
    }

    // Generate tokens
    const rawRefreshToken = tokenService.generateRefreshToken();
    const refreshTokenHash = tokenService.hashToken(rawRefreshToken);
    const expiresAt = tokenService.getAccessExpiry();
    const refreshExpiresAt = tokenService.getRefreshExpiry(rememberDevice);

    const session = await prisma.userSession.create({
      data: {
        userId,
        tenantId,
        tokenHash: tokenService.hashToken(rawRefreshToken + userId), // placeholder — updated after access token is signed
        refreshTokenHash,
        deviceId,
        ipAddress,
        userAgent,
        isActive: true,
        expiresAt,
        refreshExpiresAt,
        lastActivityAt: new Date(),
      },
    });

    // Sign access token with session id
    const accessToken = tokenService.signAccessToken({
      sub: userId,
      tid: tenantId,
      roles,
      sid: session.id,
    });

    const accessTokenHash = tokenService.hashToken(accessToken);
    await prisma.userSession.update({
      where: { id: session.id },
      data: { tokenHash: accessTokenHash },
    });

    const refreshToken = tokenService.signRefreshToken(
      { sub: userId, tid: tenantId, sid: session.id },
      rememberDevice,
    );

    return {
      session,
      accessToken,
      refreshToken: rawRefreshToken,
      expiresIn: SESSION_POLICY.accessTokenTtlSeconds,
    };
  }

  async findSessionByRefreshHash(hash: string) {
    return prisma.userSession.findUnique({
      where: { refreshTokenHash: hash },
      include: { user: { include: { roles: { include: { role: true } } } } },
    });
  }

  async revokeSession(sessionId: string, reason = 'MANUAL_LOGOUT'): Promise<void> {
    await prisma.userSession.update({
      where: { id: sessionId },
      data: { isActive: false, revokedAt: new Date(), revokedReason: reason },
    });
  }

  async revokeAllUserSessions(userId: string, reason = 'LOGOUT_ALL'): Promise<void> {
    await prisma.userSession.updateMany({
      where: { userId, isActive: true },
      data: { isActive: false, revokedAt: new Date(), revokedReason: reason },
    });
  }

  async updateActivity(sessionId: string): Promise<void> {
    await prisma.userSession.update({
      where: { id: sessionId },
      data: { lastActivityAt: new Date() },
    });
  }

  async listUserSessions(userId: string) {
    return prisma.userSession.findMany({
      where: { userId, isActive: true },
      include: { device: true },
      orderBy: { lastActivityAt: 'desc' },
    });
  }

  async cleanExpiredSessions(): Promise<number> {
    const result = await prisma.userSession.updateMany({
      where: { isActive: true, expiresAt: { lte: new Date() } },
      data: { isActive: false, revokedAt: new Date(), revokedReason: 'EXPIRED' },
    });
    return result.count;
  }

  /**
   * Called whenever a user's roles are changed.
   * Revokes all active sessions so the next login picks up the new permissions.
   */
  async revokeSessionsOnRoleChange(userId: string): Promise<void> {
    await prisma.userSession.updateMany({
      where: { userId, isActive: true },
      data: { isActive: false, revokedAt: new Date(), revokedReason: 'ROLE_CHANGED' },
    });
  }
}

export const sessionService = new SessionService();

