import { prisma } from '../../../common/prisma/prisma.service';
import { DeviceType } from '@prisma/client';

export interface DeviceInfo {
  fingerprint: string;
  name?: string;
  type: DeviceType;
  osName?: string;
  osVersion?: string;
  browserName?: string;
  browserVersion?: string;
  ipAddress: string;
}

export class DeviceService {
  /**
   * Upserts a device record for the user.
   * Returns the device and whether it is newly seen.
   */
  async upsertDevice(userId: string, info: DeviceInfo) {
    const existing = await prisma.userDevice.findUnique({
      where: { userId_deviceFingerprint: { userId, deviceFingerprint: info.fingerprint } },
    });

    if (existing) {
      const updated = await prisma.userDevice.update({
        where: { id: existing.id },
        data: {
          ipAddress: info.ipAddress,
          lastSeenAt: new Date(),
          osName: info.osName,
          osVersion: info.osVersion,
          browserName: info.browserName,
          browserVersion: info.browserVersion,
        },
      });
      return { device: updated, isNew: false };
    }

    const device = await prisma.userDevice.create({
      data: {
        userId,
        deviceFingerprint: info.fingerprint,
        deviceName: info.name,
        deviceType: info.type,
        osName: info.osName,
        osVersion: info.osVersion,
        browserName: info.browserName,
        browserVersion: info.browserVersion,
        ipAddress: info.ipAddress,
        isTrusted: false,
      },
    });
    return { device, isNew: true };
  }

  async trustDevice(deviceId: string): Promise<void> {
    await prisma.userDevice.update({
      where: { id: deviceId },
      data: { isTrusted: true, trustedAt: new Date() },
    });
  }

  async revokeDevice(userId: string, deviceId: string): Promise<void> {
    await prisma.userDevice.delete({
      where: { id: deviceId, userId },
    });
  }

  async listUserDevices(userId: string) {
    return prisma.userDevice.findMany({
      where: { userId },
      orderBy: { lastSeenAt: 'desc' },
    });
  }

  isTrusted(deviceId: string | null | undefined): Promise<boolean> {
    if (!deviceId) return Promise.resolve(false);
    return prisma.userDevice
      .findUnique({ where: { id: deviceId } })
      .then((d) => d?.isTrusted ?? false);
  }

  /**
   * Parses a User-Agent string into structured device info.
   */
  parseUserAgent(ua: string): Pick<DeviceInfo, 'type' | 'osName' | 'browserName'> {
    const lower = ua.toLowerCase();
    let type: DeviceType = DeviceType.DESKTOP;

    if (/mobile|android|iphone|ipad/.test(lower)) {
      type = /ipad/.test(lower) ? DeviceType.TABLET : DeviceType.MOBILE;
    }

    let osName: string | undefined;
    if (/windows/.test(lower)) osName = 'Windows';
    else if (/mac os x/.test(lower)) osName = 'macOS';
    else if (/android/.test(lower)) osName = 'Android';
    else if (/iphone|ipad/.test(lower)) osName = 'iOS';
    else if (/linux/.test(lower)) osName = 'Linux';

    let browserName: string | undefined;
    if (/chrome/.test(lower) && !/chromium/.test(lower)) browserName = 'Chrome';
    else if (/firefox/.test(lower)) browserName = 'Firefox';
    else if (/safari/.test(lower) && !/chrome/.test(lower)) browserName = 'Safari';
    else if (/edge/.test(lower)) browserName = 'Edge';

    return { type, osName, browserName };
  }
}

export const deviceService = new DeviceService();
