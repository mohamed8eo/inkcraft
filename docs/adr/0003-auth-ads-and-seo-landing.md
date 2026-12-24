# Optional free accounts, respectful ads, and public SEO landing page

While **Inkcraft** remains 100% free with no paywalls or subscriptions, the architecture evolves from a pure local-only tool to a public web app hosted on Vercel (`inkcraft.app` target) with:

- **Supabase Auth** supporting Email/Password, Google, and GitHub sign-in (with graceful local-only fallback when env vars are unconfigured).
- **Guest Mode + Free Member Perks**: Core handwriting studio works immediately without an account, while selected features require a free sign-in.
- **Respectful Ad Monetization**: Designated Google AdSense `<AdSlot />` placements (Landing page, Export modal, compact Inspector card) and a brief 5–10s ad view inside the Export flow while pages render—no popups, no on-click hijack ads.
- **Public Landing & Legal Routes**: `/`, `/studio`, `/auth`, `/privacy`, and `/terms` with full SEO metadata, `sitemap.xml`, `robots.txt`, and JSON-LD structured data.

## Considered Options

- **Keep 100% anonymous local-only**: Rejected because the user wants free accounts (for member features & cross-device sync), discoverability on Google Search, and ad-supported sustainability.
- **Subscription paywalls / usage quotas**: Rejected—everything stays free for students, supported strictly by respectful ads.

## Consequences

- `docs/adr/0001-local-first-client-only.md` is superseded for auth/landing/ads, though **Manuscript** editing and Canvas rendering remain 100% client-side for speed and privacy.
- Requires `vercel.json` SPA rewrites plus static SEO files (`public/robots.txt`, `public/sitemap.xml`) and dynamic per-route `<head>` metadata.
- Heavy libraries (`pdf-lib`, `jszip`, `pdfjs-dist`) should be code-split/lazy-loaded to protect Lighthouse performance scores.
