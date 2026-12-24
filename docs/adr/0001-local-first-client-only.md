# Local-first client-only architecture

We are building the app as a pure browser SPA with no backend, authentication, or usage paywalls. All **Manuscript** storage uses `IndexedDB`, PDF text extraction uses `pdfjs-dist` in a Web Worker, and PNG/ZIP/PDF export runs entirely in the browser.

## Considered Options

- **Next.js + server rendering / DB**: Rejected for v1 because user text stays private on the device ("Your text stays on your device"), hosting is free and static, and PDF/canvas rendering is CPU-bound on the client anyway.
- **Server-side PDF/OCR pipeline**: Rejected to avoid infrastructure costs and privacy concerns until scanned-PDF OCR is explicitly requested.

## Consequences

- Every feature must work offline/locally after initial load (except optional Google Font fetches, which should be cached cleanly).
- Scanned image-only PDFs cannot be extracted on a server; we must handle them gracefully client-side (warn user or offer optional client-side OCR later).
