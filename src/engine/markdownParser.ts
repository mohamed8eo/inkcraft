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
  | { kind: 'list-item'; ordered: boolean; index: number; checked?: boolean; spans: StyledSpan[] }
  | { kind: 'code'; text: string }
  | { kind: 'table'; headers: StyledSpan[][]; rows: StyledSpan[][][] }
  | { kind: 'hr' }
  | { kind: 'page-break' };

/**
 * Parse inline markdown tokens + support ==highlight== and <u>underline</u>.
 */
function parseInlineText(raw: string, baseStyle: Partial<StyledSpan> = {}): StyledSpan[] {
  const result: StyledSpan[] = [];
  // First split custom ==highlight== syntax
  const parts = raw.split(/(==[^=\n]+==)/g);
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('==') && part.endsWith('==') && part.length > 4) {
      result.push(...parseInlineTokens(marked.lexer(part.slice(2, -2)), { ...baseStyle, highlight: true }));
    } else {
      result.push(...parseInlineTokens(marked.lexer(part), baseStyle));
    }
  }
  return result;
}

function flattenInlineTokens(tokens: Token[] | undefined, style: Partial<StyledSpan>): StyledSpan[] {
  if (!tokens) return [];
  const out: StyledSpan[] = [];

  for (const tok of tokens) {
    switch (tok.type) {
      case 'text': {
        const t = tok as Tokens.Text;
        if (t.tokens && t.tokens.length > 0) {
          out.push(...flattenInlineTokens(t.tokens, style));
        } else {
          // Handle inline <u>...</u> inside text
          const uParts = t.text.split(/(<u>.*?<\/u>)/gi);
          for (const up of uParts) {
            if (!up) continue;
            if (/^<u>.*<\/u>$/i.test(up)) {
              out.push({ text: up.slice(3, -4), ...style, underline: true });
            } else {
              out.push({ text: up, ...style });
            }
          }
        }
        break;
      }
      case 'strong':
        out.push(...flattenInlineTokens((tok as Tokens.Strong).tokens, { ...style, bold: true }));
        break;
      case 'em':
        out.push(...flattenInlineTokens((tok as Tokens.Em).tokens, { ...style, italic: true }));
        break;
      case 'del':
        out.push(...flattenInlineTokens((tok as Tokens.Del).tokens, { ...style, strike: true }));
        break;
      case 'codespan':
        out.push({ text: (tok as Tokens.Codespan).text, ...style, code: true });
        break;
      case 'link':
        out.push(...flattenInlineTokens((tok as Tokens.Link).tokens, { ...style, underline: true }));
        break;
      case 'escape':
        out.push({ text: (tok as Tokens.Escape).text, ...style });
        break;
      case 'br':
        out.push({ text: '\n', ...style });
        break;
      case 'paragraph':
        out.push(...flattenInlineTokens((tok as Tokens.Paragraph).tokens, style));
        break;
      case 'html': {
        const raw = (tok as Tokens.HTML).raw.trim();
        if (/^<u>$/i.test(raw)) {
          style = { ...style, underline: true };
        } else if (/^<\/u>$/i.test(raw)) {
          style = { ...style, underline: false };
        }
        break;
      }
      default: {
        const rawText = (tok as { text?: string }).text;
        if (rawText) out.push({ text: rawText, ...style });
      }
    }
  }
  return out;
}

function parseInlineTokens(tokens: Token[], style: Partial<StyledSpan>): StyledSpan[] {
  const out: StyledSpan[] = [];
  for (const t of tokens) {
    if (t.type === 'paragraph') {
      out.push(...flattenInlineTokens((t as Tokens.Paragraph).tokens, style));
    } else if (t.type === 'text') {
      out.push(...flattenInlineTokens([t], style));
    } else if (t.type === 'space') {
      // skip block spacing
    } else {
      out.push(...flattenInlineTokens([t], style));
    }
  }
  return out;
}

export function parseMarkdownToBlocks(markdown: string): DocBlock[] {
  if (!markdown.trim()) return [];
  const blocks: DocBlock[] = [];
  const tokens = marked.lexer(markdown);

  for (const token of tokens) {
    switch (token.type) {
      case 'heading': {
        const h = token as Tokens.Heading;
        blocks.push({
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
          blocks.push({ kind: 'page-break' });
        } else {
          blocks.push({
            kind: 'paragraph',
            spans: parseInlineText(p.text),
          });
        }
        break;
      }
      case 'blockquote': {
        const bq = token as Tokens.Blockquote;
        blocks.push({
          kind: 'blockquote',
          spans: parseInlineText(bq.text),
        });
        break;
      }
      case 'list': {
        const list = token as Tokens.List;
        let idx = typeof list.start === 'number' ? list.start : 1;
        for (const item of list.items) {
          // Strip task checkbox prefix if marked leaves it in text
          const cleanText = item.text.replace(/^\[[ xX]\]\s+/, '');
          blocks.push({
            kind: 'list-item',
            ordered: Boolean(list.ordered),
            index: idx++,
            checked: item.task ? Boolean(item.checked) : undefined,
            spans: parseInlineText(cleanText),
          });
        }
        break;
      }
      case 'code': {
        const c = token as Tokens.Code;
        blocks.push({ kind: 'code', text: c.text });
        break;
      }
      case 'table': {
        const tbl = token as Tokens.Table;
        const headers = tbl.header.map((cell) => parseInlineText(cell.text, { bold: true }));
        const rows = tbl.rows.map((row) => row.map((cell) => parseInlineText(cell.text)));
        blocks.push({ kind: 'table', headers, rows });
        break;
      }
      case 'hr':
        blocks.push({ kind: 'hr' });
        break;
      default:
        break;
    }
  }
  return blocks;
}

export function spansToPlainText(spans: StyledSpan[]): string {
  return spans.map((s) => s.text).join('');
}
