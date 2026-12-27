import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Copy, Download, FileImage, FileText, FolderArchive, Lock, Plus, Trash2, X } from 'lucide-react';
import { t } from '../data/i18n';
import {
  exportAllPagesPdf,
  exportAllPagesZip,
  exportAllSpreadsPdf,
  exportAllSpreadsZip,
  exportSinglePagePng,
} from '../engine/exporter';
import {
  checkRateLimit,
  formatWaitTime,
  isTurnstileConfigured,
  verifyTurnstileToken,
} from '../lib/security';
import { useStudioStore } from '../store/useStudioStore';
import { AdSlot } from './AdSlot';
import { TurnstileWidget } from './TurnstileWidget';

export const DocumentsDrawer: React.FC = () => {
  const uiLanguage = useStudioStore((s) => s.uiLanguage);
  const open = useStudioStore((s) => s.isDocumentsOpen);
  const setOpen = useStudioStore((s) => s.setDocumentsOpen);
  const manuscripts = useStudioStore((s) => s.manuscripts);
  const activeId = useStudioStore((s) => s.activeId);
  const selectManuscript = useStudioStore((s) => s.selectManuscript);
  const createManuscript = useStudioStore((s) => s.createManuscript);
  const duplicateManuscript = useStudioStore((s) => s.duplicateManuscript);
  const deleteManuscript = useStudioStore((s) => s.deleteManuscript);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 bg-[#1e242b]/40 backdrop-blur-[1px]"
          />
          <motion.div
            initial={{ x: uiLanguage === 'ar' ? 360 : -360 }}
            animate={{ x: 0 }}
            exit={{ x: uiLanguage === 'ar' ? 360 : -360 }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            className={`fixed top-0 bottom-0 z-50 flex w-full max-w-sm flex-col border-[#1e242b] bg-[#f7f5f0] shadow-2xl ${
              uiLanguage === 'ar' ? 'right-0 border-l-2' : 'left-0 border-r-2'
            }`}
          >
            <div className="flex items-center justify-between border-b-2 border-[#1e242b] px-4 py-3.5">
              <h2 className="text-base font-extrabold">{t(uiLanguage, 'myManuscripts')}</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="studio-btn flex h-8 w-8 items-center justify-center bg-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-3">
              <button
                type="button"
                onClick={() => createManuscript()}
                className="studio-btn flex w-full items-center justify-center gap-2 bg-[#ecd66d] py-2.5 text-sm font-bold text-[#1b2026]"
              >
                <Plus className="h-4 w-4" />
                <span>{t(uiLanguage, 'newManuscript')}</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-2">
              {manuscripts.map((m) => {
                const isSelected = m.id === activeId;
                return (
                  <div
                    key={m.id}
                    onClick={() => selectManuscript(m.id)}
                    className={`group rounded-xl border-2 p-3 transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#1e242b] bg-[#ece7d8] shadow-[2px_2px_0px_#1e242b]'
                        : 'border-[#1e242b]/20 bg-white hover:border-[#1e242b]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-bold text-[#1b2026]">
                          {m.title || t(uiLanguage, 'emptyTitle')}
                        </div>
                        <div className="mt-0.5 line-clamp-2 text-[11px] text-[#5c636d]">
                          {m.content.replace(/[#>*_`]/g, '').slice(0, 90) || t(uiLanguage, 'emptyPreview')}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            duplicateManuscript(m.id);
                          }}
                          title={t(uiLanguage, 'duplicate')}
                          className="rounded-lg p-1.5 text-[#5c636d] hover:bg-black/5 hover:text-[#1b2026] cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        {manuscripts.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteManuscript(m.id);
                            }}
                            title={t(uiLanguage, 'delete')}
                            className="rounded-lg p-1.5 text-[#5c636d] hover:bg-[#fde8e8] hover:text-[#8e222e] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

export const ExportModal: React.FC = () => {
  const uiLanguage = useStudioStore((s) => s.uiLanguage);
  const open = useStudioStore((s) => s.isExportOpen);
  const setOpen = useStudioStore((s) => s.setExportOpen);
  const currentPage = useStudioStore((s) => s.currentPage);
  const totalPages = useStudioStore((s) => s.totalPages);
  const active = useStudioStore((s) =>
    s.manuscripts.find((m) => m.id === s.activeId) ?? s.manuscripts[0]
  );
  const getAllFaces = useStudioStore((s) => s.getAllFaces);
  const markActiveExported = useStudioStore((s) => s.markActiveExported);

  const [scale, setScale] = useState(2);
  const [asSpread, setAsSpread] = useState(false);
  const [busy, setBusy] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [progress, setProgress] = useState<{ cur: number; total: number } | null>(null);
  const [securityError, setSecurityError] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaReset, setCaptchaReset] = useState(0);

  useEffect(() => {
    if (!open) {
      setCountdown(0);
      setBusy(false);
      setProgress(null);
      setSecurityError(null);
      setCaptchaToken('');
    }
  }, [open]);

  const face = getAllFaces().find((f) => f.id === active.typography.faceId) ?? getAllFaces()[0];

  const runExport = async (kind: 'png' | 'zip' | 'pdf') => {
    setSecurityError(null);

    const rate = checkRateLimit('export');
    if (!rate.allowed) {
      setSecurityError(
        `${t(uiLanguage, 'rateLimitedTitle')}: ${t(uiLanguage, 'rateLimitedPrefix')} ${formatWaitTime(rate.retryAfterSeconds, uiLanguage)} ${t(uiLanguage, 'rateLimitedSuffix')}`
      );
      return;
    }

    if (isTurnstileConfigured && !captchaToken) {
      setSecurityError(t(uiLanguage, 'turnstileRequired'));
      return;
    }

    setBusy(true);
    setProgress(null);

    if (isTurnstileConfigured) {
      const verification = await verifyTurnstileToken(captchaToken, 'export');
      if (!verification.ok) {
        setBusy(false);
        setCaptchaToken('');
        setCaptchaReset((n) => n + 1);
        setSecurityError(
          verification.error === 'rate_limited' && verification.retryAfter
            ? `${t(uiLanguage, 'rateLimitedTitle')}: ${t(uiLanguage, 'rateLimitedPrefix')} ${formatWaitTime(verification.retryAfter, uiLanguage)} ${t(uiLanguage, 'rateLimitedSuffix')}`
            : t(uiLanguage, 'turnstileFailed')
        );
        return;
      }
    }

    setCountdown(5);

    // Run respectful 5-second Export Wait ad countdown alongside local rendering
    const timerPromise = new Promise<void>((resolve) => {
      let remaining = 5;
      const iv = window.setInterval(() => {
        remaining -= 1;
        setCountdown(Math.max(0, remaining));
        if (remaining <= 0) {
          window.clearInterval(iv);
          resolve();
        }
      }, 1000);
    });

    try {
      await timerPromise;
      if (kind === 'png') {
        await exportSinglePagePng(active, face, currentPage - 1, scale);
      } else if (kind === 'zip') {
        if (asSpread) {
          await exportAllSpreadsZip(active, face, Math.min(scale, 2), (cur, total) => setProgress({ cur, total }));
        } else {
          await exportAllPagesZip(active, face, scale, (cur, total) => setProgress({ cur, total }));
        }
      } else {
        if (asSpread) {
          await exportAllSpreadsPdf(active, face, Math.min(scale, 2), (cur, total) => setProgress({ cur, total }));
        } else {
          await exportAllPagesPdf(active, face, scale, (cur, total) => setProgress({ cur, total }));
        }
      }
      markActiveExported();
      setOpen(false);
    } finally {
      setBusy(false);
      setCountdown(0);
      setProgress(null);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !busy && setOpen(false)}
            className="absolute inset-0 bg-[#1e242b]/45 backdrop-blur-xs"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="studio-card relative z-10 w-full max-w-md overflow-hidden p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-extrabold text-[#1b2026]">
                  {t(uiLanguage, 'exportTitle')}
                </h2>
                <p className="text-xs text-[#5c636d]">{t(uiLanguage, 'exportSubtitle')}</p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setOpen(false)}
                className="studio-btn flex h-8 w-8 items-center justify-center bg-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Quality selector */}
            <div className="space-y-1.5">
              <div className="text-xs font-bold">{t(uiLanguage, 'quality')}</div>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { s: 1.5, label: t(uiLanguage, 'standard') },
                  { s: 2, label: t(uiLanguage, 'high') },
                  { s: 3, label: t(uiLanguage, 'ultra') },
                ].map((opt) => (
                  <button
                    key={opt.s}
                    type="button"
                    disabled={busy}
                    onClick={() => setScale(opt.s)}
                    className={`rounded-xl border-2 px-2 py-2 text-[11px] font-bold transition-all cursor-pointer ${
                      scale === opt.s
                        ? 'border-[#1e242b] bg-[#ecd66d] shadow-[2px_2px_0px_#1e242b]'
                        : 'border-[#1e242b]/25 bg-white hover:border-[#1e242b]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Single pages vs Open-book spreads */}
            <div className="space-y-1.5">
              <div className="text-xs font-bold">{t(uiLanguage, 'exportLayout')}</div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setAsSpread(false)}
                  className={`rounded-xl border-2 px-2 py-2 text-[11px] font-bold transition-all cursor-pointer ${
                    !asSpread
                      ? 'border-[#1e242b] bg-[#ecd66d] shadow-[2px_2px_0px_#1e242b]'
                      : 'border-[#1e242b]/25 bg-white hover:border-[#1e242b]'
                  }`}
                >
                  {t(uiLanguage, 'exportLayoutSingle')}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setAsSpread(true)}
                  className={`rounded-xl border-2 px-2 py-2 text-[11px] font-bold transition-all cursor-pointer ${
                    asSpread
                      ? 'border-[#1e242b] bg-[#ecd66d] shadow-[2px_2px_0px_#1e242b]'
                      : 'border-[#1e242b]/25 bg-white hover:border-[#1e242b]'
                  }`}
                >
                  {t(uiLanguage, 'exportLayoutSpread')}
                </button>
              </div>
            </div>

            {/* Cloudflare Turnstile human verification */}
            <TurnstileWidget
              action="export"
              resetSignal={captchaReset}
              onVerify={(token) => {
                setCaptchaToken(token);
                setSecurityError(null);
              }}
              onExpire={() => setCaptchaToken('')}
              onError={() => setCaptchaToken('')}
            />

            {securityError && (
              <p className="rounded-lg border border-[#8e222e]/40 bg-[#fde8e8] px-3 py-2 text-xs font-medium text-[#8e222e]">
                {securityError}
              </p>
            )}

            {/* Action cards */}
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => runExport('pdf')}
                className="studio-btn flex w-full items-center gap-3 bg-[#245c43] px-4 py-3 text-start text-white hover:bg-[#1d4d37]"
              >
                <FileText className="h-5 w-5 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold">{t(uiLanguage, 'exportPdf')}</div>
                  <div className="text-[11px] text-white/80">
                    {totalPages} {t(uiLanguage, totalPages === 1 ? 'pageLower' : 'pagesLower')} · {t(uiLanguage, 'exportPdfMeta')}
                  </div>
                </div>
                <Download className="h-4 w-4 shrink-0" />
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => runExport('zip')}
                className="studio-btn flex w-full items-center gap-3 bg-white px-4 py-3 text-start text-[#1b2026]"
              >
                <FolderArchive className="h-5 w-5 shrink-0 text-[#2347a8]" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold">{t(uiLanguage, 'exportAllZip')}</div>
                  <div className="text-[11px] text-[#5c636d]">
                    {totalPages} {t(uiLanguage, 'exportZipMeta')}
                  </div>
                </div>
                <Download className="h-4 w-4 shrink-0" />
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => runExport('png')}
                className="studio-btn flex w-full items-center gap-3 bg-white px-4 py-3 text-start text-[#1b2026]"
              >
                <FileImage className="h-5 w-5 shrink-0 text-[#8e222e]" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold">{t(uiLanguage, 'exportCurrentPng')}</div>
                  <div className="text-[11px] text-[#5c636d]">
                    {t(uiLanguage, 'page')} {currentPage} {t(uiLanguage, 'of')} {totalPages}
                  </div>
                </div>
                <Download className="h-4 w-4 shrink-0" />
              </button>
            </div>

            {busy && (
              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between text-xs font-bold text-[#245c43]">
                  <span>
                    {countdown > 0
                      ? `${t(uiLanguage, 'preparingDownload')} ${countdown}s…`
                      : t(uiLanguage, 'exporting')}
                  </span>
                  {progress && (
                    <span>
                      {progress.cur} / {progress.total}
                    </span>
                  )}
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full border border-[#1e242b] bg-[#ebe7dc]">
                  <div
                    className="h-full bg-[#ecd66d] transition-all duration-300"
                    style={{
                      width:
                        countdown > 0
                          ? `${Math.round(((5 - countdown) / 5) * 100)}%`
                          : progress
                            ? `${Math.round((progress.cur / progress.total) * 100)}%`
                            : '60%',
                    }}
                  />
                </div>
              </div>
            )}

            {/* Respectful Export Wait Ad Slot */}
            <AdSlot
              slotId={import.meta.env.VITE_ADSENSE_SLOT_EXPORT as string | undefined}
              format="export-banner"
            />
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export const AuthPromptModal: React.FC = () => {
  const uiLanguage = useStudioStore((s) => s.uiLanguage);
  const reason = useStudioStore((s) => s.authPromptReason);
  const closeAuthPrompt = useStudioStore((s) => s.closeAuthPrompt);

  return (
    <AnimatePresence>
      {reason && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeAuthPrompt}
            className="absolute inset-0 bg-[#1e242b]/45 backdrop-blur-xs"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="studio-card relative z-10 w-full max-w-sm p-6 text-center space-y-4"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[#1e242b] bg-[#ecd66d] shadow-[2px_2px_0px_#1e242b]">
              <Lock className="h-5 w-5 text-[#1b2026]" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-extrabold text-[#1b2026]">
                {t(uiLanguage, 'authPromptTitle')}
              </h2>
              <p className="text-xs leading-relaxed text-[#5c636d]">{reason}</p>
              <p className="text-[11px] font-bold text-[#245c43]">
                {t(uiLanguage, 'authPromptFreeNote')}
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <Link
                to="/auth?next=/studio"
                onClick={closeAuthPrompt}
                className="studio-btn w-full bg-[#245c43] py-2.5 text-sm font-extrabold text-white hover:bg-[#1d4d37]"
              >
                {t(uiLanguage, 'authPromptCta')}
              </Link>
              <button
                type="button"
                onClick={closeAuthPrompt}
                className="studio-btn w-full bg-white py-2 text-xs font-bold text-[#5c636d]"
              >
                {t(uiLanguage, 'authPromptDismiss')}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
