import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router';
import { MotionConfig } from 'framer-motion';
import {
  buildCanonicalUrl,
  DEFAULT_OG_IMAGE_URL,
  SEO_ROUTES,
  SITE_NAME,
  SITE_URL,
} from './config/site';
import { t } from './data/i18n';
import { LandingPage } from './pages/LandingPage';
import { useStudioStore } from './store/useStudioStore';

export function renderLandingHtml(lang: 'en' | 'ar' = 'en'): string {
  // Zustand renders its *initial* state on the server, so set the language there.
  const initial = useStudioStore.getInitialState();
  const previous = initial.uiLanguage;
  initial.uiLanguage = lang;
  try {
    return renderToString(
      <MotionConfig reducedMotion="user">
        <StaticRouter location={lang === 'ar' ? '/ar' : '/'}>
          <LandingPage />
        </StaticRouter>
      </MotionConfig>,
    );
  } finally {
    initial.uiLanguage = previous;
  }
}

export function getSeoBuildData() {
  return {
    siteUrl: SITE_URL,
    siteName: SITE_NAME,
    defaultOgImageUrl: DEFAULT_OG_IMAGE_URL,
    routes: SEO_ROUTES.map((route) => ({
      path: route.path,
      htmlFile: route.htmlFile,
      lang: route.lang ?? 'en',
      title: t(route.lang ?? 'en', route.titleKey),
      description: t(route.lang ?? 'en', route.descriptionKey),
      canonicalUrl: buildCanonicalUrl(route.path),
      robots: route.indexable ? 'index, follow' : 'noindex, nofollow',
      indexable: route.indexable,
      changefreq: route.changefreq,
      priority: route.priority,
    })),
  };
}
