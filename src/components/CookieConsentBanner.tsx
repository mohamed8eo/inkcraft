import React, { useEffect, useId, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Cookie, X } from 'lucide-react';
import { t } from '../data/i18n';
import {
  COOKIE_CONSENT_CHANGE_EVENT,
  OPEN_COOKIE_CONSENT_EVENT,
  getCookieConsent,
  setCookieConsent,
  type CookieConsentStatus,
} from '../lib/cookieConsent';
import { useStudioStore } from '../store/useStudioStore';

const EASE_DECEL: [number, number, number, number] = [0.22, 1, 0.36, 1];
const EASE_ACCEL: [number, number, number, number] = [0.4, 0, 1, 1];

export const CookieConsentBanner: React.FC = () => {
  const uiLanguage = useStudioStore((s) => s.uiLanguage);
  const location = useLocation();
  const titleId = useId();
  const descId = useId();

  const [savedChoice, setSavedChoice] = useState<CookieConsentStatus | null>(() => getCookieConsent()?.status ?? null);
  const [visible, setVisible] = useState<boolean>(() => getCookieConsent() === null);
  const [reopened, setReopened] = useState(false);

  useEffect(() => {
    const handleOpen = () => {
      setSavedChoice(getCookieConsent()?.status ?? null);
      setReopened(true);
      setVisible(true);
    };
    const handleChange = () => {
      setSavedChoice(getCookieConsent()?.status ?? null);
    };

    window.addEventListener(OPEN_COOKIE_CONSENT_EVENT, handleOpen);
    window.addEventListener(COOKIE_CONSENT_CHANGE_EVENT, handleChange);
    return () => {
      window.removeEventListener(OPEN_COOKIE_CONSENT_EVENT, handleOpen);
      window.removeEventListener(COOKIE_CONSENT_CHANGE_EVENT, handleChange);
    };
  }, []);

  const handleSelect = (choice: CookieConsentStatus) => {
    setCookieConsent(choice);
    setSavedChoice(choice);
    setReopened(false);
    setVisible(false);
  };

  // Lift above the mobile bottom tab bar inside /studio so nothing overlaps
  const bottomClass = location.pathname.startsWith('/studio')
    ? 'bottom-[78px] lg:bottom-4'
    : 'bottom-4';

  return (
    <AnimatePresence>
      {visible && (
        <motion.aside
          key="cookie-consent-banner"
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
          aria-describedby={descId}
          initial={{ opacity: 0, y: 20, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.98 }}
          transition={{ duration: 0.26, ease: EASE_DECEL }}
          className={`fixed start-4 end-4 z-[95] sm:end-auto sm:w-[416px] ${bottomClass}`}
        >
          <motion.div
            exit={{ transition: { duration: 0.16, ease: EASE_ACCEL } }}
            className="rounded-[18px] border-2 border-[#1e242b] bg-[#fcf8e8] p-4 shadow-[4px_4px_0px_#1e242b]"
          >
            <div className="flex items-start gap-3">
              <div
                aria-hidden="true"
                className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-[1.5px] border-[#1e242b] bg-[#ecd66d] text-[#1b2026] shadow-[1.5px_1.5px_0px_#1e242b]"
              >
                <Cookie className="h-[18px] w-[18px]" strokeWidth={2.2} />
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 id={titleId} className="text-sm font-extrabold leading-tight text-[#1b2026]">
                      {t(uiLanguage, 'cookieTitle')}
                    </h2>
                    {savedChoice && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border border-[#1e242b]/30 px-2 py-0.5 text-[10px] font-bold leading-none ${
                          savedChoice === 'accepted'
                            ? 'bg-[#245c43]/12 text-[#1d4d37]'
                            : 'bg-[#e6e3da] text-[#4b515b]'
                        }`}
                      >
                        <Check className="h-2.5 w-2.5" strokeWidth={2.6} />
                        <span>
                          {savedChoice === 'accepted'
                            ? t(uiLanguage, 'cookieStatusAccepted')
                            : t(uiLanguage, 'cookieStatusDenied')}
                        </span>
                      </span>
                    )}
                  </div>

                  {reopened && savedChoice && (
                    <button
                      type="button"
                      onClick={() => {
                        setReopened(false);
                        setVisible(false);
                      }}
                      aria-label={t(uiLanguage, 'close')}
                      className="-m-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#5c636d] transition-colors hover:bg-[#e6e3da] hover:text-[#1b2026] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2347a8] cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <p id={descId} className="text-xs leading-relaxed text-[#4b515b]">
                  {t(uiLanguage, 'cookieDesc')}{' '}
                  <Link
                    to="/privacy"
                    className="font-bold text-[#2347a8] underline decoration-[#2347a8]/45 underline-offset-2 transition-colors hover:decoration-[#2347a8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2347a8]"
                  >
                    {t(uiLanguage, 'cookiePrivacyLink')}
                  </Link>
                  .
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleSelect('denied')}
                className="studio-btn flex h-10 items-center justify-center bg-white px-3.5 text-xs font-extrabold text-[#1b2026] hover:bg-[#f1efe8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2347a8]"
              >
                {t(uiLanguage, 'cookieDeny')}
              </button>
              <button
                type="button"
                onClick={() => handleSelect('accepted')}
                className="studio-btn flex h-10 items-center justify-center bg-[#245c43] px-3.5 text-xs font-extrabold text-white hover:bg-[#1d4d37] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2347a8]"
              >
                {t(uiLanguage, 'cookieAccept')}
              </button>
            </div>
          </motion.div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
};
