import React, { useEffect, useRef, useState } from 'react';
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
  containerClassName?: string;
}

/**
 * Respectful, non-intrusive Google AdSense placement.
 * Collapses cleanly (no empty box, no wrapper gap, zero layout shift)
 * when unconfigured or when AdSense marks the unit as unfilled.
 */
export const AdSlot: React.FC<AdSlotProps> = ({
  slotId,
  format = 'horizontal',
  className = '',
  containerClassName = '',
}) => {
  const uiLanguage = useStudioStore((s) => s.uiLanguage);
  const pushedRef = useRef(false);
  const insRef = useRef<HTMLModElement | null>(null);
  const [unfilled, setUnfilled] = useState(false);
  const canRenderLive = Boolean(ADSENSE_CLIENT && slotId);

  useEffect(() => {
    if (!canRenderLive || pushedRef.current) return;
    try {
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
      setUnfilled(true);
    }
  }, [canRenderLive]);

  useEffect(() => {
    const ins = insRef.current;
    if (!canRenderLive || !ins || typeof MutationObserver === 'undefined') return;

    const checkStatus = () => {
      if (ins.getAttribute('data-ad-status') === 'unfilled') {
        setUnfilled(true);
      }
    };
    checkStatus();

    const observer = new MutationObserver(checkStatus);
    observer.observe(ins, { attributes: true, attributeFilter: ['data-ad-status'] });
    return () => observer.disconnect();
  }, [canRenderLive]);

  if (!canRenderLive || unfilled) {
    return null;
  }

  const heightClass =
    format === 'compact'
      ? 'min-h-[68px]'
      : format === 'export-banner'
        ? 'min-h-[90px]'
        : 'min-h-[96px]';

  return (
    <div className={containerClassName}>
      <div
        className={`w-full overflow-hidden rounded-xl border border-[#1e242b]/15 bg-[#f3f1ea] ${heightClass} ${className}`}
        aria-label={t(uiLanguage, 'adAriaLabel')}
      >
        <div className="px-2 pt-1 text-[9px] font-semibold uppercase tracking-wider text-[#454b54]">
          {t(uiLanguage, 'sponsored')}
        </div>
        <ins
          ref={insRef}
          className="adsbygoogle block"
          style={{ display: 'block' }}
          data-ad-client={ADSENSE_CLIENT}
          data-ad-slot={slotId}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      </div>
    </div>
  );
};
