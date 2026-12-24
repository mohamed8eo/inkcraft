import React, { useEffect, useRef, useState } from 'react';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { t } from '../data/i18n';
import { isTurnstileConfigured, TURNSTILE_SITE_KEY, type SecurityAction } from '../lib/security';
import { useStudioStore } from '../store/useStudioStore';

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          action?: string;
          theme?: 'light' | 'dark' | 'auto';
          language?: string;
          size?: 'normal' | 'compact' | 'flexible';
          callback: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
        }
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId?: string) => void;
    };
  }
}

const TURNSTILE_SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let scriptLoadPromise: Promise<void> | null = null;

function loadTurnstileScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.turnstile) return Promise.resolve();
  if (scriptLoadPromise) return scriptLoadPromise;

  scriptLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${TURNSTILE_SCRIPT_SRC}"]`
    );
    if (existing) {
      if (window.turnstile) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('turnstile_load_failed')), {
        once: true,
      });
      return;
    }

    const script = document.createElement('script');
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.addEventListener('load', () => resolve(), { once: true });
    script.addEventListener(
      'error',
      () => {
        scriptLoadPromise = null;
        reject(new Error('turnstile_load_failed'));
      },
      { once: true }
    );
    document.head.appendChild(script);
  });

  return scriptLoadPromise;
}

export interface TurnstileWidgetProps {
  action: SecurityAction;
  onVerify: (token: string) => void;
  onExpire?: () => void;
  onError?: () => void;
  /** Increment this number to force-reset the widget (e.g., after a failed submit). */
  resetSignal?: number;
  className?: string;
}

export const TurnstileWidget: React.FC<TurnstileWidgetProps> = ({
  action,
  onVerify,
  onExpire,
  onError,
  resetSignal = 0,
  className = '',
}) => {
  const uiLanguage = useStudioStore((s) => s.uiLanguage);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onVerifyRef = useRef(onVerify);
  const onExpireRef = useRef(onExpire);
  const onErrorRef = useRef(onError);
  const [loadFailed, setLoadFailed] = useState(false);

  onVerifyRef.current = onVerify;
  onExpireRef.current = onExpire;
  onErrorRef.current = onError;

  useEffect(() => {
    if (!isTurnstileConfigured) return;

    let cancelled = false;
    setLoadFailed(false);

    loadTurnstileScript()
      .then(() => {
        if (cancelled || !containerRef.current || !window.turnstile) return;
        if (widgetIdRef.current) {
          window.turnstile.remove(widgetIdRef.current);
          widgetIdRef.current = null;
        }
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          action,
          theme: 'light',
          language: uiLanguage === 'ar' ? 'ar' : 'en',
          size: 'flexible',
          callback: (token) => onVerifyRef.current(token),
          'expired-callback': () => onExpireRef.current?.(),
          'error-callback': () => onErrorRef.current?.(),
        });
      })
      .catch(() => {
        if (!cancelled) {
          setLoadFailed(true);
          onErrorRef.current?.();
        }
      });

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // Ignore teardown errors
        }
        widgetIdRef.current = null;
      }
    };
  }, [action, uiLanguage]);

  useEffect(() => {
    if (resetSignal > 0 && widgetIdRef.current && window.turnstile) {
      try {
        window.turnstile.reset(widgetIdRef.current);
      } catch {
        // Ignore reset errors
      }
    }
  }, [resetSignal]);

  if (!isTurnstileConfigured) {
    return (
      <div
        className={`flex items-center gap-2 rounded-xl border border-[#1e242b]/20 bg-[#f7f5f0] px-3 py-2 text-[11px] font-medium text-[#5c636d] ${className}`}
      >
        <ShieldCheck className="h-4 w-4 shrink-0 text-[#245c43]" />
        <span>{t(uiLanguage, 'turnstileNotConfigured')}</span>
      </div>
    );
  }

  if (loadFailed) {
    return (
      <div
        className={`flex items-center gap-2 rounded-xl border border-[#8e222e]/40 bg-[#fde8e8] px-3 py-2 text-[11px] font-medium text-[#8e222e] ${className}`}
      >
        <ShieldAlert className="h-4 w-4 shrink-0" />
        <span>{t(uiLanguage, 'turnstileLoadError')}</span>
      </div>
    );
  }

  return (
    <div className={`space-y-1 ${className}`}>
      <div ref={containerRef} className="min-h-[65px] w-full flex items-center justify-center" />
    </div>
  );
};
