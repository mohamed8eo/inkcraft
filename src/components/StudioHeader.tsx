import React from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Check, Download, Globe, Loader2, Sparkles } from 'lucide-react';
import { BrandMark } from './BrandMark';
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
    <header className="sticky top-0 z-30 border-b-2 border-[#1e242b] bg-[#f7f5f0]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1800px] items-center justify-between gap-2 px-3 sm:px-5">
        {/* Left: Brand + My manuscripts */}
        <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
          <Link
            to={user ? '/home' : '/'}
            className="flex items-center gap-2 shrink-0"
            title={user ? t(uiLanguage, 'navHome') : t(uiLanguage, 'backToHome')}
          >
            <BrandMark className="h-10 w-10" />
            <div className="hidden sm:flex flex-col leading-tight">
              <span className="text-[16px] font-extrabold tracking-tight text-[#1b2026]">
                {t(uiLanguage, 'brand')}
              </span>
              <span className="text-[11px] font-medium text-[#5c636d]">
                {t(uiLanguage, 'tagline')}
              </span>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setDocumentsOpen(true)}
            className="studio-btn flex items-center gap-1.5 bg-white px-2.5 py-1.5 text-xs sm:text-sm font-semibold text-[#1b2026] shrink-0"
          >
            <BookOpen className="h-4 w-4" />
            <span className="hidden md:inline">{t(uiLanguage, 'myManuscripts')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!user) {
                openAuthPrompt(t(uiLanguage, 'authPromptCustom'));
              } else {
                setCustomOpen(true);
              }
            }}
            className="studio-btn flex items-center gap-1.5 bg-[#ecd66d] px-2.5 py-1.5 text-xs sm:text-sm font-bold text-[#1b2026] hover:bg-[#e5cb55] shrink-0"
            title={t(uiLanguage, 'customStudioSubtitle')}
          >
            <Sparkles className="h-4 w-4" />
            <span className="hidden sm:inline">{t(uiLanguage, 'customStudioBtn')}</span>
          </button>
        </div>

        {/* Center: Document Title + Saved indicator */}
        <div className="flex flex-col items-center min-w-0 flex-1 max-w-md px-1">
          <input
            type="text"
            value={active.title}
            onChange={(e) => updateActiveTitle(e.target.value)}
            aria-label={t(uiLanguage, 'manuscriptTitleLabel')}
            placeholder={t(uiLanguage, 'emptyTitle')}
            className="w-full truncate rounded-lg bg-transparent px-2 py-0.5 text-center text-sm sm:text-base font-bold text-[#1b2026] outline-none hover:bg-[#ebe7dc]/70 focus:bg-white focus:ring-2 focus:ring-[#1e242b]"
          />
          <div className="flex items-center gap-1 text-[11px] font-medium text-[#245c43]">
            {isSaved ? (
              <>
                <Check className="h-3 w-3" />
                <span>{t(uiLanguage, 'savedLocal')}</span>
              </>
            ) : (
              <>
                <Loader2 className="h-3 w-3 animate-spin text-[#5c636d]" />
                <span className="text-[#5c636d]">{t(uiLanguage, 'saving')}</span>
              </>
            )}
          </div>
        </div>

        {/* Right: Language switch + Account + Download CTA */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setUiLanguage(uiLanguage === 'en' ? 'ar' : 'en')}
            className="studio-btn flex items-center gap-1.5 bg-white px-2.5 py-1.5 text-xs sm:text-sm font-semibold text-[#1b2026]"
            title={t(uiLanguage, 'switchLang')}
          >
            <Globe className="h-4 w-4" />
            <span className="hidden sm:inline">{uiLanguage === 'en' ? 'العربية' : 'EN'}</span>
          </button>

          <Link
            to={user ? '/profile' : '/auth?next=/studio'}
            className="studio-btn flex items-center gap-1.5 bg-white px-2.5 py-1.5 text-xs sm:text-sm font-semibold text-[#1b2026]"
            title={user ? `${t(uiLanguage, 'signedInAs')} ${user.email}` : t(uiLanguage, 'authPromptCta')}
          >
            <UserAvatar
              avatarUrl={user?.avatarUrl}
              name={user?.name}
              className="h-5 w-5"
              iconClassName="h-4 w-4"
            />
            <span className="hidden md:inline">
              {user ? user.name.split(' ')[0] : t(uiLanguage, 'signIn')}
            </span>
          </Link>

          <button
            type="button"
            onClick={() => {
              if (!user) {
                openAuthPrompt(t(uiLanguage, 'authPromptExport'));
              } else {
                setExportOpen(true);
              }
            }}
            className="studio-btn flex items-center gap-1.5 bg-[#245c43] px-3 sm:px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#1d4d37]"
          >
            <Download className="h-4 w-4" />
            <span className="hidden sm:inline">{t(uiLanguage, 'downloadPages')}</span>
          </button>
        </div>
      </div>
    </header>
  );
};
