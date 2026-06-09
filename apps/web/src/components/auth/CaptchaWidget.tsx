import React, { useRef, useCallback, forwardRef, useImperativeHandle } from 'react';

// hCaptcha sitekey comes from env — if not set, renders a dev bypass placeholder
const SITE_KEY = import.meta.env.VITE_HCAPTCHA_SITEKEY || '';

export interface CaptchaWidgetRef {
  execute: () => Promise<string | null>; // resolves to token or null on dev bypass
  reset: () => void;
}

interface CaptchaWidgetProps {
  onVerify?: (token: string) => void;
  onError?: (err?: unknown) => void;
  onExpire?: () => void;
  theme?: 'dark' | 'light';
  size?: 'normal' | 'compact' | 'invisible';
}

declare global {
  interface Window {
    hcaptcha?: {
      render: (container: HTMLElement, options: Record<string, unknown>) => string;
      execute: (widgetId: string) => void;
      reset: (widgetId: string) => void;
      remove: (widgetId: string) => void;
    };
    _hcaptchaOnLoad?: () => void;
  }
}

// Lazy-load hCaptcha script once
let scriptLoaded = false;
let scriptLoading = false;
const callbacks: Array<() => void> = [];

function loadHcaptchaScript(): Promise<void> {
  if (scriptLoaded) return Promise.resolve();
  if (scriptLoading) {
    return new Promise((res) => callbacks.push(res));
  }

  scriptLoading = true;
  return new Promise((resolve) => {
    callbacks.push(resolve);
    window._hcaptchaOnLoad = () => {
      scriptLoaded = true;
      callbacks.forEach((cb) => cb());
      callbacks.length = 0;
    };
    const s = document.createElement('script');
    s.src = 'https://js.hcaptcha.com/1/api.js?render=explicit&onload=_hcaptchaOnLoad';
    s.async = true;
    s.defer = true;
    document.head.appendChild(s);
  });
}

/**
 * hCaptcha widget component.
 *
 * In development (no VITE_HCAPTCHA_SITEKEY set), renders a styled bypass button
 * that returns a fake token — so login works without a real hCaptcha account.
 *
 * In production (sitekey present), renders the real invisible hCaptcha widget.
 *
 * Usage:
 *   const captchaRef = useRef<CaptchaWidgetRef>(null);
 *   const token = await captchaRef.current?.execute();
 *   // pass token to login API
 */
export const CaptchaWidget = forwardRef<CaptchaWidgetRef, CaptchaWidgetProps>(
  ({ onVerify, onError, onExpire, theme = 'dark', size = 'invisible' }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const widgetIdRef  = useRef<string | null>(null);
    const resolveRef   = useRef<((token: string | null) => void) | null>(null);

    // ---- Dev bypass ----
    if (!SITE_KEY) {
      useImperativeHandle(ref, () => ({
        execute: async () => {
          // In dev: return a fake token instantly
          const fakeToken = 'dev-captcha-bypass-token';
          onVerify?.(fakeToken);
          return fakeToken;
        },
        reset: () => {},
      }));
      return (
        <div
          style={{
            fontSize: '0.75rem',
            color: 'var(--clr-text-3)',
            padding: '0.5rem 0.75rem',
            background: 'rgba(0,212,170,0.06)',
            borderRadius: '8px',
            border: '1px dashed rgba(0,212,170,0.2)',
            marginBottom: '1rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <span style={{ color: 'var(--clr-accent)' }}>🛡️</span>
          <span>CAPTCHA bypassed in development mode</span>
        </div>
      );
    }

    // ---- Production hCaptcha ----
    const initWidget = useCallback(async () => {
      if (widgetIdRef.current || !containerRef.current) return;
      await loadHcaptchaScript();
      if (!window.hcaptcha || !containerRef.current) return;

      widgetIdRef.current = window.hcaptcha.render(containerRef.current, {
        sitekey: SITE_KEY,
        theme,
        size,
        callback: (token: string) => {
          onVerify?.(token);
          resolveRef.current?.(token);
          resolveRef.current = null;
        },
        'error-callback': (err: unknown) => {
          onError?.(err);
          resolveRef.current?.(null);
          resolveRef.current = null;
        },
        'expired-callback': () => {
          onExpire?.();
          resolveRef.current?.(null);
          resolveRef.current = null;
        },
      });
    }, [theme, size, onVerify, onError, onExpire]);

    // Mount widget
    React.useEffect(() => {
      initWidget();
      return () => {
        if (widgetIdRef.current && window.hcaptcha) {
          window.hcaptcha.remove(widgetIdRef.current);
          widgetIdRef.current = null;
        }
      };
    }, []);

    useImperativeHandle(ref, () => ({
      execute: () => {
        if (!widgetIdRef.current || !window.hcaptcha) return Promise.resolve(null);
        return new Promise<string | null>((resolve) => {
          resolveRef.current = resolve;
          window.hcaptcha!.execute(widgetIdRef.current!);
        });
      },
      reset: () => {
        if (widgetIdRef.current && window.hcaptcha) {
          window.hcaptcha.reset(widgetIdRef.current);
        }
      },
    }));

    return <div ref={containerRef} id="hcaptcha-widget" />;
  },
);

CaptchaWidget.displayName = 'CaptchaWidget';
