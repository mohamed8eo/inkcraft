import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';

interface StudioTooltipProps {
  label: string;
  shortcut?: string;
  side?: 'top' | 'bottom';
  delay?: number;
  children: React.ReactElement;
}

interface TooltipCoords {
  top: number;
  left: number;
  arrowLeft: number;
  actualSide: 'top' | 'bottom';
}

/**
 * Tactile Inkcraft tooltip matching the neo-brutalist stationery system.
 * Portal-rendered so overflow-hidden cards and scroll regions never clip it.
 */
export const StudioTooltip: React.FC<StudioTooltipProps> = ({
  label,
  shortcut,
  side = 'top',
  delay = 140,
  children,
}) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<TooltipCoords | null>(null);

  const tooltipId = useId();
  const wrapperRef = useRef<HTMLSpanElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const show = useCallback(
    (immediate = false) => {
      clearTimer();
      if (immediate) {
        setOpen(true);
      } else {
        timerRef.current = window.setTimeout(() => {
          setOpen(true);
        }, delay);
      }
    },
    [clearTimer, delay]
  );

  const hide = useCallback(() => {
    clearTimer();
    setOpen(false);
  }, [clearTimer]);

  useEffect(() => () => clearTimer(), [clearTimer]);

  const updatePosition = useCallback(() => {
    const anchor = wrapperRef.current;
    const tip = tipRef.current;
    if (!anchor) return;

    const anchorRect = anchor.getBoundingClientRect();
    const tipWidth = tip?.offsetWidth ?? 120;
    const tipHeight = tip?.offsetHeight ?? 28;
    const gap = 8;
    const pad = 8;

    const spaceAbove = anchorRect.top - pad - gap;
    const spaceBelow = window.innerHeight - anchorRect.bottom - pad - gap;

    let actualSide: 'top' | 'bottom' = side;
    if (side === 'top' && spaceAbove < tipHeight && spaceBelow > spaceAbove) {
      actualSide = 'bottom';
    } else if (side === 'bottom' && spaceBelow < tipHeight && spaceAbove > spaceBelow) {
      actualSide = 'top';
    }

    const centerX = anchorRect.left + anchorRect.width / 2;
    const minLeft = pad;
    const maxLeft = Math.max(pad, window.innerWidth - tipWidth - pad);
    const left = Math.min(Math.max(minLeft, centerX - tipWidth / 2), maxLeft);
    const arrowLeft = Math.min(Math.max(12, centerX - left), tipWidth - 12);

    const top =
      actualSide === 'top'
        ? anchorRect.top - tipHeight - gap
        : anchorRect.bottom + gap;

    setCoords({ top, left, arrowLeft, actualSide });
  }, [side]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    // Second pass after portal measures exact rendered width/height
    const raf = window.requestAnimationFrame(updatePosition);
    return () => window.cancelAnimationFrame(raf);
  }, [open, label, shortcut, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const handleDismiss = () => hide();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') hide();
    };
    window.addEventListener('scroll', handleDismiss, true);
    window.addEventListener('resize', handleDismiss);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('scroll', handleDismiss, true);
      window.removeEventListener('resize', handleDismiss);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, hide]);

  const child = React.Children.only(children) as React.ReactElement<
    Record<string, unknown>
  >;
  const existingDescribedBy = child.props['aria-describedby'];
  const describedBy = open
    ? [existingDescribedBy, tooltipId].filter(Boolean).join(' ')
    : existingDescribedBy;

  const clonedChild = React.cloneElement(child, {
    'aria-describedby': describedBy || undefined,
    'aria-label': child.props['aria-label'] ?? label,
  });

  return (
    <>
      <span
        ref={wrapperRef}
        className="inline-flex shrink-0"
        onMouseEnter={() => show(false)}
        onMouseLeave={hide}
        onPointerDown={hide}
        onFocusCapture={(e) => {
          if (e.target instanceof HTMLElement && e.target.matches(':focus-visible')) {
            show(true);
          }
        }}
        onBlurCapture={hide}
      >
        {clonedChild}
      </span>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={tipRef}
                id={tooltipId}
                role="tooltip"
                initial={{
                  opacity: 0,
                  scale: 0.94,
                  y: (coords?.actualSide ?? side) === 'top' ? 3 : -3,
                }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.12, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  position: 'fixed',
                  top: coords?.top ?? -9999,
                  left: coords?.left ?? -9999,
                  visibility: coords ? 'visible' : 'hidden',
                }}
                className="pointer-events-none z-[120] flex items-center gap-1.5 whitespace-nowrap rounded-lg border-[1.5px] border-[#1e242b] bg-[#fcf8e8] px-2.5 py-1 text-[11.5px] font-bold text-[#1b2026] shadow-[2px_2px_0px_#1e242b]"
              >
                <span>{label}</span>
                {shortcut && (
                  <span
                    dir="ltr"
                    className="rounded border border-[#1e242b]/30 bg-[#ecd66d]/80 px-1 py-0.25 text-[9.5px] font-extrabold text-[#1b2026] tabular-nums"
                  >
                    {shortcut}
                  </span>
                )}

                {/* Tiny pointer diamond */}
                {coords && (
                  <span
                    aria-hidden="true"
                    style={{ left: coords.arrowLeft - 4 }}
                    className={`absolute h-2 w-2 rotate-45 bg-[#fcf8e8] ${
                      coords.actualSide === 'top'
                        ? '-bottom-[5px] border-r-[1.5px] border-b-[1.5px] border-[#1e242b]'
                        : '-top-[5px] border-l-[1.5px] border-t-[1.5px] border-[#1e242b]'
                    }`}
                  />
                )}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
};
