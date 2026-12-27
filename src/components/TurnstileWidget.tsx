import React, { useEffect, useRef, useState } from 'react';
import { RotateCw, ShieldAlert, ShieldCheck } from 'lucide-react';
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
  /** Increment this number to force-reset the widget (e.g., after any submit attempt). */
  resetSignal?: number;
  className?: string;
}

type WidgetStatus = 'loading' | 'ready' | 'expired' | 'error';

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
  const [status, setStatus] = useState<WidgetStatus>('loading');
  const [retryCount, setRetryCount] = useState(0);

  onVerifyRef.current = onVerify;
  onExpireRef.current = onExpire;
  onErrorRef.current = onError;

  useEffect(() => {
    if (!isTurnstileConfigured) return;

    let cancelled = false;
    setStatus('loading');

    loadTurnstileScript()
      .then(() => {
        if (cancelled || !containerRef.current || !window.turnstile) return;
        if (widgetIdRef.current) {
          try {
            window.turnstile.remove(widgetIdRef.current);
          } catch {
            // Ignore teardown errors
          }
          widgetIdRef.current = null;
        }
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          action,
          theme: 'light',
          language: uiLanguage === 'ar' ? 'ar' : 'en',
          size: 'flexible',
          callback: (token) => {
            if (!cancelled) setStatus('ready');
            onVerifyRef.current(token);
          },
          'expired-callback': () => {
            if (!cancelled) setStatus('expired');
            onExpireRef.current?.();
          },
          'error-callback': () => {
            if (!cancelled) setStatus('error');
            onErrorRef.current?.();
          },
        });
        if (!cancelled) setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) {
          setStatus('error');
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
  }, [action, uiLanguage, retryCount]);

  useEffect(() => {
    if (resetSignal > 0 && widgetIdRef.current && window.turnstile) {
      setStatus('ready');
      try {
        window.turnstile.reset(widgetIdRef.current);
      } catch {
        setRetryCount((n) => n + 1);
      }
    }
  }, [resetSignal]);

  const handleRetry = () => {
    if (widgetIdRef.current && window.turnstile) {
      setStatus('ready');
      try {
        window.turnstile.reset(widgetIdRef.current);
        return;
      } catch {
        // Fall through to full re-render
      }
    }
    setRetryCount((n) => n + 1);
  };

  if (!isTurnstileConfigured) {
    return (
      <div
        className={`flex min-h-[65px] items-center gap-2 rounded-xl border border-[#1e242b]/20 bg-[#f7f5f0] px-3 py-2 text-[11px] font-medium text-[#5c636d] ${className}`}
      >
        <ShieldCheck className="h-4 w-4 shrink-0 text-[#245c43]" aria-hidden="true" />
        <span>{t(uiLanguage, 'turnstileNotConfigured')}</span>
      </div>
    );
  }

  return (
    <div className={`space-y-1.5 ${className}`}>
      {/* Always reserve the widget slot height so loading, expiry, and failure never cause layout shift */}
      <div className="relative flex min-h-[65px] w-full items-center justify-center rounded-xl">
        <div
          ref={containerRef}
          className={`flex min-h-[65px] w-full items-center justify-center ${
            status === 'error' ? 'sr-only' : ''
          }`}
        />
        {status === 'loading' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-xl border border-[#1e242b]/15 bg-[#f7f5f0] animate-pulse"
          />
        )}
        {status === 'error' && (
          <div
            role="alert"
            aria-live="polite"
            className="flex min-h-[65px] w-full items-center justify-between gap-2 rounded-xl border border-[#8e222e]/40 bg-[#fde8e8] px-3 py-2 text-[11px] font-medium text-[#8e222e]"
          >
            <span className="flex items-center gap-2 min-w-0">
              <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="break-words">{t(uiLanguage, 'turnstileLoadError')}</span>
            </span>
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#8e222e]/40 bg-white px-2.5 py-1 text-[11px] font-bold text-[#8e222e] hover:bg-[#fff5f5] cursor-pointer"
            >
              <RotateCw className="h-3 w-3" aria-hidden="true" />
              <span>{t(uiLanguage, 'turnstileRetry')}</span>
            </button>
          </div>
        )}
      </div>
      {status === 'expired' && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-2 rounded-lg border border-[#1e242b]/20 bg-[#fcf5d3] px-3 py-1.5 text-[11px] font-medium text-[#1b2026]"
        >
          <span>{t(uiLanguage, 'turnstileExpired')}</span>
          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex shrink-0 items-center gap-1 font-bold text-[#2347a8] hover:underline cursor-pointer"
          >
            <RotateCw className="h-3 w-3" aria-hidden="true" />
            <span>{t(uiLanguage, 'turnstileRetry')}</span>
          </button>
        </div>
      )}
    </div>
  );
};
