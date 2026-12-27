import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, PenLine } from 'lucide-react';
import { HANDWRITING_FACES, INK_COLORS } from '../data/catalog';
import { t } from '../data/i18n';
import { useStudioStore } from '../store/useStudioStore';

const HERO_MAX_LENGTH = 140;
const HERO_FACE_IDS = ['caveat', 'kalam', 'aref-ruqaa', 'playpen-sans-arabic'] as const;
const ARABIC_CHAR_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;
const WRITE_ON_DURATION_MS = 1050;

function hasArabicText(value: string): boolean {
  return ARABIC_CHAR_RE.test(value);
}

function getPreviewFontSize(length: number, isArabic: boolean): string {
  if (length <= 36) return isArabic ? '24px' : '28px';
  if (length <= 75) return isArabic ? '21px' : '24px';
  if (length <= 110) return isArabic ? '18.5px' : '21px';
  return isArabic ? '16.5px' : '18.5px';
}

export const HeroSection: React.FC = () => {
  const uiLanguage = useStudioStore((s) => s.uiLanguage);
  const updateActiveContent = useStudioStore((s) => s.updateActiveContent);
  const selectFace = useStudioStore((s) => s.selectFace);
  const updateTypography = useStudioStore((s) => s.updateTypography);

  const isAr = uiLanguage === 'ar';
  const accentFont = isAr ? 'inherit' : "'Caveat', cursive";
  const defaultSample = t(uiLanguage, 'heroSampleText');

  const [typedText, setTypedText] = useState<string | null>(null);
  const [selectedFaceId, setSelectedFaceId] = useState<string>(isAr ? 'aref-ruqaa' : 'caveat');
  const [inkColor, setInkColor] = useState<string>('#193b8f');
  const [writeOnCount, setWriteOnCount] = useState<number | null>(null);
  const userEditedRef = useRef(false);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const heroFaces = useMemo(
    () =>
      HERO_FACE_IDS.map((id) => HANDWRITING_FACES.find((f) => f.id === id)).filter(
        (f): f is (typeof HANDWRITING_FACES)[number] => Boolean(f)
      ),
    []
  );

  // Sync default face when switching UI language (unless user already typed custom text)
  useEffect(() => {
    if (!userEditedRef.current) {
      setSelectedFaceId(isAr ? 'aref-ruqaa' : 'caveat');
    }
  }, [isAr]);

  // One short write-on animation on initial load; stops on typing & skips for reduced motion
  useEffect(() => {
    if (userEditedRef.current) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setWriteOnCount(null);
      return;
    }

    const fullText = defaultSample;
    const total = fullText.length;
    if (total === 0) return;

    const start = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      if (userEditedRef.current) {
        setWriteOnCount(null);
        return;
      }
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / WRITE_ON_DURATION_MS);
      const nextCount = Math.max(1, Math.round(progress * total));
      setWriteOnCount(nextCount);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        setWriteOnCount(null);
      }
    };

    setWriteOnCount(1);
    rafId = window.requestAnimationFrame(step);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [defaultSample]);

  const rawText = typedText ?? defaultSample;
  const textIsArabic = hasArabicText(rawText);
  const selectedFace = heroFaces.find((f) => f.id === selectedFaceId) ?? heroFaces[0];

  // Guarantee Arabic text always renders with an Arabic-capable handwriting font
  const effectiveFace = useMemo(() => {
    if (!textIsArabic) return selectedFace;
    if (selectedFace.script === 'arabic' || selectedFace.script === 'both') return selectedFace;
    return heroFaces.find((f) => f.id === 'aref-ruqaa') ?? selectedFace;
  }, [textIsArabic, selectedFace, heroFaces]);

  const previewText =
    writeOnCount !== null && typedText === null ? rawText.slice(0, writeOnCount) : rawText;

  const isWritingOn = writeOnCount !== null && typedText === null;
  const primaryInks = useMemo(() => INK_COLORS.filter((c) => c.isPrimary), []);
  const previewFontSize = getPreviewFontSize(rawText.length, textIsArabic);

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    userEditedRef.current = true;
    setWriteOnCount(null);
    const next = e.target.value.slice(0, HERO_MAX_LENGTH);
    setTypedText(next);
  };

  const handleOpenStudio = () => {
    const content = rawText.trim();
    if (content) {
      updateActiveContent(content);
    }
    selectFace(effectiveFace.id);
    updateTypography({ inkColor });
  };

  return (
    <section
      id="hero"
      className="relative z-10 mx-auto w-full max-w-6xl px-4 sm:px-6 pt-7 pb-10 sm:pt-10 sm:pb-12 lg:pt-12 lg:pb-14"
    >
      {/* Desktop 2-col: copy+input left, notebook right. Mobile order: headline -> input -> preview -> CTA */}
      <div className="grid items-center gap-6 lg:gap-10 lg:grid-cols-[1.08fr_0.92fr] lg:grid-rows-[auto_auto_auto]">
        {/* 1. Headline & Short Subtitle */}
        <div className="order-1 lg:col-start-1 lg:row-start-1 lg:self-end space-y-3">
          <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-extrabold leading-[1.12] tracking-tight text-[#1b2026] text-balance">
            {t(uiLanguage, 'heroTitleBefore')}{' '}
            <span
              className="relative inline-block text-[#2347a8]"
              style={{ fontFamily: accentFont, fontSize: isAr ? '1em' : '1.2em' }}
            >
              {t(uiLanguage, 'heroTitleHighlight')}
              <svg
                aria-hidden="true"
                viewBox="0 0 220 16"
                preserveAspectRatio="none"
                className="pointer-events-none absolute -left-1 -right-1 -bottom-1.5 h-3.5 w-[calc(100%+0.5rem)] -z-10 overflow-visible"
              >
                <path
                  d="M4 11 C 48 5, 118 4, 216 9"
                  fill="none"
                  stroke="#ecd66d"
                  strokeWidth="9"
                  strokeLinecap="round"
                  pathLength="1"
                  className="hero-underline-path"
                />
              </svg>
            </span>{' '}
            {t(uiLanguage, 'heroTitleAfter')}
          </h1>

          <p className="max-w-lg text-sm sm:text-base text-[#454b54] leading-relaxed">
            {t(uiLanguage, 'heroDesc')}
          </p>
        </div>

        {/* 2. Live Type-to-Handwriting Input Controls */}
        <div
          id="try"
          className="order-2 lg:col-start-1 lg:row-start-2 scroll-mt-24 studio-card-sm bg-[#f7f5f0] p-3.5 sm:p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="hero-handwriting-input"
              className="flex items-center gap-1.5 text-xs font-extrabold text-[#1b2026]"
            >
              <PenLine className="h-3.5 w-3.5 text-[#2347a8]" aria-hidden="true" />
              <span>{t(uiLanguage, 'heroInputLabel')}</span>
            </label>
            <span
              dir="ltr"
              className={`text-[11px] font-bold tabular-nums ${
                rawText.length >= HERO_MAX_LENGTH ? 'text-[#8e222e]' : 'text-[#5c636d]'
              }`}
              aria-live="polite"
            >
              {rawText.length}/{HERO_MAX_LENGTH}
            </span>
          </div>

          <textarea
            ref={inputRef}
            id="hero-handwriting-input"
            name="hero-handwriting-input"
            value={rawText}
            onChange={handleTextChange}
            onFocus={() => {
              if (isWritingOn) {
                userEditedRef.current = true;
                setWriteOnCount(null);
              }
            }}
            maxLength={HERO_MAX_LENGTH}
            rows={2}
            dir="auto"
            autoComplete="off"
            placeholder={t(uiLanguage, 'heroInputPlaceholder')}
            className="w-full resize-none rounded-xl border-2 border-[#1e242b] bg-white px-3 py-2 text-sm leading-relaxed text-[#1b2026] placeholder:text-[#7a818c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2347a8]"
          />

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t(uiLanguage, 'miniStudioHandwritingLabel')}>
              {heroFaces.map((face) => {
                const isActive = effectiveFace.id === face.id;
                const isArabicFace = face.script === 'arabic' || face.script === 'both';
                const disabledForArabic = textIsArabic && !isArabicFace;
                return (
                  <button
                    key={face.id}
                    type="button"
                    aria-pressed={isActive}
                    disabled={disabledForArabic}
                    onClick={() => setSelectedFaceId(face.id)}
                    title={disabledForArabic ? t(uiLanguage, 'heroArabicFontHint') : face.name}
                    className={`hero-pill rounded-lg border-2 px-2.5 py-1 text-sm leading-tight cursor-pointer ${
                      isActive
                        ? 'border-[#1e242b] bg-[#ecd66d] text-[#1b2026] shadow-[2px_2px_0px_#1e242b]'
                        : disabledForArabic
                          ? 'border-[#1e242b]/15 bg-white/50 text-[#7a818c] cursor-not-allowed'
                          : 'border-[#1e242b]/30 bg-white text-[#1b2026] hover:border-[#1e242b]'
                    }`}
                    style={{ fontFamily: face.family }}
                  >
                    {face.name}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-0.5" role="group" aria-label={t(uiLanguage, 'ink')}>
              {primaryInks.map((c) => {
                const isSelected = inkColor === c.hex;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setInkColor(c.hex)}
                    aria-label={isAr ? c.nameAr : c.name}
                    aria-pressed={isSelected}
                    title={isAr ? c.nameAr : c.name}
                    className="hero-swatch flex h-8 w-8 items-center justify-center rounded-full cursor-pointer"
                  >
                    <span
                      aria-hidden="true"
                      className={`block h-5 w-5 rounded-full border-2 ${
                        isSelected
                          ? 'scale-110 border-[#1e242b] ring-2 ring-[#ecd66d]'
                          : 'border-white'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {textIsArabic && selectedFace.script === 'latin' && (
            <p className="text-[11px] font-semibold text-[#2347a8]" aria-live="polite">
              {t(uiLanguage, 'heroArabicAutoSwitched')}
            </p>
          )}
        </div>

        {/* 3. Notebook Preview Mockup (Order 3 on mobile, Right column spanning rows on desktop) */}
        <div className="order-3 lg:col-start-2 lg:row-span-3 relative mx-auto w-full max-w-[330px] sm:max-w-[360px] lg:max-w-[380px]">
          <div className="hero-notebook-card studio-card overflow-hidden bg-white p-2">
            <div className="relative overflow-hidden rounded-xl border border-[#1e242b]/25">
              <picture>
                <source
                  type="image/avif"
                  srcSet="/mockups/spiral-hand-400.avif 400w, /mockups/spiral-hand-800.avif 800w"
                  sizes="(max-width: 639px) 330px, (max-width: 1023px) 360px, 380px"
                />
                <source
                  type="image/webp"
                  srcSet="/mockups/spiral-hand-400.webp 400w, /mockups/spiral-hand-800.webp 800w"
                  sizes="(max-width: 639px) 330px, (max-width: 1023px) 360px, 380px"
                />
                <img
                  src="/mockups/spiral-hand.jpg"
                  alt={t(uiLanguage, 'heroMockupAlt')}
                  width={840}
                  height={1120}
                  fetchPriority="high"
                  loading="eager"
                  className="block w-full aspect-[3/4] object-cover"
                />
              </picture>
              <div
                dir={textIsArabic ? 'rtl' : 'ltr'}
                className="pointer-events-none absolute inset-x-[17%] top-[17%] bottom-[20%] overflow-hidden whitespace-pre-wrap break-words mix-blend-multiply"
                style={{
                  fontFamily: effectiveFace.family,
                  color: inkColor,
                  fontSize: previewFontSize,
                  lineHeight: textIsArabic ? 1.68 : 1.4,
                  textAlign: textIsArabic ? 'right' : 'left',
                }}
              >
                {previewText ? (
                  <>
                    <span>{previewText}</span>
                    {isWritingOn && (
                      <span
                        aria-hidden="true"
                        className="hero-ink-caret inline-block align-baseline ms-0.5 h-[0.95em] w-[2px] rounded-full"
                        style={{ backgroundColor: inkColor }}
                      />
                    )}
                  </>
                ) : (
                  <span className="opacity-45">{t(uiLanguage, 'miniStudioPlaceholder')}</span>
                )}
              </div>
            </div>
          </div>

          <span
            dir="ltr"
            className="pointer-events-none absolute -top-2.5 -end-2 z-20 rounded-lg border-2 border-[#1e242b] bg-[#ecd66d] px-2.5 py-0.5 text-[11px] font-extrabold shadow-[2px_2px_0px_#1e242b] rotate-2"
          >
            {t(uiLanguage, 'heroBadgeFormats')}
          </span>
          <span
            className="pointer-events-none absolute -bottom-2.5 -start-2 z-20 rounded-lg border-2 border-[#1e242b] bg-white px-2.5 py-0.5 text-[11px] font-extrabold shadow-[2px_2px_0px_#1e242b] -rotate-2"
          >
            {t(uiLanguage, 'heroBadgeLangs')}
          </span>
        </div>

        {/* 4. Single Primary CTA (Order 4 on mobile, Left column bottom on desktop) */}
        <div className="order-4 lg:col-start-1 lg:row-start-3 lg:self-start flex flex-wrap items-center gap-3 pt-1">
          <Link
            to="/studio"
            onClick={handleOpenStudio}
            className="studio-btn inline-flex items-center gap-2 bg-[#245c43] px-6 py-3 text-sm sm:text-base font-extrabold text-white hover:bg-[#1d4d37]"
          >
            <span>{t(uiLanguage, 'heroCtaPrimary')}</span>
            <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
};
