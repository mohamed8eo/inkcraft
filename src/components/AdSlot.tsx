import React, { useEffect, useRef } from 'react';
import { t } from '../data/i18n';
import { useStudioStore } from '../store/useStudioStore';

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

const ADSENSE_CLIENT = import.meta.env.VITE_ADSENSE_CLIENT as string | undefined;

interface AdSlotProps {
  slotId?: string;
  format?: 'horizontal' | 'compact' | 'export-banner';
  className?: string;
}

/**
 * Respectful, non-intrusive Google AdSense placement.
 * Zero popups, zero on-click hijacks. Shows a subtle dev placeholder until
 * VITE_ADSENSE_CLIENT and slot IDs are configured in Vercel.
 */
export const AdSlot: React.FC<AdSlotProps> = ({
  slotId,
  format = 'horizontal',
  className = '',
}) => {
  const uiLanguage = useStudioStore((s) => s.uiLanguage);
  const pushedRef = useRef(false);
  const canRenderLive = Boolean(ADSENSE_CLIENT && slotId);

  useEffect(() => {
    if (!canRenderLive || pushedRef.current) return;
    try {
      // Load AdSense script lazily once (skip if already in index.html)
      if (!document.querySelector('script[src*="adsbygoogle.js"]')) {
        const s = document.createElement('script');
        s.async = true;
        s.crossOrigin = 'anonymous';
        s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`;
        s.setAttribute('data-inkcraft-adsense', 'true');
        document.head.appendChild(s);
      }
      (window.adsbygoogle = window.adsbygoogle || []).push({});
      pushedRef.current = true;
    } catch {
      // Ignore ad-blocker errors gracefully
    }
  }, [canRenderLive]);

  const heightClass =
    format === 'compact'
      ? 'min-h-[68px]'
      : format === 'export-banner'
        ? 'min-h-[90px]'
        : 'min-h-[96px]';

  if (canRenderLive) {
    return (
      <div
        className={`w-full overflow-hidden rounded-xl border border-[#1e242b]/15 bg-[#f3f1ea] ${heightClass} ${className}`}
        aria-label={t(uiLanguage, 'adAriaLabel')}
      >
        <div className="px-2 pt-1 text-[9px] font-semibold uppercase tracking-wider text-[#5c636d]/75">
          {t(uiLanguage, 'sponsored')}
        </div>
        <ins
          className="adsbygoogle block"
          style={{ display: 'block' }}
          data-ad-client={ADSENSE_CLIENT}
          data-ad-slot={slotId}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      </div>
    );
  }

  // Clean, honest dev/preview slot keeping layout height stable (prevents CLS!)
  return (
    <div
      className={`flex w-full flex-col items-center justify-center rounded-xl border border-dashed border-[#1e242b]/25 bg-[#f3f1ea]/80 px-3 py-2 text-center ${heightClass} ${className}`}
      aria-label={t(uiLanguage, 'adPreviewAriaLabel')}
    >
      <span className="text-[9px] font-bold uppercase tracking-widest text-[#5c636d]/70">
        {t(uiLanguage, 'sponsoredFree')}
      </span>
      <span className="mt-0.5 text-[11px] font-medium text-[#5c636d]">
        {t(uiLanguage, 'sponsoredDesc')}
      </span>
    </div>
  );
};
