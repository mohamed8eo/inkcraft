import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, RefreshCw, ShieldAlert } from 'lucide-react';
import { t } from '../data/i18n';
import { useStudioStore } from '../store/useStudioStore';

const ADSENSE_PROBE_URL = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js';

function checkBaitElement(): Promise<boolean> {
  return new Promise((resolve) => {
    const bait = document.createElement('div');
    bait.className =
      'adsbox ad-banner ad-unit pub_300x250 pub_300x250m pub_728x90 text-ad textAd text_ad text_ads text-ads text-ad-links';
    bait.setAttribute('aria-hidden', 'true');
    bait.style.position = 'absolute';
    bait.style.left = '-9999px';
    bait.style.top = '-9999px';
    bait.style.width = '1px';
    bait.style.height = '1px';
    bait.style.pointerEvents = 'none';
    bait.textContent = '\u00a0';
    document.body.appendChild(bait);

    window.setTimeout(() => {
      const style = window.getComputedStyle(bait);
      const hidden =
        !bait.isConnected ||
        bait.offsetHeight === 0 ||
        bait.clientHeight === 0 ||
        style.display === 'none' ||
        style.visibility === 'hidden' ||
        style.opacity === '0';
      bait.remove();
      resolve(hidden);
    }, 150);
  });
}

async function checkNetworkProbe(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 3000);
  try {
    await fetch(ADSENSE_PROBE_URL, {
      method: 'HEAD',
      mode: 'no-cors',
      cache: 'no-store',
      signal: controller.signal,
    });
    return false;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return false;
    }
    return true;
  } finally {
    window.clearTimeout(timeout);
  }
}

async function detectAdBlocker(): Promise<boolean> {
  const [baitBlocked, networkBlocked] = await Promise.all([
    checkBaitElement(),
    checkNetworkProbe(),
  ]);
  return baitBlocked || networkBlocked;
}

export const AdBlockGuard: React.FC = () => {
  const uiLanguage = useStudioStore((s) => s.uiLanguage);
  const [blocked, setBlocked] = useState(false);
  const [checking, setChecking] = useState(false);
  const [retryFailed, setRetryFailed] = useState(false);

  const runCheck = useCallback(async (isRetry = false) => {
    if (isRetry) {
      setChecking(true);
      setRetryFailed(false);
    }
    const detected = await detectAdBlocker();
    setBlocked(detected);
    if (isRetry) {
      setChecking(false);
      if (detected) {
        setRetryFailed(true);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (!active) return;
      void runCheck(false);
    }, 600);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [runCheck]);

  useEffect(() => {
    if (!blocked) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [blocked]);

  if (!blocked) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="inkcraft-guard-title"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#1b2026]/70 p-4 backdrop-blur-md"
    >
      <div className="w-full max-w-md rounded-2xl border-2 border-[#1e242b] bg-[#f7f5f0] p-6 text-[#1b2026] shadow-[6px_6px_0px_#1e242b]">
        <div className="mb-4 inline-flex items-center gap-1.5 rounded-full border-2 border-[#1e242b] bg-[#ecd66d] px-3 py-1 text-xs font-extrabold">
          <ShieldAlert className="h-3.5 w-3.5" />
          <span>{t(uiLanguage, 'adBlockBadge')}</span>
        </div>

        <h2
          id="inkcraft-guard-title"
          className="text-2xl font-extrabold tracking-tight text-[#1b2026]"
        >
          {t(uiLanguage, 'adBlockTitle')}
        </h2>

        <p className="mt-2 text-sm leading-relaxed text-[#4f5660]">
          {t(uiLanguage, 'adBlockDesc')}
        </p>

        <div className="mt-4 rounded-xl border-2 border-[#1e242b]/15 bg-white p-3.5 text-sm">
          <p className="font-bold text-[#1b2026]">{t(uiLanguage, 'adBlockStepsTitle')}</p>
          <ol className="mt-2 list-decimal space-y-1 ps-5 text-[#4f5660]">
            <li>{t(uiLanguage, 'adBlockStep1')}</li>
            <li>{t(uiLanguage, 'adBlockStep2')}</li>
          </ol>
        </div>

        {retryFailed && (
          <p className="mt-3 rounded-lg border border-[#b43c3c]/30 bg-[#fdecec] px-3 py-2 text-xs font-semibold text-[#9a2e2e]">
            {t(uiLanguage, 'adBlockStillBlocked')}
          </p>
        )}

        <button
          type="button"
          onClick={() => void runCheck(true)}
          disabled={checking}
          className="studio-btn mt-5 flex w-full items-center justify-center gap-2 bg-[#245c43] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-70 cursor-pointer"
        >
          {checking ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{t(uiLanguage, 'adBlockChecking')}</span>
            </>
          ) : (
            <>
              <RefreshCw className="h-4 w-4" />
              <span>{t(uiLanguage, 'adBlockRetry')}</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
