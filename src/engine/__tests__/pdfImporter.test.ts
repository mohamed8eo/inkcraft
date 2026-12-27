import { describe, expect, it } from 'vitest';
import { reconstructMarkdownFromPages, type RawPdfItem } from '../pdfImporter';

const item = (
  text: string,
  x: number,
  y: number,
  opts: Partial<Omit<RawPdfItem, 'text' | 'x' | 'y'>> = {}
): RawPdfItem => ({
  text,
  x,
  y,
  size: opts.size ?? 12,
  width: opts.width ?? text.length * (opts.size ?? 12) * 0.52,
  isBold: opts.isBold ?? false,
});

describe('reconstructMarkdownFromPages', () => {
  it('preserves headings by font size and bold style', () => {
    const page: RawPdfItem[] = [
      item('Computer Networks', 50, 760, { size: 20, isBold: true }),
      item('Overview', 50, 725, { size: 15, isBold: true }),
      item('First sentence of the body text spans a nice wide line across the page.', 50, 700),
      item('Second wrapped line continues the same paragraph smoothly across here.', 50, 684),
      item('Key Term', 50, 650, { size: 12, isBold: true }),
      item('Definition text follows underneath on a normal body line with width.', 50, 632),
    ];

    const md = reconstructMarkdownFromPages([page]);
    expect(md).toContain('# Computer Networks');
    expect(md).toContain('## Overview');
    expect(md).toContain('### Key Term');
    expect(md).toContain(
      'First sentence of the body text spans a nice wide line across the page. Second wrapped line continues the same paragraph smoothly across here.'
    );
  });

  it('keeps multi-column PDF tables as Markdown tables instead of flattening', () => {
    const page: RawPdfItem[] = [
      item('HTTP Methods', 50, 740, { size: 16, isBold: true }),
      // Header row
      item('Method', 50, 705, { isBold: true }),
      item('Purpose', 180, 705, { isBold: true }),
      item('Safe', 420, 705, { isBold: true }),
      // Row 1
      item('GET', 50, 685),
      item('Fetch resource', 180, 685),
      item('Yes', 420, 685),
      // Row 2
      item('POST', 50, 665),
      item('Create resource', 180, 665),
      item('No', 420, 665),
      // Row 3
      item('DELETE', 50, 645),
      item('Remove resource', 180, 645),
      item('No', 420, 645),
    ];

    const md = reconstructMarkdownFromPages([page]);
    expect(md).toContain('| Method | Purpose | Safe |');
    expect(md).toContain('| --- | --- | --- |');
    expect(md).toContain('| GET | Fetch resource | Yes |');
    expect(md).toContain('| POST | Create resource | No |');
    expect(md).toContain('| DELETE | Remove resource | No |');
  });

  it('separates paragraphs on vertical gaps and preserves bullet/numbered lists', () => {
    const page: RawPdfItem[] = [
      item('This is the first paragraph with enough text to fill a line width.', 50, 720),
      item('It wraps onto a second line cleanly.', 50, 704),
      item('This is a brand new paragraph after a vertical gap between blocks.', 50, 670),
      item('• First bullet item', 50, 640),
      item('• Second bullet item', 50, 624),
      item('1. Step one', 50, 594),
      item('2. Step two', 50, 578),
    ];

    const md = reconstructMarkdownFromPages([page]);
    expect(md).toContain(
      'This is the first paragraph with enough text to fill a line width. It wraps onto a second line cleanly.\n\nThis is a brand new paragraph after a vertical gap between blocks.'
    );
    expect(md).toContain('- First bullet item');
    expect(md).toContain('- Second bullet item');
    expect(md).toContain('1. Step one');
    expect(md).toContain('2. Step two');
  });
});
