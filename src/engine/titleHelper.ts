const DEFAULT_TITLES = new Set(['untitled manuscript', 'مستند جديد']);

/**
 * Returns true if the given title is empty or one of the app's built-in
 * placeholder titles for an unnamed manuscript.
 */
export function isDefaultManuscriptTitle(title: string): boolean {
  const trimmed = title.trim();
  if (!trimmed) return true;
  return DEFAULT_TITLES.has(trimmed.toLowerCase());
}

/**
 * Turns a PDF filename (e.g. "Lecture 04 - Networks.pdf") into a clean
 * manuscript title by stripping the `.pdf` extension and trimming whitespace.
 */
export function deriveTitleFromPdfFilename(fileName: string, maxLength = 80): string {
  const stripped = fileName
    .trim()
    .replace(/\.pdf$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!stripped) return '';
  return truncateAtWord(stripped, maxLength);
}

/**
 * Derives a clean manuscript title from the first meaningful non-empty line
 * of Markdown text. Strips leading block markers (headings, quotes, lists,
 * checklists) and inline formatting markers while preserving LTR/RTL text.
 */
export function deriveTitleFromContent(content: string, maxLength = 72): string {
  const lines = content.split(/\r?\n/);

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Skip structural-only lines that make poor titles
    if (/^(?:---page---|[-*_]{3,}|```.*)$/i.test(trimmed)) continue;
    if (/^\[\[\s*signature\s*\]\]$/i.test(trimmed)) continue;

    const cleaned = trimmed
      // Leading Markdown block markers
      .replace(/^#{1,6}\s+/, '')
      .replace(/^(?:>\s*)+/, '')
      .replace(/^[-*+]\s+\[[ xX]\]\s+/, '')
      .replace(/^[-*+]\s+/, '')
      .replace(/^\d+[.)]\s+/, '')
      // Simple inline HTML tags (e.g. <u>...</u>)
      .replace(/<\/?[a-zA-Z][^>]*>/g, '')
      // Markdown links: [label](url) -> label
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      // Inline emphasis / highlight / strike / code markers
      .replace(/(\*\*|__|~~|==|`)/g, '')
      .replace(/(^|\s)\*(\S)/g, '$1$2')
      .replace(/(\S)\*(\s|$)/g, '$1$2')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleaned) continue;
    return truncateAtWord(cleaned, maxLength);
  }

  return '';
}

function truncateAtWord(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  const sliced = text.slice(0, maxLength);
  const lastSpace = sliced.lastIndexOf(' ');
  const cut = lastSpace >= Math.floor(maxLength * 0.6) ? sliced.slice(0, lastSpace) : sliced;
  return cut.replace(/[\s,.;:–—-]+$/, '').trim();
}

export interface AutoTitleTarget {
  title: string;
  titleLocked?: boolean;
  sourceType?: 'note' | 'pdf';
  sourceFileName?: string;
}

/**
 * Resolves what a manuscript's title should be after its content changes.
 * - Manually locked titles (or PDF titles locked on import) are preserved.
 * - Legacy manuscripts without `titleLocked` preserve non-default custom titles.
 * - Unlocked manuscripts follow the first non-empty line of text, falling back
 *   to the PDF filename if the manuscript came from a PDF.
 */
export function resolveAutoTitle(manuscript: AutoTitleTarget, nextContent: string): string {
  if (manuscript.titleLocked === true) {
    return manuscript.title;
  }
  if (manuscript.titleLocked === undefined && !isDefaultManuscriptTitle(manuscript.title)) {
    return manuscript.title;
  }
  if (manuscript.sourceType === 'pdf' && manuscript.sourceFileName) {
    return deriveTitleFromPdfFilename(manuscript.sourceFileName) || deriveTitleFromContent(nextContent);
  }
  return deriveTitleFromContent(nextContent);
}

/**
 * Produces a clean, readable plain-text excerpt for Library preview cards.
 * Strips Markdown formatting, table pipe syntax/separator rows, code fences,
 * horizontal rules, and Inkcraft custom tags (`---page---`, `[[signature]]`, `[[date]]`).
 */
export function getManuscriptExcerpt(content: string, maxLength = 220): string {
  const lines = content.split(/\r?\n/);
  const cleanedLines: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Skip structural-only lines, page breaks, code fences, rules, and signature stamps
    if (/^(?:---page---|[-*_]{3,}|```.*|\~\~\~.*)$/i.test(trimmed)) continue;
    if (/^\[\[\s*signature\s*\]\]$/i.test(trimmed)) continue;
    // Skip Markdown table alignment/separator rows (e.g. | --- | :---: | ---: |)
    if (/^\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)+\|?$/.test(trimmed)) continue;

    let line = trimmed;

    // Convert Markdown table data rows into clean readable text without pipes
    if (line.includes('|') && (line.startsWith('|') || line.endsWith('|') || (line.match(/\|/g)?.length ?? 0) >= 2)) {
      const cells = line
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((c) => c.trim())
        .filter(Boolean);
      if (cells.length === 0) continue;
      line = cells.join(' · ');
    }

    line = line
      // Leading Markdown block markers
      .replace(/^#{1,6}\s+/, '')
      .replace(/^(?:>\s*)+/, '')
      .replace(/^[-*+]\s+\[[ xX]\]\s+/, '• ')
      // Inkcraft inline date tags -> strip or show short format placeholder cleanly
      .replace(/\[\[\s*date(?::[^\]]+)?\s*\]\]/gi, '')
      // Simple inline HTML tags (e.g. <u>...</u>)
      .replace(/<\/?[a-zA-Z][^>]*>/g, '')
      // Markdown links: [label](url) -> label
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      // Inline emphasis / highlight / strike / code markers
      .replace(/(\*\*|__|~~|==|`)/g, '')
      .replace(/(^|\s)\*(\S)/g, '$1$2')
      .replace(/(\S)\*(\s|$)/g, '$1$2')
      .replace(/\s+/g, ' ')
      .trim();

    if (line) {
      cleanedLines.push(line);
    }
  }

  return cleanedLines.join('\n').trim().slice(0, maxLength);
}
