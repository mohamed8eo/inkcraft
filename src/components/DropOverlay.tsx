import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { UILanguage } from '../types/studio';

export interface DropBadgeItem {
  icon: React.ReactNode;
  label: string;
  tone?: 'gold' | 'cobalt' | 'forest';
}

interface DropOverlayProps {
  visible: boolean;
  uiLanguage: UILanguage;
  kicker?: string;
  title: string;
  description?: string;
  icons: DropBadgeItem[];
  /** Full-viewport fixed overlay (for Home) vs container-absolute overlay (for Studio panels). */
  fullscreen?: boolean;
}

const TONE_CLASSES: Record<NonNullable<DropBadgeItem['tone']>, string> = {
  gold: 'bg-[#ecd66d] text-[#1b2026]',
  cobalt: 'bg-[#2347a8] text-white',
  forest: 'bg-[#245c43] text-white',
};

/**
 * Tactile neo-brutalist drag-and-drop overlay matching Inkcraft's Warm Desk & Parchment system.
 * Uses GPU-only opacity/transform transitions and respects prefers-reduced-motion via MotionConfig.
 */
export const DropOverlay: React.FC<DropOverlayProps> = ({
  visible,
  uiLanguage,
  kicker,
  title,
  description,
  icons,
  fullscreen = false,
}) => {
  const isAr = uiLanguage === 'ar';
  const accentFont = isAr ? 'inherit' : "'Caveat', cursive";

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className={`pointer-events-none flex items-center justify-center p-4 ${
            fullscreen
              ? 'fixed inset-0 z-50 bg-[#ebe7dc]/85 backdrop-blur-[2px]'
              : 'absolute inset-0 z-30 bg-[#fcf8e8]/92 backdrop-blur-[1px]'
          }`}
          aria-live="polite"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 4 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className={`flex w-full flex-col items-center justify-center gap-3 rounded-[18px] border-2 border-dashed border-[#1e242b] bg-[#fcf8e8] text-center shadow-[3px_3px_0px_#1e242b] ${
              fullscreen ? 'max-w-lg px-8 py-12' : 'h-full px-5 py-8'
            }`}
          >
            {kicker && (
              <div
                className="font-bold text-[#2347a8]"
                style={{ fontFamily: accentFont, fontSize: isAr ? 13 : 22 }}
              >
                {kicker}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3">
              {icons.map((item, idx) => {
                const tone = item.tone ?? 'gold';
                return (
                  <motion.div
                    key={item.label}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.04, duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="flex flex-col items-center gap-1.5"
                  >
                    <div
                      className={`flex items-center justify-center rounded-2xl border-2 border-[#1e242b] shadow-[2px_2px_0px_#1e242b] ${
                        fullscreen ? 'h-16 w-16' : 'h-12 w-12'
                      } ${TONE_CLASSES[tone]}`}
                    >
                      {item.icon}
                    </div>
                    <span className="rounded-full border border-[#1e242b]/30 bg-white px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#1b2026]">
                      {item.label}
                    </span>
                  </motion.div>
                );
              })}
            </div>

            <div className="space-y-1 max-w-sm">
              <p
                className={`font-extrabold tracking-tight text-[#1b2026] ${
                  fullscreen ? 'text-xl sm:text-2xl' : 'text-sm sm:text-base'
                }`}
              >
                {title}
              </p>
              {description && (
                <p className="text-xs leading-relaxed text-[#5c636d]">{description}</p>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
