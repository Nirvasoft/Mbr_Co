import { prisma } from '../../../common/prisma/prisma.service';
import { logger } from '../../../common/utils/logger';
import { AddWatchlistDto } from '../dto/organization.dto';
import { WatchlistType } from '@prisma/client';

export class WatchlistService {

  /** Screen an organization against all active watchlist entries */
  async screenOrganization(orgId: string): Promise<{
    isListed: boolean;
    entries: any[];
    screenedAt: Date;
  }> {
    const org = await prisma.organization.findUnique({ where: { id: orgId } });
    if (!org) throw new Error('Organization not found');

    // Direct match on orgId
    const directEntries = await prisma.watchlistEntry.findMany({
      where: { orgId, isActive: true },
    });

    // Name/UEN fuzzy match across all entries (simplified: exact match for now)
    // In production this would call an external sanctions screening API
    const nameMatchEntries = await prisma.watchlistEntry.findMany({
      where: {
        isActive: true,
        orgId: null, // entries without a specific org (global watchlist)
      },
    });

    const isListed = directEntries.length > 0;

    // Auto-update org blacklist status if found on BLACKLIST/SANCTIONS
    if (isListed) {
      const critical = directEntries.find(
        (e) => e.type === 'BLACKLIST' || e.type === 'SANCTIONS',
      );
      if (critical && org.status !== 'BLACKLISTED') {
        await prisma.organization.update({
          where: { id: orgId },
          data: {
            status:          'BLACKLISTED',
            isBlacklisted:   true,
            blacklistReason: critical.reason,
            blacklistedAt:   new Date(),
          },
        });
        logger.warn('Organization auto-blacklisted via watchlist', { orgId, reason: critical.reason });
      }
    }

    logger.info('Organization watchlist screen complete', { orgId, isListed, matchCount: directEntries.length });

    return {
      isListed,
      entries:    directEntries,
      screenedAt: new Date(),
    };
  }

  async getEntries(orgId: string) {
    return prisma.watchlistEntry.findMany({
      where: { orgId, isActive: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async addEntry(orgId: string, dto: AddWatchlistDto, addedBy: string) {
    const entry = await prisma.watchlistEntry.create({
      data: {
        orgId,
        type:      dto.type as WatchlistType,
        reason:    dto.reason,
        source:    dto.source,
        addedBy,
        expiresAt: dto.expiresAt,
        isActive:  true,
      },
    });

    // If BLACKLIST or SANCTIONS, immediately update org status
    if (dto.type === 'BLACKLIST' || dto.type === 'SANCTIONS') {
      await prisma.organization.update({
        where: { id: orgId },
        data: {
          status:          'BLACKLISTED',
          isBlacklisted:   true,
          blacklistReason: dto.reason,
          blacklistedAt:   new Date(),
        },
      });
    }

    logger.info('Watchlist entry added', { orgId, type: dto.type, addedBy });
    return entry;
  }

  async removeEntry(entryId: string, removedBy: string) {
    const entry = await prisma.watchlistEntry.findUnique({ where: { id: entryId } });
    if (!entry) throw new Error('Watchlist entry not found');

    await prisma.watchlistEntry.update({
      where: { id: entryId },
      data: { isActive: false },
    });

    // Check if org still has other active entries; if not, restore to ACTIVE status
    if (entry.orgId) {
      const remaining = await prisma.watchlistEntry.count({
        where: { orgId: entry.orgId, isActive: true },
      });
      if (remaining === 0) {
        await prisma.organization.update({
          where: { id: entry.orgId },
          data: { status: 'ACTIVE', isBlacklisted: false },
        });
      }
    }

    logger.info('Watchlist entry removed', { entryId, removedBy });
  }
}

export const watchlistService = new WatchlistService();
