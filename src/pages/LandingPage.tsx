import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { animate, motion } from 'framer-motion';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  FileUp,
  Globe,
  Languages,
  Lock,
  Pause,
  Play,
  Upload,
} from 'lucide-react';
import { AdSlot } from '../components/AdSlot';
import { BrandMark } from '../components/BrandMark';
import { HeroSection } from '../components/HeroSection';
import { CursorDeskGlow, RevealOnScroll } from '../components/MotionPrimitives';
import { StudioDemoSection } from '../components/StudioDemoSection';
import { UserAvatar } from '../components/UserAvatar';
import {
  FLAT_PAPER_OPTIONS,
  HANDWRITING_FACES,
  INK_COLORS,
  MOCKUP_PAPER_OPTIONS,
} from '../data/catalog';
import { LANDING_LISTS, t } from '../data/i18n';
import { openCookiePreferences } from '../lib/cookieConsent';
import { SITE_HOST } from '../config/site';
import { useSeoMeta } from '../lib/seo';
import { useStudioStore } from '../store/useStudioStore';

export const LandingPage: React.FC = () => {
  const uiLanguage = useStudioStore((s) => s.uiLanguage);
  const setUiLanguage = useStudioStore((s) => s.setUiLanguage);
  const user = useStudioStore((s) => s.user);

  // The URL decides the landing language: "/" is English, "/ar" is Arabic.
  const location = useLocation();
  const navigate = useNavigate();
  const routeLang = location.pathname.startsWith('/ar') ? 'ar' : 'en';
  const chosenLang = (location.state as { lang?: 'en' | 'ar' } | null)?.lang;

  useEffect(() => {
    if (uiLanguage === routeLang) return;
    if (chosenLang === routeLang) {
      // Explicit toggle click: save the preference
      setUiLanguage(routeLang);
    } else if (routeLang === 'ar') {
      // Direct visit to /ar: apply without writing to storage
      useStudioStore.setState({ uiLanguage: 'ar' });
    } else {
      navigate('/ar', { replace: true });
    }
  }, [uiLanguage, routeLang, chosenLang, setUiLanguage, navigate]);

  useSeoMeta({
    title: t(routeLang, 'landingSeoTitle'),
    description: t(routeLang, 'landingSeoDesc'),
    canonicalPath: routeLang === 'ar' ? '/ar' : '/',
  });

  const lists = LANDING_LISTS[uiLanguage];
  const isAr = uiLanguage === 'ar';
  const accentFont = isAr ? 'inherit' : "'Caveat', cursive";

  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [marqueePaused, setMarqueePaused] = useState(false);
  const [activeNav, setActiveNav] = useState<string>('');
  const [hoveredNav, setHoveredNav] = useState<string | null>(null);

  const fontCount = HANDWRITING_FACES.length;
  const inkCount = INK_COLORS.length;
  const paperCount = FLAT_PAPER_OPTIONS.length + MOCKUP_PAPER_OPTIONS.length;

  const scrollToSection = (e: React.MouseEvent<HTMLAnchorElement>, sectionId: string) => {
    e.preventDefault();
    const el = document.getElementById(sectionId);
    if (!el) return;
    setActiveNav(sectionId);
    const headerOffset = 72;
    const targetY = Math.max(0, el.getBoundingClientRect().top + window.scrollY - headerOffset);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      window.scrollTo(0, targetY);
      return;
    }
    animate(window.scrollY, targetY, {
      duration: 0.72,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => window.scrollTo(0, latest),
    });
  };

  return (
    <div className="relative min-h-screen flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:start-2 focus:z-50 focus:rounded-lg focus:border-2 focus:border-[#1e242b] focus:bg-[#ecd66d] focus:px-3 focus:py-2 focus:text-sm focus:font-bold focus:text-[#1b2026]"
      >
        {t(uiLanguage, 'skipToMain')}
      </a>
      <CursorDeskGlow />
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b-2 border-[#1e242b] bg-[#f7f5f0]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            to={user ? '/home' : '/'}
            className="flex items-center gap-2 shrink-0"
            title={user ? t(uiLanguage, 'navHome') : t(uiLanguage, 'brand')}
          >
            <BrandMark className="h-9 w-9" />
            <span className="text-lg font-extrabold tracking-tight text-[#1b2026]">
              {t(uiLanguage, 'brand')}
            </span>
          </Link>

          <nav
            onPointerLeave={() => setHoveredNav(null)}
            className="hidden md:flex items-center gap-1 text-sm font-bold text-[#1b2026]"
          >
            {[
              { id: 'try', label: t(uiLanguage, 'navLivePreview') },
              { id: 'how', label: t(uiLanguage, 'navHowItWorks') },
              { id: 'free', label: t(uiLanguage, 'navWhyFree') },
              { id: 'faq', label: t(uiLanguage, 'navFaq') },
            ].map((link) => {
              const highlighted = (hoveredNav ?? activeNav) === link.id;
              return (
                <a
                  key={link.id}
                  href={`#${link.id}`}
                  onClick={(e) => scrollToSection(e, link.id)}
                  onPointerEnter={() => setHoveredNav(link.id)}
                  className="relative px-3 py-1.5 rounded-full transition-colors hover:text-[#2347a8]"
                >
                  {highlighted && (
                    <motion.span
                      layoutId="nav-active-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 -z-10 rounded-full bg-[#ecd66d]/65 border border-[#1e242b]/25"
                    />
                  )}
                  <span className="relative z-10">{link.label}</span>
                </a>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              to={routeLang === 'en' ? '/ar' : '/'}
              state={{ lang: routeLang === 'en' ? 'ar' : 'en' }}
              className="studio-btn flex items-center gap-1 bg-white px-2.5 py-1.5 text-xs font-bold"
              title={t(uiLanguage, 'switchLang')}
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{routeLang === 'en' ? 'العربية' : 'EN'}</span>
            </Link>
            <Link
              to={user ? '/profile' : '/auth'}
              className="studio-btn flex items-center gap-1.5 bg-white px-3 py-1.5 text-xs sm:text-sm font-bold text-[#1b2026]"
            >
              {user && (
                <UserAvatar
                  avatarUrl={user.avatarUrl}
                  name={user.name}
                  className="h-5 w-5"
                  iconClassName="h-3.5 w-3.5"
                />
              )}
              <span>{user ? user.name.split(' ')[0] : t(uiLanguage, 'signIn')}</span>
            </Link>
            <Link
              to="/studio"
              className="studio-btn flex items-center gap-1.5 bg-[#245c43] px-3 sm:px-4 py-1.5 text-xs sm:text-sm font-bold text-white hover:bg-[#1d4d37]"
            >
              <span>{t(uiLanguage, 'openStudio')}</span>
              <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" className="flex-1">
      {/* Hero Section (live type-to-handwriting centerpiece) */}
      <HeroSection />

      {/* Dark Marquee Feature Strip (pauses on hover/focus + explicit toggle) */}
      <div
        dir="ltr"
        className="marquee-container relative flex items-center border-y-2 border-[#1e242b] bg-[#1b2026] text-[#ecd66d]"
      >
        <div className="flex-1 overflow-hidden py-2.5">
          <div
            className={`marquee-track gap-10 text-base font-semibold tracking-wide ${
              marqueePaused ? 'is-paused' : ''
            }`}
            style={{ fontFamily: accentFont }}
          >
            {[...lists.marquee, ...lists.marquee].map((item, i) => (
              <span key={i} dir={isAr ? 'rtl' : 'ltr'} className="whitespace-nowrap">
                ✦ {item}
              </span>
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMarqueePaused((p) => !p)}
          aria-pressed={marqueePaused}
          aria-label={t(uiLanguage, marqueePaused ? 'marqueePlay' : 'marqueePause')}
          title={t(uiLanguage, marqueePaused ? 'marqueePlay' : 'marqueePause')}
          className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center border-s border-[#ecd66d]/25 bg-[#1b2026] text-[#ecd66d] hover:bg-[#2a313a] cursor-pointer"
        >
          {marqueePaused ? (
            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
          ) : (
            <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Real Studio Counts Strip (moved out of Hero) */}
      <section className="relative z-10 mx-auto w-full max-w-5xl px-4 sm:px-6 pt-8 pb-6">
        <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-3 border-b border-[#1e242b]/15 pb-7">
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold tabular-nums text-[#1b2026]">
              {fontCount}
            </span>
            <span className="text-xs sm:text-sm font-semibold text-[#5c636d]">
              {t(uiLanguage, 'statFonts')}
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold tabular-nums text-[#1b2026]">
              {inkCount}
            </span>
            <span className="text-xs sm:text-sm font-semibold text-[#5c636d]">
              {t(uiLanguage, 'statInks')}
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold tabular-nums text-[#1b2026]">
              {paperCount}
            </span>
            <span className="text-xs sm:text-sm font-semibold text-[#5c636d]">
              {t(uiLanguage, 'statMockups')}
            </span>
          </div>
        </div>
      </section>

      {/* Studio Demo Video */}
      <StudioDemoSection />

      {/* Respectful Landing Ad Slot (collapses with zero gap when hidden/unfilled) */}
      <AdSlot
        slotId={import.meta.env.VITE_ADSENSE_SLOT_LANDING as string | undefined}
        format="horizontal"
        containerClassName="mx-auto w-full max-w-4xl px-4 sm:px-6 pb-10"
      />

      {/* How It Works — Horizontal Editorial Timeline */}
      <section id="how" className="relative z-10 scroll-mt-20 mx-auto w-full max-w-5xl px-4 sm:px-6 py-10">
        <RevealOnScroll>
          <h2 className="mb-8 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1b2026] text-balance">
            {t(uiLanguage, 'howTitle')}
          </h2>
        </RevealOnScroll>
        <ol className="relative grid gap-8 md:grid-cols-3 md:gap-6">
          <div
            aria-hidden="true"
            className="hidden md:block absolute top-5 inset-x-10 border-t-2 border-dashed border-[#1e242b]/30"
          />
          {[
            {
              n: '1',
              title: t(uiLanguage, 'howStep1Title'),
              desc: t(uiLanguage, 'howStep1Desc'),
              badgeBg: 'bg-white',
            },
            {
              n: '2',
              title: t(uiLanguage, 'howStep2Title'),
              desc: t(uiLanguage, 'howStep2Desc'),
              badgeBg: 'bg-[#ecd66d]',
            },
            {
              n: '3',
              title: t(uiLanguage, 'howStep3Title'),
              desc: t(uiLanguage, 'howStep3Desc'),
              badgeBg: 'bg-[#245c43] text-white',
            },
          ].map((step, i) => (
            <li key={step.n} className="relative">
              <RevealOnScroll delay={i * 0.06} className="flex md:flex-col items-start gap-4 md:gap-3">
                <span
                  className={`relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-[#1e242b] ${step.badgeBg} text-xl font-bold shadow-[2px_2px_0px_#1e242b]`}
                  style={{ fontFamily: accentFont }}
                >
                  {step.n}
                </span>
                <div className="space-y-1.5 pt-0.5 md:pt-1">
                  <h3 className="text-base sm:text-lg font-extrabold text-[#1b2026]">
                    {step.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[#4b515b] max-w-[34ch]">
                    {step.desc}
                  </p>
                </div>
              </RevealOnScroll>
            </li>
          ))}
        </ol>
      </section>

      {/* Feature Highlights — Asymmetric Split Layout */}
      <section className="relative z-10 mx-auto w-full max-w-5xl px-4 sm:px-6 py-10">
        <RevealOnScroll>
          <h2 className="mb-6 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1b2026] text-balance">
            {t(uiLanguage, 'featuresTitle')}
          </h2>
        </RevealOnScroll>
        <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr] items-stretch">
          {/* Featured bilingual panel */}
          <RevealOnScroll className="h-full">
            <div className="studio-card studio-card-press h-full bg-[#fcfbf7] p-6 flex flex-col justify-between gap-5">
              <div className="space-y-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#1e242b] bg-[#e7eefb]">
                  <Languages className="h-5 w-5 text-[#2347a8]" aria-hidden="true" />
                </div>
                <h3 className="text-xl font-extrabold text-[#1b2026]">
                  {t(uiLanguage, 'feat1Title')}
                </h3>
                <p className="text-sm leading-relaxed text-[#4b515b] max-w-md">
                  {t(uiLanguage, 'feat1Desc')}
                </p>
              </div>

              <div className="rounded-xl border-2 border-[#1e242b]/80 bg-white p-4 space-y-2">
                <p
                  dir="ltr"
                  className="text-xl leading-snug text-[#193b8f]"
                  style={{ fontFamily: "'Caveat', cursive" }}
                >
                  Data travels through fiber or radio waves.
                </p>
                <div className="border-t border-dashed border-[#1e242b]/20" />
                <p
                  dir="rtl"
                  className="text-lg leading-relaxed text-[#245c43]"
                  style={{ fontFamily: "'Aref Ruqaa', serif" }}
                >
                  تنتقل البيانات عبر الألياف الضوئية أو الموجات اللاسلكية.
                </p>
              </div>
            </div>
          </RevealOnScroll>

          {/* Stacked compact editorial rows */}
          <div className="flex flex-col gap-4 justify-between">
            {[
              {
                icon: <FileUp className="h-5 w-5 text-[#2347a8]" aria-hidden="true" />,
                iconBg: 'bg-[#e7eefb]',
                title: t(uiLanguage, 'feat2Title'),
                desc: t(uiLanguage, 'feat2Desc'),
              },
              {
                icon: <Upload className="h-5 w-5 text-[#8e222e]" aria-hidden="true" />,
                iconBg: 'bg-[#fdeced]',
                title: t(uiLanguage, 'feat3Title'),
                desc: t(uiLanguage, 'feat3Desc'),
              },
            ].map((feat, i) => (
              <RevealOnScroll key={feat.title} delay={(i + 1) * 0.06} className="flex-1">
                <div className="studio-card-sm studio-card-press h-full p-5 flex items-start gap-4 bg-white">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#1e242b] ${feat.iconBg}`}
                  >
                    {feat.icon}
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-base font-extrabold text-[#1b2026]">{feat.title}</h3>
                    <p className="text-sm leading-relaxed text-[#4b515b]">{feat.desc}</p>
                  </div>
                </div>
              </RevealOnScroll>
            ))}
          </div>
        </div>
      </section>

      {/* Why Free — Single Dedicated Section */}
      <section id="free" className="relative z-10 scroll-mt-20 mx-auto w-full max-w-4xl px-4 sm:px-6 py-12">
        <RevealOnScroll>
          <div className="studio-card studio-card-press overflow-hidden bg-[#fcf8e8] p-6 sm:p-8">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="space-y-2 max-w-lg">
                <span className="inline-flex items-center gap-1 rounded-full border-2 border-[#1e242b] bg-[#ecd66d] px-3 py-0.5 text-xs font-extrabold">
                  {t(uiLanguage, 'freeBadge')}
                </span>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1b2026] text-balance">
                  {t(uiLanguage, 'freeTitle')}
                </h2>
                <p className="text-sm text-[#4b515b] leading-relaxed">
                  {t(uiLanguage, 'freeDesc')}
                </p>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-2 text-xs font-bold text-[#1b2026]">
                  {lists.perks.map((perk) => (
                    <li key={perk} className="flex items-center gap-1.5">
                      <Check className="h-4 w-4 text-[#245c43] shrink-0" aria-hidden="true" />
                      <span>{perk}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="shrink-0 flex flex-col gap-2 w-full md:w-auto">
                <Link
                  to="/auth"
                  className="studio-btn flex items-center justify-center gap-2 bg-[#245c43] px-6 py-3 text-sm font-extrabold text-white hover:bg-[#1d4d37]"
                >
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                  <span>{t(uiLanguage, 'freeCtaPrimary')}</span>
                </Link>
                <Link
                  to="/studio"
                  className="studio-btn flex items-center justify-center gap-2 bg-white px-6 py-2.5 text-sm font-bold text-[#1b2026]"
                >
                  <span>{t(uiLanguage, 'freeCtaSecondary')}</span>
                </Link>
              </div>
            </div>
          </div>
        </RevealOnScroll>
      </section>

      {/* FAQ */}
      <section id="faq" className="relative z-10 scroll-mt-20 mx-auto w-full max-w-3xl px-4 sm:px-6 pb-14">
        <RevealOnScroll>
          <h2 className="mb-6 text-center text-2xl sm:text-3xl font-extrabold text-[#1b2026]">
            {t(uiLanguage, 'faqTitle')}
          </h2>
        </RevealOnScroll>
        <div className="space-y-2.5">
          {lists.faqs.map((item, i) => {
            const isOpen = openFaq === i;
            return (
              <RevealOnScroll key={item.q} delay={Math.min(i * 0.04, 0.2)}>
                <div className="studio-card-sm studio-card-press overflow-hidden">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : i)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-start text-sm font-bold text-[#1b2026] cursor-pointer"
                  >
                    <span>{item.q}</span>
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#1e242b] bg-[#ecd66d]">
                      <ChevronDown
                        aria-hidden="true"
                        className={`h-3.5 w-3.5 transition-transform duration-300 ease-out ${isOpen ? 'rotate-180' : ''}`}
                      />
                    </span>
                  </button>
                  <div
                    className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                      isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                    }`}
                  >
                    <div className="overflow-hidden">
                      <p className="border-t border-[#1e242b]/15 bg-[#f7f5f0] px-4 py-3 text-xs sm:text-sm leading-relaxed text-[#4b515b]">
                        {item.a}
                      </p>
                    </div>
                  </div>
                </div>
              </RevealOnScroll>
            );
          })}
        </div>
      </section>

      {/* Cobalt CTA Banner */}
      <section className="border-t-2 border-[#1e242b] bg-[#2347a8] px-4 py-12 text-center text-white">
        <RevealOnScroll className="mx-auto max-w-xl space-y-2.5">
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-balance">
            {t(uiLanguage, 'ctaTitle')}
          </h2>
          <p className="text-2xl text-[#ecd66d]" style={{ fontFamily: accentFont }}>
            {t(uiLanguage, 'ctaSubtitle')}
          </p>
          <div className="pt-2">
            <Link
              to="/studio"
              className="studio-btn inline-flex items-center gap-2 bg-[#ecd66d] px-6 py-3 text-sm sm:text-base font-extrabold text-[#1b2026]"
            >
              <span>{t(uiLanguage, 'ctaButton')}</span>
              <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            </Link>
          </div>
        </RevealOnScroll>
      </section>
      </main>

      {/* Footer */}
      <footer className="border-t-2 border-[#1e242b] bg-[#14181d] px-4 py-10 text-[#d8dce2]">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row justify-between gap-6">
          <div className="space-y-2 max-w-sm">
            <div className="flex items-center gap-2 font-extrabold text-white">
              <BrandMark className="h-6 w-6" />
              <span>{t(uiLanguage, 'brand')}</span>
            </div>
            <p className="text-xs leading-relaxed text-[#9aa2ae]">
              {t(uiLanguage, 'footerDesc')}
            </p>
            <div className="flex items-center gap-1.5 text-[11px] text-[#7fc49f]">
              <Lock className="h-3 w-3" />
              <span>{t(uiLanguage, 'footerPrivacy')}</span>
            </div>
          </div>

          <div className="flex gap-10 text-xs">
            <div className="space-y-2">
              <div className="font-bold text-white">{t(uiLanguage, 'footerStudioHeading')}</div>
              <ul className="space-y-0.5 text-[#9aa2ae]">
                <li>
                  <Link to="/studio" className="inline-block py-1 hover:text-white">
                    {t(uiLanguage, 'openStudio')}
                  </Link>
                </li>
                <li>
                  <Link to="/auth" className="inline-block py-1 hover:text-white">
                    {t(uiLanguage, 'footerSignInRegister')}
                  </Link>
                </li>
                <li>
                  <a
                    href="#faq"
                    onClick={(e) => scrollToSection(e, 'faq')}
                    className="inline-block py-1 hover:text-white"
                  >
                    {t(uiLanguage, 'navFaq')}
                  </a>
                </li>
              </ul>
            </div>
            <div className="space-y-2">
              <div className="font-bold text-white">{t(uiLanguage, 'footerLegalHeading')}</div>
              <ul className="space-y-0.5 text-[#9aa2ae]">
                <li>
                  <Link to="/privacy" className="inline-block py-1 hover:text-white">
                    {t(uiLanguage, 'footerPrivacyPolicy')}
                  </Link>
                </li>
                <li>
                  <Link to="/terms" className="inline-block py-1 hover:text-white">
                    {t(uiLanguage, 'footerTermsOfUse')}
                  </Link>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={openCookiePreferences}
                    className="inline-block py-1 hover:text-white cursor-pointer text-start"
                  >
                    {t(uiLanguage, 'cookiePreferences')}
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </div>
        <div className="mx-auto mt-8 max-w-6xl border-t border-white/10 pt-4 text-[11px] text-[#7f8793]">
          © {new Date().getFullYear()} {t(uiLanguage, 'brand')} (<span dir="ltr">{SITE_HOST}</span>)
        </div>
      </footer>
    </div>
  );
};
