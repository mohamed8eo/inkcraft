/**
 * Single source of truth for the production site URL and SEO route definitions.
 * Changing SITE_URL updates canonical URLs, Open Graph / Twitter URLs & images,
 * JSON-LD structured data, sitemap.xml, robots.txt, and UI host references.
 */
export const SITE_URL = 'https://inkcraft-app.vercel.app';
export const SITE_HOST = new URL(SITE_URL).host;
export const SITE_NAME = 'Inkcraft';
export const DEFAULT_OG_IMAGE_PATH = '/mockups/spiral-hand.jpg';
export const DEFAULT_OG_IMAGE_URL = `${SITE_URL}${DEFAULT_OG_IMAGE_PATH}`;

export interface SeoRouteDefinition {
  path: string;
  htmlFile: string;
  titleKey:
    | 'landingSeoTitle'
    | 'studioSeoTitle'
    | 'privacySeoTitle'
    | 'termsSeoTitle'
    | 'authSeoTitle'
    | 'resetSeoTitle'
    | 'profileSeoTitle'
    | 'homeSeoTitle';
  descriptionKey:
    | 'landingSeoDesc'
    | 'studioSeoDesc'
    | 'privacySeoDesc'
    | 'termsSeoDesc'
    | 'authSeoDesc'
    | 'resetSeoDesc'
    | 'profileSeoDesc'
    | 'homeSeoDesc';
  indexable: boolean;
  /** Language of the prerendered page (defaults to English) */
  lang?: 'ar';
  changefreq?: 'weekly' | 'monthly' | 'yearly';
  priority?: string;
}

export const SEO_ROUTES: SeoRouteDefinition[] = [
  {
    path: '/',
    htmlFile: 'index.html',
    titleKey: 'landingSeoTitle',
    descriptionKey: 'landingSeoDesc',
    indexable: true,
    changefreq: 'weekly',
    priority: '1.0',
  },
  {
    path: '/ar',
    htmlFile: 'ar.html',
    titleKey: 'landingSeoTitle',
    descriptionKey: 'landingSeoDesc',
    lang: 'ar',
    indexable: true,
    changefreq: 'weekly',
    priority: '1.0',
  },
  {
    path: '/studio',
    htmlFile: 'studio.html',
    titleKey: 'studioSeoTitle',
    descriptionKey: 'studioSeoDesc',
    indexable: true,
    changefreq: 'weekly',
    priority: '0.9',
  },
  {
    path: '/privacy',
    htmlFile: 'privacy.html',
    titleKey: 'privacySeoTitle',
    descriptionKey: 'privacySeoDesc',
    indexable: true,
    changefreq: 'yearly',
    priority: '0.3',
  },
  {
    path: '/terms',
    htmlFile: 'terms.html',
    titleKey: 'termsSeoTitle',
    descriptionKey: 'termsSeoDesc',
    indexable: true,
    changefreq: 'yearly',
    priority: '0.3',
  },
  {
    path: '/auth',
    htmlFile: 'auth.html',
    titleKey: 'authSeoTitle',
    descriptionKey: 'authSeoDesc',
    indexable: false,
  },
  {
    path: '/reset-password',
    htmlFile: 'reset-password.html',
    titleKey: 'resetSeoTitle',
    descriptionKey: 'resetSeoDesc',
    indexable: false,
  },
  {
    path: '/profile',
    htmlFile: 'profile.html',
    titleKey: 'profileSeoTitle',
    descriptionKey: 'profileSeoDesc',
    indexable: false,
  },
  {
    path: '/home',
    htmlFile: 'home.html',
    titleKey: 'homeSeoTitle',
    descriptionKey: 'homeSeoDesc',
    indexable: false,
  },
];

export function buildCanonicalUrl(path: string): string {
  return `${SITE_URL}${path}`;
}
