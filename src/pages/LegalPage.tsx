import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Globe } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { t } from '../data/i18n';
import { openCookiePreferences } from '../lib/cookieConsent';
import { SITE_HOST } from '../config/site';
import { useSeoMeta } from '../lib/seo';
import { useStudioStore } from '../store/useStudioStore';

export const LegalPage: React.FC<{ kind: 'privacy' | 'terms' }> = ({ kind }) => {
  const uiLanguage = useStudioStore((s) => s.uiLanguage);
  const setUiLanguage = useStudioStore((s) => s.setUiLanguage);
  const user = useStudioStore((s) => s.user);
  const homePath = user ? '/home' : '/';
  const isPrivacy = kind === 'privacy';

  useSeoMeta({
    title: isPrivacy ? t(uiLanguage, 'privacySeoTitle') : t(uiLanguage, 'termsSeoTitle'),
    description: isPrivacy ? t(uiLanguage, 'privacySeoDesc') : t(uiLanguage, 'termsSeoDesc'),
    canonicalPath: isPrivacy ? '/privacy' : '/terms',
  });

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b-2 border-[#1e242b] bg-[#f7f5f0] px-4 py-3">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2">
          <Link to={homePath} className="flex items-center gap-2 font-extrabold text-[#1b2026]">
            <BrandMark className="h-8 w-8" />
            <span>{t(uiLanguage, 'brand')}</span>
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setUiLanguage(uiLanguage === 'en' ? 'ar' : 'en')}
              className="studio-btn flex items-center gap-1 bg-white px-2.5 py-1.5 text-xs font-bold text-[#1b2026]"
              title={t(uiLanguage, 'switchLang')}
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{uiLanguage === 'en' ? 'العربية' : 'EN'}</span>
            </button>
            <Link to="/studio" className="studio-btn bg-white px-3 py-1.5 text-xs font-bold">
              {t(uiLanguage, 'openStudio')}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 space-y-6">
        <Link
          to={homePath}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2347a8] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
          <span>{t(uiLanguage, 'backToHome')}</span>
        </Link>

        <article className="studio-card p-6 sm:p-8 space-y-4 text-sm leading-relaxed text-[#2d333b]">
          <h1 className="text-3xl font-extrabold text-[#1b2026]">
            {isPrivacy ? t(uiLanguage, 'footerPrivacyPolicy') : t(uiLanguage, 'footerTermsOfUse')}
          </h1>
          <p className="text-xs text-[#5c636d]">
            {t(uiLanguage, 'legalUpdated')} · <span dir="ltr">{SITE_HOST}</span>
          </p>

          {isPrivacy ? (
            <>
              <h2 className="text-lg font-extrabold text-[#1b2026] pt-2">
                {t(uiLanguage, 'privacyH1')}
              </h2>
              <p>
                {t(uiLanguage, 'privacyP1a')} <code dir="ltr">IndexedDB</code>{' '}
                {t(uiLanguage, 'privacyP1b')}
              </p>

              <h2 className="text-lg font-extrabold text-[#1b2026] pt-2">
                {t(uiLanguage, 'privacyH2')}
              </h2>
              <p>{t(uiLanguage, 'privacyP2')}</p>

              <h2 className="text-lg font-extrabold text-[#1b2026] pt-2">
                {t(uiLanguage, 'privacyH3')}
              </h2>
              <p>{t(uiLanguage, 'privacyP3')}</p>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={openCookiePreferences}
                  className="studio-btn inline-flex h-9 items-center bg-[#fcf8e8] px-3.5 text-xs font-extrabold text-[#1b2026] hover:bg-[#ecd66d]"
                >
                  {t(uiLanguage, 'cookiePreferences')}
                </button>
              </div>
            </>
          ) : (
            <>
              <h2 className="text-lg font-extrabold text-[#1b2026] pt-2">
                {t(uiLanguage, 'termsH1')}
              </h2>
              <p>{t(uiLanguage, 'termsP1')}</p>

              <h2 className="text-lg font-extrabold text-[#1b2026] pt-2">
                {t(uiLanguage, 'termsH2')}
              </h2>
              <p>{t(uiLanguage, 'termsP2')}</p>

              <h2 className="text-lg font-extrabold text-[#1b2026] pt-2">
                {t(uiLanguage, 'termsH3')}
              </h2>
              <p>{t(uiLanguage, 'termsP3')}</p>
            </>
          )}
        </article>
      </main>
    </div>
  );
};
