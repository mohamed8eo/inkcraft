import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const distHtmlPath = path.join(distDir, 'index.html');
const serverDir = path.join(rootDir, 'dist-server');
const serverEntryPath = path.join(serverDir, 'entry-server.js');

function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function escapeXml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function replaceTag(html, pattern, replacement) {
  if (!pattern.test(html)) {
    throw new Error(`Expected SEO tag pattern not found in index.html: ${pattern}`);
  }
  return html.replace(pattern, replacement);
}

function applyRouteSeo(baseTemplate, route, { siteUrl, siteName, defaultOgImageUrl }) {
  const title = escapeHtml(route.title);
  const desc = escapeHtml(route.description);
  const canonical = escapeHtml(route.canonicalUrl);
  const ogImage = escapeHtml(defaultOgImageUrl);
  const robots = escapeHtml(route.robots);

  let html = baseTemplate;
  html = replaceTag(html, /<title>[\s\S]*?<\/title>/, `<title>${title}</title>`);
  html = replaceTag(
    html,
    /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
    `<meta\n      name="description"\n      content="${desc}"\n    />`,
  );
  html = replaceTag(
    html,
    /<meta\s+name="robots"\s+content="[^"]*"\s*\/>/,
    `<meta name="robots" content="${robots}" />`,
  );
  html = replaceTag(
    html,
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/>/,
    `<link rel="canonical" href="${canonical}" />`,
  );
  html = replaceTag(
    html,
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:title" content="${title}" />`,
  );
  html = replaceTag(
    html,
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/,
    `<meta\n      property="og:description"\n      content="${desc}"\n    />`,
  );
  html = replaceTag(
    html,
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:url" content="${canonical}" />`,
  );
  html = replaceTag(
    html,
    /<meta\s+property="og:image"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:image" content="${ogImage}" />`,
  );
  html = replaceTag(
    html,
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/>/,
    `<meta name="twitter:title" content="${title}" />`,
  );
  html = replaceTag(
    html,
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/>/,
    `<meta\n      name="twitter:description"\n      content="${desc}"\n    />`,
  );
  html = replaceTag(
    html,
    /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/>/,
    `<meta name="twitter:image" content="${ogImage}" />`,
  );

  const jsonLd = JSON.stringify(
    {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: siteName,
      url: siteUrl,
      applicationCategory: 'UtilityApplication',
      operatingSystem: 'Web Browser',
      description:
        'Free online converter that transforms text, Markdown notes, and PDFs into realistic handwritten notebook pages in English and Arabic.',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
    },
    null,
    2,
  );

  html = replaceTag(
    html,
    /<script type="application\/ld\+json">[\s\S]*?<\/script>/,
    `<script type="application/ld+json">\n${jsonLd}\n    </script>`,
  );

  return html;
}

function buildSitemapXml(routes) {
  const urls = routes
    .filter((route) => route.indexable)
    .map((route) => {
      const lines = [`  <url>`, `    <loc>${escapeXml(route.canonicalUrl)}</loc>`];
      if (route.path === '/' || route.path === '/ar') {
        const en = routes.find((r) => r.path === '/').canonicalUrl;
        const ar = routes.find((r) => r.path === '/ar').canonicalUrl;
        for (const [lang, href] of [['en', en], ['ar', ar], ['x-default', en]]) {
          lines.push(`    <xhtml:link rel="alternate" hreflang="${lang}" href="${escapeXml(href)}" />`);
        }
      }
      if (route.changefreq) lines.push(`    <changefreq>${route.changefreq}</changefreq>`);
      if (route.priority) lines.push(`    <priority>${route.priority}</priority>`);
      lines.push(`  </url>`);
      return lines.join('\n');
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`;
}

function buildRobotsTxt(siteUrl) {
  return `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`;
}

const { renderLandingHtml, getSeoBuildData } = await import(pathToFileURL(serverEntryPath).href);
const seo = getSeoBuildData();
const appHtml = renderLandingHtml('en');
const appHtmlAr = renderLandingHtml('ar');

const template = fs.readFileSync(distHtmlPath, 'utf8');
const target = '<div id="root"></div>';

if (!template.includes(target)) {
  throw new Error('Could not find <div id="root"></div> placeholder in dist/index.html');
}

// Reciprocal language links + locale for the two landing pages
function applyLanguage(html, route, { siteUrl }) {
  const isAr = route.lang === 'ar';
  const alternates = [
    ['en', `${siteUrl}/`],
    ['ar', `${siteUrl}/ar`],
    ['x-default', `${siteUrl}/`],
  ]
    .map(([lang, href]) => `    <link rel="alternate" hreflang="${lang}" href="${href}" />`)
    .join('\n');

  return html
    .replace(/<html\b[^>]*>/, `<html lang="${route.lang}" dir="${isAr ? 'rtl' : 'ltr'}">`)
    .replace(/\s*<meta\s+property="og:locale"[^>]*>/g, '')
    .replace('"@type": "WebApplication",', `"@type": "WebApplication",\n  "inLanguage": "${route.lang}",`)
    .replace(
      '</head>',
      `${alternates}\n    <meta property="og:locale" content="${isAr ? 'ar_AR' : 'en_US'}" />\n  </head>`,
    );
}

for (const route of seo.routes) {
  let html = applyRouteSeo(template, route, seo);
  if (route.path === '/' || route.path === '/ar') {
    html = applyLanguage(html, route, seo);
    const body = route.lang === 'ar' ? appHtmlAr : appHtml;
    html = html.replace(target, () => `<div id="root">${body}</div>`);
  }
  const outPath = path.join(distDir, route.htmlFile);
  fs.writeFileSync(outPath, html, 'utf8');
}

fs.writeFileSync(path.join(distDir, 'sitemap.xml'), buildSitemapXml(seo.routes), 'utf8');
fs.writeFileSync(path.join(distDir, 'robots.txt'), buildRobotsTxt(seo.siteUrl), 'utf8');

fs.rmSync(serverDir, { recursive: true, force: true });

console.log(
  `Prerendered landing page (${appHtml.length} bytes), ${seo.routes.length} route HTML files, sitemap.xml, and robots.txt for ${seo.siteUrl}.`,
);
