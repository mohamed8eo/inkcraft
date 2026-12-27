import { describe, expect, it } from 'vitest';
import { expandDateTags, parseMarkdownToBlocks, spansToPlainText } from '../markdownParser';

describe('parseMarkdownToBlocks', () => {
  it('handles empty or whitespace-only input', () => {
    expect(parseMarkdownToBlocks('')).toEqual([]);
    expect(parseMarkdownToBlocks('   \n\t  ')).toEqual([]);
  });

  it('preserves nested inline styles across ==highlight== and bold/italic markers', () => {
    const blocks = parseMarkdownToBlocks('**bold ==highlighted** text==');
    expect(blocks).toHaveLength(1);
    const para = blocks[0];
    expect(para.kind).toBe('paragraph');
    if (para.kind !== 'paragraph') return;

    expect(spansToPlainText(para.spans)).toBe('bold highlighted text');
    expect(para.spans.some((s) => s.text.includes('bold ') && s.bold && !s.highlight)).toBe(true);
    expect(para.spans.some((s) => s.text.includes('highlighted') && s.bold && s.highlight)).toBe(true);
    expect(para.spans.some((s) => s.text.includes(' text') && !s.bold && s.highlight)).toBe(true);
  });

  it('preserves <u>underline</u> nested with italic and bold', () => {
    const blocks = parseMarkdownToBlocks('<u>hello **world**</u>');
    expect(blocks).toHaveLength(1);
    const para = blocks[0];
    expect(para.kind).toBe('paragraph');
    if (para.kind !== 'paragraph') return;

    expect(spansToPlainText(para.spans)).toBe('hello world');
    expect(para.spans.every((s) => s.underline === true)).toBe(true);
    expect(para.spans.some((s) => s.text === 'world' && s.bold && s.underline)).toBe(true);
  });

  it('parses nested lists with indent depth', () => {
    const md = `- Parent\n  - Child 1\n  - Child 2\n- Sibling`;
    const blocks = parseMarkdownToBlocks(md);
    const items = blocks.filter((b) => b.kind === 'list-item');
    expect(items).toHaveLength(4);
    expect(items[0].kind === 'list-item' && items[0].indent).toBeUndefined();
    expect(items[1].kind === 'list-item' && items[1].indent).toBe(1);
    expect(items[2].kind === 'list-item' && items[2].indent).toBe(1);
    expect(items[3].kind === 'list-item' && items[3].indent).toBeUndefined();
  });

  it('preserves multi-paragraph and list content inside blockquotes', () => {
    const md = `> First paragraph\n>\n> - Quoted item\n> - Second item`;
    const blocks = parseMarkdownToBlocks(md);
    expect(blocks.every((b) => b.kind === 'blockquote')).toBe(true);
    expect(blocks.length).toBeGreaterThanOrEqual(3);
  });

  it('parses tables while preserving inline cell formatting', () => {
    const md = `| Term | Meaning |\n| --- | --- |\n| **HTTP** | ==stateless== protocol |`;
    const blocks = parseMarkdownToBlocks(md);
    expect(blocks).toHaveLength(1);
    const tbl = blocks[0];
    expect(tbl.kind).toBe('table');
    if (tbl.kind !== 'table') return;

    expect(tbl.headers).toHaveLength(2);
    expect(tbl.rows[0][0].some((s) => s.text === 'HTTP' && s.bold)).toBe(true);
    expect(tbl.rows[0][1].some((s) => s.text === 'stateless' && s.highlight)).toBe(true);
  });

  it('recognizes explicit page break markers', () => {
    const blocks = parseMarkdownToBlocks('Page one\n\n---page---\n\nPage two');
    expect(blocks.map((b) => b.kind)).toEqual(['paragraph', 'page-break', 'paragraph']);
  });

  it('parses [[signature]] as a dedicated signature block', () => {
    const blocks = parseMarkdownToBlocks('Sincerely,\n\n[[signature]]');
    expect(blocks.map((b) => b.kind)).toEqual(['paragraph', 'signature']);
  });

  it('expands [[date]] and formatted [[date:DD/MM/YYYY]] tags inline', () => {
    const ref = new Date(2026, 11, 27); // Dec 27, 2026
    expect(expandDateTags('Date: [[date:DD/MM/YYYY]]', ref)).toBe('Date: 27/12/2026');
    expect(expandDateTags('ISO [[date:YYYY-MM-DD]]', ref)).toBe('ISO 2026-12-27');
    expect(expandDateTags('Today: [[date]]', ref)).toContain('2026');
  });
});
