import React from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Check, Download, Globe, Loader2, Sparkles } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { StudioTooltip } from './StudioTooltip';
import { UserAvatar } from './UserAvatar';
import { t } from '../data/i18n';
import { useStudioStore } from '../store/useStudioStore';

export const StudioHeader: React.FC = () => {
  const uiLanguage = useStudioStore((s) => s.uiLanguage);
  const setUiLanguage = useStudioStore((s) => s.setUiLanguage);
  const isSaved = useStudioStore((s) => s.isSaved);
  const setDocumentsOpen = useStudioStore((s) => s.setDocumentsOpen);
  const setCustomOpen = useStudioStore((s) => s.setCustomOpen);
  const setExportOpen = useStudioStore((s) => s.setExportOpen);
  const user = useStudioStore((s) => s.user);
  const openAuthPrompt = useStudioStore((s) => s.openAuthPrompt);
  const active = useStudioStore((s) =>
    s.manuscripts.find((m) => m.id === s.activeId) ?? s.manuscripts[0]
  );
  const updateActiveTitle = useStudioStore((s) => s.updateActiveTitle);

  return (
    <header className="sticky top-0 z-30 border-b-2 border-[#1e242b] bg-[#f7f5f0]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1800px] items-center justify-between gap-3 px-3 sm:px-5 lg:grid lg:grid-cols-[1fr_minmax(200px,380px)_1fr]">
        {/* Left: Brand | Studio Tools */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 justify-self-start">
          <StudioTooltip
            label={user ? t(uiLanguage, 'navHome') : t(uiLanguage, 'backToHome')}
            side="bottom"
          >
            <Link
              to={user ? '/home' : '/'}
              className="flex items-center gap-2 shrink-0 group"
            >
              <BrandMark className="h-9 w-9 transition-transform duration-150 group-hover:-rotate-3" />
              <div className="hidden sm:flex flex-col leading-tight">
                <span className="text-[16px] font-extrabold tracking-tight text-[#1b2026]">
                  {t(uiLanguage, 'brand')}
                </span>
                <span className="text-[10.5px] font-medium text-[#5c636d]">
                  {t(uiLanguage, 'tagline')}
                </span>
              </div>
            </Link>
          </StudioTooltip>

          <span className="hidden sm:block h-6 w-px bg-[#1e242b]/18 shrink-0" aria-hidden="true" />

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDocumentsOpen(true)}
              className="studio-btn flex h-9 items-center gap-1.5 bg-white px-2.5 sm:px-3 text-xs font-bold text-[#1b2026] shrink-0"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#5c636d]" aria-hidden="true" />
              <span className="hidden md:inline">{t(uiLanguage, 'myManuscripts')}</span>
            </button>

            <StudioTooltip label={t(uiLanguage, 'customStudioSubtitle')} side="bottom">
              <button
                type="button"
                onClick={() => {
                  if (!user) {
                    openAuthPrompt(t(uiLanguage, 'authPromptCustom'));
                  } else {
                    setCustomOpen(true);
                  }
                }}
                className="studio-btn flex h-9 items-center gap-1.5 bg-[#ecd66d] px-2.5 sm:px-3 text-xs font-extrabold text-[#1b2026] hover:bg-[#e5cb55] shrink-0"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">{t(uiLanguage, 'customStudioBtn')}</span>
              </button>
            </StudioTooltip>
          </div>
        </div>

        {/* Center: True-centered Document Title + Saved indicator */}
        <div className="flex flex-col items-center min-w-0 flex-1 max-w-md px-1 lg:w-full lg:max-w-none lg:justify-self-center">
          <input
            type="text"
            dir="auto"
            value={active.title}
            onChange={(e) => updateActiveTitle(e.target.value)}
            aria-label={t(uiLanguage, 'manuscriptTitleLabel')}
            placeholder={t(uiLanguage, 'emptyTitle')}
            className="w-full truncate rounded-lg border border-transparent bg-transparent px-2.5 py-0.5 text-center text-sm sm:text-[15px] font-extrabold tracking-tight text-[#1b2026] placeholder:text-[#5c636d]/70 outline-none transition-colors hover:border-[#1e242b]/20 hover:bg-[#ebe7dc]/70 focus:border-[#1e242b] focus:bg-white focus:ring-2 focus:ring-[#ecd66d]"
          />
          <div className="flex items-center gap-1 text-[10.5px] font-semibold text-[#245c43]">
            {isSaved ? (
              <>
                <Check className="h-3 w-3" aria-hidden="true" />
                <span>{t(uiLanguage, 'savedLocal')}</span>
              </>
            ) : (
              <>
                <Loader2 className="h-3 w-3 animate-spin text-[#5c636d]" aria-hidden="true" />
                <span className="text-[#5c636d]">{t(uiLanguage, 'saving')}</span>
              </>
            )}
          </div>
        </div>

        {/* Right: Language switch + Account + Download CTA (uniform h-9) */}
        <div className="flex items-center gap-2 shrink-0 justify-self-end">
          <StudioTooltip label={t(uiLanguage, 'switchLang')} side="bottom">
            <button
              type="button"
              onClick={() => setUiLanguage(uiLanguage === 'en' ? 'ar' : 'en')}
              className="studio-btn flex h-9 items-center gap-1.5 bg-white px-2.5 sm:px-3 text-xs font-bold text-[#1b2026]"
            >
              <Globe className="h-3.5 w-3.5 text-[#5c636d]" aria-hidden="true" />
              <span className="hidden sm:inline">{uiLanguage === 'en' ? 'العربية' : 'EN'}</span>
            </button>
          </StudioTooltip>

          <StudioTooltip
            label={
              user ? `${t(uiLanguage, 'signedInAs')} ${user.email}` : t(uiLanguage, 'authPromptCta')
            }
            side="bottom"
          >
            <Link
              to={user ? '/profile' : '/auth?next=/studio'}
              className="studio-btn flex h-9 items-center gap-2 bg-white px-2.5 sm:px-3 text-xs sm:text-[13px] font-bold text-[#1b2026]"
            >
              <UserAvatar
                avatarUrl={user?.avatarUrl}
                name={user?.name}
                className="h-5 w-5"
                iconClassName="h-3.5 w-3.5"
              />
              <span className="hidden md:inline">
                {user ? user.name.split(' ')[0] : t(uiLanguage, 'signIn')}
              </span>
            </Link>
          </StudioTooltip>

          <button
            type="button"
            onClick={() => {
              if (!user) {
                openAuthPrompt(t(uiLanguage, 'authPromptExport'));
              } else {
                setExportOpen(true);
              }
            }}
            className="studio-btn flex h-9 items-center gap-1.5 bg-[#245c43] px-3 sm:px-4 text-xs sm:text-[13px] font-extrabold text-white hover:bg-[#1d4d37]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{t(uiLanguage, 'downloadPages')}</span>
          </button>
        </div>
      </div>
    </header>
  );
};
