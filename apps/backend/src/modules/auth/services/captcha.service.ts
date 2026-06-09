import { config } from '../../../common/config/auth.config';
import { logger } from '../../../common/utils/logger';

const HCAPTCHA_VERIFY_URL = 'https://hcaptcha.com/siteverify';

export class CaptchaService {
  async verify(token: string | undefined): Promise<{ success: boolean; error?: string }> {
    // Skip in dev if bypass flag is set
    if (config.isDev && config.captcha.bypassInDev) {
      return { success: true };
    }

    if (!token) {
      return { success: false, error: 'Captcha token is required.' };
    }

    try {
      const body = new URLSearchParams({
        secret: config.captcha.secret,
        response: token,
      });

      const response = await fetch(HCAPTCHA_VERIFY_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      });

      const data = (await response.json()) as { success: boolean; 'error-codes'?: string[] };

      if (!data.success) {
        const codes = data['error-codes']?.join(', ') || 'unknown';
        logger.warn('hCaptcha verification failed', { codes });
        return { success: false, error: 'Captcha verification failed.' };
      }

      return { success: true };
    } catch (error) {
      logger.error('hCaptcha verification error', { error });
      // Fail open in dev, fail closed in prod
      return config.isDev
        ? { success: true }
        : { success: false, error: 'Captcha service unavailable.' };
    }
  }
}

export const captchaService = new CaptchaService();
