import { marked, type Token, type Tokens } from 'marked';

export interface StyledSpan {
  text: string;
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
  underline?: boolean;
  highlight?: boolean;
  code?: boolean;
}

export type DocBlock =
  | { kind: 'heading'; level: number; spans: StyledSpan[] }
  | { kind: 'paragraph'; spans: StyledSpan[] }
  | { kind: 'blockquote'; spans: StyledSpan[] }
  | {
      kind: 'list-item';
      ordered: boolean;
      index: number;
      checked?: boolean;
      indent?: number;
      spans: StyledSpan[];
    }
  | { kind: 'code'; text: string }
  | { kind: 'table'; headers: StyledSpan[][]; rows: StyledSpan[][][] }
  | { kind: 'hr' }
  | { kind: 'signature' }
  | { kind: 'page-break' };

/**
 * Expand `[[date]]` or `[[date:YYYY-MM-DD]]` / `[[date:DD/MM/YYYY]]` inline tags
 * into crisp human-readable date strings.
 */
export function expandDateTags(text: string, referenceDate: Date = new Date()): string {
  if (!text.includes('[[date')) return text;
  const yyyy = String(referenceDate.getFullYear());
  const mm = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const dd = String(referenceDate.getDate()).padStart(2, '0');
  const defaultFormatted = referenceDate.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return text.replace(/\[\[date(?::([^\]]+))?\]\]/gi, (_m, fmt?: string) => {
    if (!fmt || !fmt.trim()) return defaultFormatted;
    const f = fmt.trim();
    return f
      .replace(/YYYY/g, yyyy)
      .replace(/MM/g, mm)
      .replace(/DD/g, dd);
  });
}

/**
 * Scan raw text runs for custom inline tags (`==highlight==`, `<u>...</u>`)
 * while preserving the active outer style state across token boundaries so
 * nested combinations like `**bold ==highlighted** text==` or `<u>*italic*</u>`
 * stay properly styled.
 */
interface InlineState {
  underline: boolean;
  highlight: boolean;
}

function pushTextWithCustomMarkers(
  out: StyledSpan[],
  text: string,
  style: Partial<StyledSpan>,
  state: InlineState
): void {
  if (!text) return;
  const markerRe = /(==|<\/?u>)/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = markerRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const chunk = text.slice(lastIndex, match.index);
      const span: StyledSpan = { text: chunk, ...style };
      if (state.underline) span.underline = true;
      if (state.highlight) span.highlight = true;
      out.push(span);
    }
    const token = match[0].toLowerCase();
    if (token === '==') {
      state.highlight = !state.highlight;
    } else if (token === '<u>') {
      state.underline = true;
    } else if (token === '</u>') {
      state.underline = false;
    }
    lastIndex = markerRe.lastIndex;
  }

  if (lastIndex < text.length) {
    const chunk = text.slice(lastIndex);
    const span: StyledSpan = { text: chunk, ...style };
    if (state.underline) span.underline = true;
    if (state.highlight) span.highlight = true;
    out.push(span);
  }
}

function applyState(
  style: Partial<StyledSpan>,
  state: InlineState
): Partial<StyledSpan> {
  const next: Partial<StyledSpan> = { ...style };
  if (state.underline) next.underline = true;
  if (state.highlight) next.highlight = true;
  return next;
}

function flattenInlineTokens(
  tokens: Token[] | undefined,
  style: Partial<StyledSpan>,
  state: InlineState
): StyledSpan[] {
  if (!tokens) return [];
  const out: StyledSpan[] = [];

  for (const tok of tokens) {
    switch (tok.type) {
      case 'text': {
        const t = tok as Tokens.Text;
        if (t.tokens && t.tokens.length > 0) {
          out.push(...flattenInlineTokens(t.tokens, style, state));
        } else {
          pushTextWithCustomMarkers(out, t.text, style, state);
        }
        break;
      }
      case 'strong':
        out.push(
          ...flattenInlineTokens((tok as Tokens.Strong).tokens, { ...style, bold: true }, state)
        );
        break;
      case 'em':
        out.push(
          ...flattenInlineTokens((tok as Tokens.Em).tokens, { ...style, italic: true }, state)
        );
        break;
      case 'del':
        out.push(
          ...flattenInlineTokens((tok as Tokens.Del).tokens, { ...style, strike: true }, state)
        );
        break;
      case 'codespan':
        out.push({
          text: (tok as Tokens.Codespan).text,
          ...applyState(style, state),
          code: true,
        });
        break;
      case 'link':
        out.push(
          ...flattenInlineTokens(
            (tok as Tokens.Link).tokens,
            { ...style, underline: true },
            state
          )
        );
        break;
      case 'escape':
        out.push({
          text: (tok as Tokens.Escape).text,
          ...applyState(style, state),
        });
        break;
      case 'br':
        out.push({ text: '\n', ...applyState(style, state) });
        break;
      case 'paragraph':
        out.push(...flattenInlineTokens((tok as Tokens.Paragraph).tokens, style, state));
        break;
      case 'html': {
        const raw = (tok as Tokens.HTML).raw.trim().toLowerCase();
        if (raw === '<u>') {
          state.underline = true;
        } else if (raw === '</u>') {
          state.underline = false;
        }
        break;
      }
      default: {
        const rawText = (tok as { text?: string }).text;
        if (rawText) pushTextWithCustomMarkers(out, rawText, style, state);
      }
    }
  }
  return out;
}

/**
 * Parse inline markdown tokens + nested ==highlight== and <u>underline</u>.
 * Uses a single marked.lexer pass with a shared open-tag state so overlapping
 * markers like `**bold ==highlighted** text==` never split or break AST tokens.
 */
function parseInlineText(raw: string, baseStyle: Partial<StyledSpan> = {}): StyledSpan[] {
  if (!raw) return [];
  const expanded = expandDateTags(raw);
  const state: InlineState = {
    underline: Boolean(baseStyle.underline),
    highlight: Boolean(baseStyle.highlight),
  };
  const tokens = marked.lexer(expanded);
  const out: StyledSpan[] = [];
  for (const t of tokens) {
    if (t.type === 'paragraph') {
      out.push(...flattenInlineTokens((t as Tokens.Paragraph).tokens, baseStyle, state));
    } else if (t.type === 'text') {
      out.push(...flattenInlineTokens([t], baseStyle, state));
    } else if (t.type === 'space') {
      // skip block spacing
    } else {
      out.push(...flattenInlineTokens([t], baseStyle, state));
    }
  }
  return out;
}

function collectBlockTokens(tokens: Token[], out: DocBlock[], listDepth = 0): void {
  for (const token of tokens) {
    switch (token.type) {
      case 'heading': {
        const h = token as Tokens.Heading;
        out.push({
          kind: 'heading',
          level: h.depth,
          spans: parseInlineText(h.text),
        });
        break;
      }
      case 'paragraph': {
        const p = token as Tokens.Paragraph;
        const trimmed = p.text.trim();
        if (trimmed === '---page---' || trimmed === '\\pagebreak') {
          out.push({ kind: 'page-break' });
        } else if (/^\[\[signature\]\]$/i.test(trimmed)) {
          out.push({ kind: 'signature' });
        } else {
          out.push({
            kind: 'paragraph',
            spans: parseInlineText(p.text),
          });
        }
        break;
      }
      case 'blockquote': {
        const bq = token as Tokens.Blockquote;
        const innerBlocks: DocBlock[] = [];
        if (bq.tokens && bq.tokens.length > 0) {
          collectBlockTokens(bq.tokens, innerBlocks, listDepth);
        } else {
          innerBlocks.push({ kind: 'paragraph', spans: parseInlineText(bq.text) });
        }
        for (const inner of innerBlocks) {
          if (inner.kind === 'paragraph' || inner.kind === 'blockquote') {
            out.push({ kind: 'blockquote', spans: inner.spans });
          } else if (inner.kind === 'heading') {
            out.push({
              kind: 'blockquote',
              spans: inner.spans.map((s) => ({ ...s, bold: true })),
            });
          } else if (inner.kind === 'list-item') {
            const prefix = inner.ordered ? `${inner.index}. ` : '• ';
            out.push({
              kind: 'blockquote',
              spans: [{ text: prefix }, ...inner.spans],
            });
          } else {
            out.push(inner);
          }
        }
        break;
      }
      case 'list': {
        const list = token as Tokens.List;
        let idx = typeof list.start === 'number' ? list.start : 1;
        for (const item of list.items) {
          // Extract primary inline content separately from any nested sub-lists
          const inlineParts: string[] = [];
          const nestedLists: Tokens.List[] = [];
          if (item.tokens && item.tokens.length > 0) {
            for (const sub of item.tokens) {
              if (sub.type === 'list') {
                nestedLists.push(sub as Tokens.List);
              } else if (sub.type === 'text' || sub.type === 'paragraph') {
                const txt = (sub as { text?: string }).text ?? '';
                if (txt) inlineParts.push(txt);
              } else if ('raw' in sub && typeof sub.raw === 'string' && sub.type !== 'space') {
                const trimmedRaw = sub.raw.trim();
                if (trimmedRaw) inlineParts.push(trimmedRaw);
              }
            }
          }
          const rawPrimary = inlineParts.length > 0 ? inlineParts.join(' ') : item.text;
          const cleanText = rawPrimary.replace(/^\[[ xX]\]\s+/, '');
          out.push({
            kind: 'list-item',
            ordered: Boolean(list.ordered),
            index: idx++,
            checked: item.task ? Boolean(item.checked) : undefined,
            indent: listDepth > 0 ? listDepth : undefined,
            spans: parseInlineText(cleanText),
          });
          if (nestedLists.length > 0) {
            collectBlockTokens(nestedLists, out, listDepth + 1);
          }
        }
        break;
      }
      case 'code': {
        const c = token as Tokens.Code;
        out.push({ kind: 'code', text: c.text });
        break;
      }
      case 'table': {
        const tbl = token as Tokens.Table;
        const headers = tbl.header.map((cell) => parseInlineText(cell.text, { bold: true }));
        const rows = tbl.rows.map((row) => row.map((cell) => parseInlineText(cell.text)));
        out.push({ kind: 'table', headers, rows });
        break;
      }
      case 'hr':
        out.push({ kind: 'hr' });
        break;
      default:
        break;
    }
  }
}

export function parseMarkdownToBlocks(markdown: string): DocBlock[] {
  if (!markdown.trim()) return [];
  const blocks: DocBlock[] = [];
  const tokens = marked.lexer(markdown);
  collectBlockTokens(tokens, blocks, 0);
  return blocks;
}

export function spansToPlainText(spans: StyledSpan[]): string {
  return spans.map((s) => s.text).join('');
}
