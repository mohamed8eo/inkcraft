import { describe, expect, it } from 'vitest';
import {
  deriveTitleFromContent,
  deriveTitleFromPdfFilename,
  getManuscriptExcerpt,
  isDefaultManuscriptTitle,
  resolveAutoTitle,
} from '../titleHelper';

describe('deriveTitleFromContent', () => {
  it('uses the first non-empty line and strips leading heading markers', () => {
    expect(deriveTitleFromContent('\n\n# Data Communication\n\nBody text')).toBe(
      'Data Communication'
    );
  });

  it('strips inline Markdown formatting and links', () => {
    expect(deriveTitleFromContent('**Exam** notes on [TCP/IP](https://example.com) ==week 4==')).toBe(
      'Exam notes on TCP/IP week 4'
    );
  });

  it('supports Arabic RTL text cleanly', () => {
    expect(deriveTitleFromContent('## ملخص شبكات الحاسوب\nالنص الأساسي هنا')).toBe(
      'ملخص شبكات الحاسوب'
    );
  });

  it('skips structural-only lines like rules, page breaks, and fences', () => {
    expect(deriveTitleFromContent('---\n```js\nReal Title\nsecond line')).toBe('Real Title');
    expect(deriveTitleFromContent('---page---\n[[signature]]\n- [x] Final Review')).toBe(
      'Final Review'
    );
  });

  it('returns empty string for blank content', () => {
    expect(deriveTitleFromContent('   \n\t\n')).toBe('');
  });

  it('truncates long first lines at a word boundary', () => {
    const long =
      'Introduction to Distributed Systems and Fault Tolerant Consensus Algorithms in Practice';
    const result = deriveTitleFromContent(long, 40);
    expect(result.length).toBeLessThanOrEqual(40);
    expect(result).toBe('Introduction to Distributed Systems and');
  });
});

describe('deriveTitleFromPdfFilename', () => {
  it('strips the .pdf extension case-insensitively and trims whitespace', () => {
    expect(deriveTitleFromPdfFilename('  Lecture 04 - Networks.PDF  ')).toBe(
      'Lecture 04 - Networks'
    );
  });

  it('returns empty string when filename is only extension', () => {
    expect(deriveTitleFromPdfFilename('.pdf')).toBe('');
  });
});

describe('isDefaultManuscriptTitle', () => {
  it('detects empty and built-in placeholder titles', () => {
    expect(isDefaultManuscriptTitle('')).toBe(true);
    expect(isDefaultManuscriptTitle('   ')).toBe(true);
    expect(isDefaultManuscriptTitle('Untitled manuscript')).toBe(true);
    expect(isDefaultManuscriptTitle('مستند جديد')).toBe(true);
    expect(isDefaultManuscriptTitle('Biology Notes')).toBe(false);
  });
});

describe('resolveAutoTitle', () => {
  it('tracks the first line when unlocked', () => {
    expect(
      resolveAutoTitle({ title: '', titleLocked: false }, 'First line\nSecond line')
    ).toBe('First line');
  });

  it('preserves a locked manual title', () => {
    expect(
      resolveAutoTitle({ title: 'My Custom Title', titleLocked: true }, 'New first line')
    ).toBe('My Custom Title');
  });

  it('preserves non-default legacy titles without titleLocked', () => {
    expect(
      resolveAutoTitle({ title: 'Saved Thesis Draft' }, 'Different first line')
    ).toBe('Saved Thesis Draft');
  });

  it('auto-derives legacy default placeholder titles', () => {
    expect(
      resolveAutoTitle({ title: 'Untitled manuscript' }, '# Chemistry Lab')
    ).toBe('Chemistry Lab');
  });

  it('uses the PDF filename when unlocked and backed by a PDF', () => {
    expect(
      resolveAutoTitle(
        { title: '', titleLocked: false, sourceType: 'pdf', sourceFileName: 'Chapter 2.pdf' },
        '# Extracted heading'
      )
    ).toBe('Chapter 2');
  });
});

describe('getManuscriptExcerpt', () => {
  it('strips Markdown table pipes and separator rows into clean text', () => {
    const md = [
      '# Schedule',
      '| Day | Topic |',
      '| --- | :---: |',
      '| Mon | Networks |',
      '| Tue | Compilers |',
    ].join('\n');
    expect(getManuscriptExcerpt(md)).toBe(
      'Schedule\nDay · Topic\nMon · Networks\nTue · Compilers'
    );
  });

  it('strips Inkcraft custom tags, rules, highlights, and HTML tags', () => {
    const md = '---\n---page---\n[[signature]]\n<u>Hello</u> ==world== [[date:DD/MM/YYYY]]\n- [x] Done';
    expect(getManuscriptExcerpt(md)).toBe('Hello world\n• Done');
  });

  it('handles Arabic RTL tables and headings cleanly', () => {
    const md = '## جدول المذاكرة\n| المادة | الساعة |\n| --- | --- |\n| فيزياء | 5:00 |';
    expect(getManuscriptExcerpt(md)).toBe('جدول المذاكرة\nالمادة · الساعة\nفيزياء · 5:00');
  });
});
