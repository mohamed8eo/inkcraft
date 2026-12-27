import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { animate, motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  FileUp,
  Globe,
  Languages,
  Lock,
  Sparkles,
  Upload,
} from 'lucide-react';
import { AdSlot } from '../components/AdSlot';
import { BrandMark } from '../components/BrandMark';
import { CursorDeskGlow, InteractiveCard, RevealOnScroll } from '../components/MotionPrimitives';
import { StudioDemoSection } from '../components/StudioDemoSection';
import { UserAvatar } from '../components/UserAvatar';
import { HANDWRITING_FACES, INK_COLORS } from '../data/catalog';
import { LANDING_LISTS, t } from '../data/i18n';
import { openCookiePreferences } from '../lib/cookieConsent';
import { useSeoMeta } from '../lib/seo';
import { useStudioStore } from '../store/useStudioStore';

export const LandingPage: React.FC = () => {
  const uiLanguage = useStudioStore((s) => s.uiLanguage);
  const setUiLanguage = useStudioStore((s) => s.setUiLanguage);
  const user = useStudioStore((s) => s.user);
  const updateActiveContent = useStudioStore((s) => s.updateActiveContent);
  const selectFace = useStudioStore((s) => s.selectFace);
  const updateTypography = useStudioStore((s) => s.updateTypography);

  useSeoMeta({
    title: t(uiLanguage, 'landingSeoTitle'),
    description: t(uiLanguage, 'landingSeoDesc'),
    canonicalPath: '/',
  });

  const lists = LANDING_LISTS[uiLanguage];
  const isAr = uiLanguage === 'ar';
  const accentFont = isAr ? 'inherit' : "'Caveat', cursive";

  // Interactive mini-studio preview state
  const [miniText, setMiniText] = useState<string | null>(null);
  const [miniFaceId, setMiniFaceId] = useState<string>(isAr ? 'aref-ruqaa' : 'caveat');
  const [miniInk, setMiniInk] = useState('#193b8f');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [activeNav, setActiveNav] = useState<string>('');
  const [hoveredNav, setHoveredNav] = useState<string | null>(null);

  // Hero floating badges mouse parallax
  const parallaxX = useMotionValue(0);
  const parallaxY = useMotionValue(0);
  const badgeAX = useSpring(parallaxX, { stiffness: 140, damping: 18 });
  const badgeAY = useSpring(parallaxY, { stiffness: 140, damping: 18 });
  const badgeBX = useTransform(badgeAX, (v) => -v * 0.78);
  const badgeBY = useTransform(badgeAY, (v) => -v * 0.85);

  const handleHeroPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    parallaxX.set(nx * 18);
    parallaxY.set(ny * 14);
  };

  const handleHeroPointerLeave = () => {
    parallaxX.set(0);
    parallaxY.set(0);
  };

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

  const displayedMiniText = miniText ?? t(uiLanguage, 'miniStudioDefaultText');

  const miniFaces = useMemo(
    () =>
      HANDWRITING_FACES.filter((f) =>
        ['caveat', 'kalam', 'aref-ruqaa', 'patrick-hand'].includes(f.id)
      ),
    []
  );
  const activeMiniFace = miniFaces.find((f) => f.id === miniFaceId) ?? miniFaces[0];

  const handleContinueInStudio = () => {
    if (displayedMiniText.trim()) {
      updateActiveContent(displayedMiniText);
    }
    selectFace(miniFaceId);
    updateTypography({ inkColor: miniInk });
  };

  return (
    <div className="relative min-h-screen flex flex-col">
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
            <button
              type="button"
              onClick={() => setUiLanguage(uiLanguage === 'en' ? 'ar' : 'en')}
              className="studio-btn flex items-center gap-1 bg-white px-2.5 py-1.5 text-xs font-bold"
              title={t(uiLanguage, 'switchLang')}
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{uiLanguage === 'en' ? 'العربية' : 'EN'}</span>
            </button>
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

      {/* Hero Section */}
      <section
        onPointerMove={handleHeroPointerMove}
        onPointerLeave={handleHeroPointerLeave}
        className="relative z-10 mx-auto w-full max-w-6xl px-4 sm:px-6 pt-12 pb-14 lg:pt-16 lg:pb-20"
      >
        <div className="grid items-center gap-10 lg:grid-cols-[1.15fr_0.85fr]">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="space-y-5"
          >
            <div className="inline-flex items-center gap-2 rounded-full border-2 border-[#1e242b] bg-[#ecd66d]/60 px-3.5 py-1 text-xs font-bold text-[#1b2026] shadow-[2px_2px_0px_#1e242b]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>{t(uiLanguage, 'heroBadge')}</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-[58px] font-extrabold leading-[1.15] tracking-tight text-[#1b2026]">
              {t(uiLanguage, 'heroTitleBefore')}{' '}
              <span
                className="relative inline-block text-[#2347a8]"
                style={{ fontFamily: accentFont, fontSize: isAr ? '1em' : '1.22em' }}
              >
                {t(uiLanguage, 'heroTitleHighlight')}
                <span className="absolute left-0 right-0 -bottom-1 h-2.5 rounded-full bg-[#ecd66d]/85 -z-10" />
              </span>{' '}
              {t(uiLanguage, 'heroTitleAfter')}
            </h1>

            <p className="max-w-xl text-base sm:text-lg text-[#454b54] leading-relaxed">
              {t(uiLanguage, 'heroDesc')}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/studio"
                className="studio-btn flex items-center gap-2 bg-[#245c43] px-6 py-3 text-sm sm:text-base font-extrabold text-white hover:bg-[#1d4d37]"
              >
                <span>{t(uiLanguage, 'heroCtaPrimary')}</span>
                <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </Link>
              <a
                href="#try"
                onClick={(e) => scrollToSection(e, 'try')}
                className="studio-btn bg-white px-5 py-3 text-sm sm:text-base font-bold text-[#1b2026]"
              >
                {t(uiLanguage, 'heroCtaSecondary')}
              </a>
            </div>

            <div className="flex flex-wrap gap-6 pt-3">
              <div>
                <div className="text-2xl font-extrabold text-[#1b2026]">16+</div>
                <div className="text-xs font-semibold text-[#5c636d]">
                  {t(uiLanguage, 'statFonts')}
                </div>
              </div>
              <div>
                <div className="text-2xl font-extrabold text-[#1b2026]">20</div>
                <div className="text-xs font-semibold text-[#5c636d]">
                  {t(uiLanguage, 'statInks')}
                </div>
              </div>
              <div>
                <div className="text-2xl font-extrabold text-[#1b2026]">12</div>
                <div className="text-xs font-semibold text-[#5c636d]">
                  {t(uiLanguage, 'statMockups')}
                </div>
              </div>
              <div>
                <div className="text-2xl font-extrabold text-[#245c43]">
                  {t(uiLanguage, 'statFreeValue')}
                </div>
                <div className="text-xs font-semibold text-[#5c636d]">
                  {t(uiLanguage, 'statFreeLabel')}
                </div>
              </div>
            </div>
          </motion.div>

          {/* Tilted Hero Mockup Card */}
          <motion.div
            initial={{ opacity: 0, rotate: isAr ? -2 : 2, y: 18 }}
            animate={{ opacity: 1, rotate: isAr ? -2.2 : 2.2, y: 0 }}
            transition={{ type: 'spring', stiffness: 220, damping: 22 }}
            className="relative mx-auto w-full max-w-[360px]"
          >
            <InteractiveCard tiltAmount={6} className="rounded-[18px]">
              <div className="studio-card overflow-hidden bg-white p-2">
                <div className="relative overflow-hidden rounded-xl border border-[#1e242b]/25">
                  <img
                    src="/mockups/spiral-hand.jpg"
                    alt={t(uiLanguage, 'heroMockupAlt')}
                    loading="eager"
                    className="block w-full aspect-[3/4] object-cover"
                  />
                  <div
                    className="pointer-events-none absolute inset-x-[17%] top-[16%] bottom-[16%] flex flex-col justify-start text-[#193b8f] mix-blend-multiply"
                    style={{
                      fontFamily: isAr ? "'Aref Ruqaa', serif" : "'Caveat', cursive",
                      fontSize: isAr ? '17px' : '19px',
                      lineHeight: isAr ? 1.7 : 1.48,
                    }}
                  >
                    <p className="font-bold underline decoration-wavy decoration-[#193b8f]/60 mb-1">
                      {lists.heroMockup.title}
                    </p>
                    <p>{lists.heroMockup.line1}</p>
                    <p className="mt-2">{lists.heroMockup.line2}</p>
                    <p>{lists.heroMockup.line3}</p>
                  </div>
                </div>
              </div>
            </InteractiveCard>
            <motion.span
              dir="ltr"
              style={{ x: badgeAX, y: badgeAY }}
              className="pointer-events-none absolute -top-3 -end-3 z-20 rounded-lg border-2 border-[#1e242b] bg-[#ecd66d] px-2.5 py-1 text-xs font-extrabold shadow-[2px_2px_0px_#1e242b] rotate-3"
            >
              {t(uiLanguage, 'heroBadgeFormats')}
            </motion.span>
            <motion.span
              style={{ x: badgeBX, y: badgeBY }}
              className="pointer-events-none absolute -bottom-3 -start-3 z-20 rounded-lg border-2 border-[#1e242b] bg-white px-2.5 py-1 text-xs font-extrabold shadow-[2px_2px_0px_#1e242b] -rotate-2"
            >
              {t(uiLanguage, 'heroBadgeLangs')}
            </motion.span>
          </motion.div>
        </div>
      </section>

      {/* Dark Marquee Feature Strip */}
      <div
        dir="ltr"
        className="overflow-hidden border-y-2 border-[#1e242b] bg-[#1b2026] py-2.5 text-[#ecd66d]"
      >
        <div
          className="marquee-track gap-10 text-base font-semibold tracking-wide"
          style={{ fontFamily: accentFont }}
        >
          {[...lists.marquee, ...lists.marquee].map((item, i) => (
            <span key={i} dir={isAr ? 'rtl' : 'ltr'} className="whitespace-nowrap">
              ✦ {item}
            </span>
          ))}
        </div>
      </div>

      {/* Live Interactive Mini-Studio */}
      <section id="try" className="relative z-10 scroll-mt-20 mx-auto w-full max-w-6xl px-4 sm:px-6 py-16">
        <RevealOnScroll className="mb-6 space-y-1">
          <div
            className="text-xl font-semibold text-[#2347a8]"
            style={{ fontFamily: accentFont }}
          >
            {t(uiLanguage, 'miniStudioKicker')}
          </div>
          <h2 className="text-3xl font-extrabold tracking-tight text-[#1b2026]">
            {t(uiLanguage, 'miniStudioTitle')}
          </h2>
          <p className="text-sm text-[#5c636d]">{t(uiLanguage, 'miniStudioDesc')}</p>
        </RevealOnScroll>

        <RevealOnScroll delay={0.08}>
          <div className="studio-card grid overflow-hidden lg:grid-cols-2">
          {/* Mini Editor */}
          <div className="flex flex-col gap-4 border-b-2 lg:border-b-0 lg:border-e-2 border-[#1e242b] bg-[#f7f5f0] p-5">
            <label className="text-xs font-extrabold uppercase tracking-wider text-[#5c636d]">
              {t(uiLanguage, 'miniStudioTextLabel')}
            </label>
            <textarea
              value={displayedMiniText}
              onChange={(e) => setMiniText(e.target.value)}
              rows={5}
              dir="auto"
              className="w-full rounded-xl border-2 border-[#1e242b] bg-white p-3.5 text-sm leading-relaxed outline-none focus:ring-2 focus:ring-[#ecd66d]"
            />

            <div className="space-y-1.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#5c636d]">
                {t(uiLanguage, 'miniStudioHandwritingLabel')}
              </div>
              <div className="flex flex-wrap gap-2">
                {miniFaces.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setMiniFaceId(f.id)}
                    className={`rounded-xl border-2 px-3 py-1.5 text-base transition-all cursor-pointer ${
                      miniFaceId === f.id
                        ? 'border-[#1e242b] bg-[#ecd66d] shadow-[2px_2px_0px_#1e242b]'
                        : 'border-[#1e242b]/25 bg-white hover:border-[#1e242b]'
                    }`}
                    style={{ fontFamily: f.family }}
                  >
                    {f.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {INK_COLORS.filter((c) => c.isPrimary).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setMiniInk(c.hex)}
                    aria-label={isAr ? c.nameAr : c.name}
                    title={isAr ? c.nameAr : c.name}
                    className={`h-6 w-6 rounded-full border-2 cursor-pointer transition-transform ${
                      miniInk === c.hex
                        ? 'scale-115 border-[#1e242b] ring-2 ring-[#ecd66d]'
                        : 'border-transparent hover:scale-110'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
              <Link
                to="/studio"
                onClick={handleContinueInStudio}
                className="studio-btn flex items-center gap-2 bg-[#245c43] px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#1d4d37]"
              >
                <span>{t(uiLanguage, 'miniStudioOpenFull')}</span>
                <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </Link>
            </div>
          </div>

          {/* Mini Live Output */}
          <div className="preview-stage flex items-center justify-center p-5">
            <InteractiveCard tiltAmount={4.5} className="w-full max-w-[330px] rounded-lg">
              <div className="relative w-full overflow-hidden rounded-lg border-2 border-[#1e242b] bg-white shadow-[0_12px_28px_rgba(30,36,43,0.18)]">
                <img
                  src="/mockups/sewn-desk.jpg"
                  alt={t(uiLanguage, 'miniStudioPreviewAlt')}
                  loading="lazy"
                  className="block w-full aspect-[3/4] object-cover"
                />
                <div
                  dir="auto"
                  className="pointer-events-none absolute inset-x-[12%] top-[13%] bottom-[13%] overflow-hidden whitespace-pre-wrap break-words mix-blend-multiply"
                  style={{
                    fontFamily: activeMiniFace.family,
                    color: miniInk,
                    fontSize: '18px',
                    lineHeight: 1.5,
                  }}
                >
                  {displayedMiniText || t(uiLanguage, 'miniStudioPlaceholder')}
                </div>
              </div>
            </InteractiveCard>
          </div>
        </div>
        </RevealOnScroll>
      </section>

      {/* Studio Demo Video */}
      <StudioDemoSection />

      {/* Respectful Landing Ad Slot */}
      <RevealOnScroll className="mx-auto w-full max-w-4xl px-4 sm:px-6 pb-8">
        <AdSlot
          slotId={import.meta.env.VITE_ADSENSE_SLOT_LANDING as string | undefined}
          format="horizontal"
        />
      </RevealOnScroll>

      {/* How It Works */}
      <section id="how" className="relative z-10 scroll-mt-20 mx-auto w-full max-w-6xl px-4 sm:px-6 py-12">
        <RevealOnScroll>
          <h2 className="mb-6 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1b2026]">
            {t(uiLanguage, 'howTitle')}
          </h2>
        </RevealOnScroll>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            {
              n: '1',
              title: t(uiLanguage, 'howStep1Title'),
              desc: t(uiLanguage, 'howStep1Desc'),
              bg: 'bg-white',
            },
            {
              n: '2',
              title: t(uiLanguage, 'howStep2Title'),
              desc: t(uiLanguage, 'howStep2Desc'),
              bg: 'bg-[#fcf5d3]',
            },
            {
              n: '3',
              title: t(uiLanguage, 'howStep3Title'),
              desc: t(uiLanguage, 'howStep3Desc'),
              bg: 'bg-[#e7eefb]',
            },
          ].map((step, i) => (
            <RevealOnScroll key={step.n} delay={i * 0.08} className="h-full">
              <InteractiveCard className="rounded-[12px]">
                <div className={`studio-card-sm h-full ${step.bg} p-5 space-y-2`}>
                  <div
                    className="text-3xl font-bold text-[#2347a8]"
                    style={{ fontFamily: accentFont }}
                  >
                    {step.n}
                  </div>
                  <h3 className="text-base font-extrabold text-[#1b2026]">{step.title}</h3>
                  <p className="text-xs sm:text-sm leading-relaxed text-[#4b515b]">{step.desc}</p>
                </div>
              </InteractiveCard>
            </RevealOnScroll>
          ))}
        </div>
      </section>

      {/* Feature Highlights */}
      <section className="mx-auto w-full max-w-6xl px-4 sm:px-6 py-10">
        <RevealOnScroll>
          <h2 className="mb-6 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1b2026]">
            {t(uiLanguage, 'featuresTitle')}
          </h2>
        </RevealOnScroll>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            {
              icon: <Languages className="h-5 w-5 text-[#245c43]" />,
              title: t(uiLanguage, 'feat1Title'),
              desc: t(uiLanguage, 'feat1Desc'),
            },
            {
              icon: <FileUp className="h-5 w-5 text-[#2347a8]" />,
              title: t(uiLanguage, 'feat2Title'),
              desc: t(uiLanguage, 'feat2Desc'),
            },
            {
              icon: <Upload className="h-5 w-5 text-[#8e222e]" />,
              title: t(uiLanguage, 'feat3Title'),
              desc: t(uiLanguage, 'feat3Desc'),
            },
          ].map((feat, i) => (
            <RevealOnScroll key={feat.title} delay={i * 0.08} className="h-full">
              <InteractiveCard className="rounded-[12px]">
                <div className="studio-card-sm h-full p-5 space-y-2">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#1e242b] bg-[#f7f5f0]">
                    {feat.icon}
                  </div>
                  <h3 className="text-base font-extrabold text-[#1b2026]">{feat.title}</h3>
                  <p className="text-xs sm:text-sm leading-relaxed text-[#4b515b]">{feat.desc}</p>
                </div>
              </InteractiveCard>
            </RevealOnScroll>
          ))}
        </div>
      </section>

      {/* 100% Free Forever Section */}
      <section id="free" className="relative z-10 scroll-mt-20 mx-auto w-full max-w-4xl px-4 sm:px-6 py-14">
        <RevealOnScroll>
          <InteractiveCard tiltAmount={2.5} className="rounded-[18px]">
            <div className="studio-card overflow-hidden bg-[#fcf8e8] p-6 sm:p-8">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-lg">
              <span className="inline-flex items-center gap-1 rounded-full border-2 border-[#1e242b] bg-[#ecd66d] px-3 py-0.5 text-xs font-extrabold">
                {t(uiLanguage, 'freeBadge')}
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1b2026]">
                {t(uiLanguage, 'freeTitle')}
              </h2>
              <p className="text-sm text-[#4b515b] leading-relaxed">
                {t(uiLanguage, 'freeDesc')}
              </p>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-2 text-xs font-bold text-[#1b2026]">
                {lists.perks.map((perk) => (
                  <li key={perk} className="flex items-center gap-1.5">
                    <Check className="h-4 w-4 text-[#245c43] shrink-0" />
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
                <BookOpen className="h-4 w-4" />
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
          </InteractiveCard>
        </RevealOnScroll>
      </section>

      {/* FAQ */}
      <section id="faq" className="relative z-10 scroll-mt-20 mx-auto w-full max-w-3xl px-4 sm:px-6 pb-16">
        <RevealOnScroll>
          <h2 className="mb-6 text-center text-3xl font-extrabold text-[#1b2026]">
            {t(uiLanguage, 'faqTitle')}
          </h2>
        </RevealOnScroll>
        <div className="space-y-2.5">
          {lists.faqs.map((item, i) => {
            const isOpen = openFaq === i;
            return (
              <RevealOnScroll key={item.q} delay={Math.min(i * 0.05, 0.25)} y={14}>
                <div className="studio-card-sm overflow-hidden transition-transform duration-150 ease-out hover:-translate-y-0.5">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaq(isOpen ? null : i)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-start text-sm font-bold text-[#1b2026] cursor-pointer"
                >
                  <span>{item.q}</span>
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#1e242b] bg-[#ecd66d]">
                    <ChevronDown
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
      <section className="border-t-2 border-[#1e242b] bg-[#2347a8] px-4 py-14 text-center text-white">
        <RevealOnScroll className="mx-auto max-w-xl space-y-3">
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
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
              <ArrowRight className="h-4 w-4 rtl:rotate-180" />
            </Link>
          </div>
        </RevealOnScroll>
      </section>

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
              <ul className="space-y-1.5 text-[#9aa2ae]">
                <li>
                  <Link to="/studio" className="hover:text-white">
                    {t(uiLanguage, 'openStudio')}
                  </Link>
                </li>
                <li>
                  <Link to="/auth" className="hover:text-white">
                    {t(uiLanguage, 'footerSignInRegister')}
                  </Link>
                </li>
                <li>
                  <a
                    href="#faq"
                    onClick={(e) => scrollToSection(e, 'faq')}
                    className="hover:text-white"
                  >
                    {t(uiLanguage, 'navFaq')}
                  </a>
                </li>
              </ul>
            </div>
            <div className="space-y-2">
              <div className="font-bold text-white">{t(uiLanguage, 'footerLegalHeading')}</div>
              <ul className="space-y-1.5 text-[#9aa2ae]">
                <li>
                  <Link to="/privacy" className="hover:text-white">
                    {t(uiLanguage, 'footerPrivacyPolicy')}
                  </Link>
                </li>
                <li>
                  <Link to="/terms" className="hover:text-white">
                    {t(uiLanguage, 'footerTermsOfUse')}
                  </Link>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={openCookiePreferences}
                    className="hover:text-white cursor-pointer text-start"
                  >
                    {t(uiLanguage, 'cookiePreferences')}
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </div>
        <div className="mx-auto mt-8 max-w-6xl border-t border-white/10 pt-4 text-[11px] text-[#7f8793]">
          © {new Date().getFullYear()} {t(uiLanguage, 'brand')} (<span dir="ltr">inkcraft.app</span>)
        </div>
      </footer>
    </div>
  );
};
