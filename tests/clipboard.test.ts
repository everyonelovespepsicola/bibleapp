import { describe, it, expect } from 'vitest';
import {
  escapeHtml,
  toHtmlFormatted,
  toCleanPlainText,
  buildRichScriptureClipboard,
  buildGroupedScriptureClipboard,
} from '../src/utils/clipboard';

describe('clipboard HTML escaping and italics formatting', () => {
  it('escapes HTML special characters in titles and verse text', () => {
    expect(escapeHtml('Matches for "<script>alert(1)</script>" & more')).toBe(
      'Matches for &quot;&lt;script&gt;alert(1)&lt;/script&gt;&quot; &amp; more'
    );
  });

  it('escapes raw HTML while preserving KJV translator italics', () => {
    const input = 'And darkness *was* upon <the> face & *it was* good.';
    expect(toHtmlFormatted(input)).toBe(
      'And darkness <i style="font-style: italic;">was</i> upon &lt;the&gt; face &amp; <i style="font-style: italic;">it was</i> good.'
    );
    expect(toCleanPlainText(input)).toBe(
      'And darkness was upon <the> face & it was good.'
    );
  });

  it('groups consecutive verses into ranges and prefixes each group with its own reference header', () => {
    const { html, plain } = buildGroupedScriptureClipboard([
      { bookName: 'Mark', chapter: 1, verse: 1, text: 'The beginning of the gospel.' },
      { bookName: 'Mark', chapter: 1, verse: 2, text: 'As it *is* written.' },
      { bookName: '1 John', chapter: 4, verse: 8, text: 'God is love.' },
      { bookName: 'Genesis', chapter: 1, verse: 1, text: 'In the beginning.' },
    ]);

    expect(plain).toBe(
      'Mark 1:1-2 1 The beginning of the gospel. 2 As it is written.\n\n' +
        '1 John 4:8 8 God is love.\n\n' +
        'Genesis 1:1 1 In the beginning.'
    );
    expect(html).toContain('<b style="color: #b45309;">Mark 1:1-2</b>');
    expect(html).toContain('<i style="font-style: italic;">is</i>');
    expect(html).toContain('<b style="color: #b45309;">1 John 4:8</b>');
    expect(html).toContain('<b style="color: #b45309;">Genesis 1:1</b>');
  });

  it('appends the translation abbreviation when building single-verse and passage clipboard output', () => {
    const { html, plain } = buildRichScriptureClipboard(
      'Hebrews 9:16',
      [
        {
          verse: 16,
          text: 'For where a testament *is*, there must also of necessity be the death of the testator.',
        },
      ],
      undefined,
      'KJV'
    );

    expect(plain).toBe(
      'Hebrews 9:16 16 For where a testament is, there must also of necessity be the death of the testator. KJV'
    );
    expect(html).toContain('<b style="color: #b45309;">Hebrews 9:16</b>');
    expect(html).toContain('<i style="font-style: italic;">is</i>');
    expect(html).toContain('the death of the testator. KJV</p>');
  });

  it('appends the translation abbreviation at the end of grouped scripture clipboard output', () => {
    const { html, plain } = buildGroupedScriptureClipboard(
      [
        { bookName: 'Mark', chapter: 1, verse: 1, text: 'The beginning of the gospel.' },
        { bookName: 'Mark', chapter: 1, verse: 2, text: 'As it *is* written.' },
        { bookName: 'Genesis', chapter: 1, verse: 1, text: 'In the beginning.' },
      ],
      'KJV'
    );

    expect(plain).toBe(
      'Mark 1:1-2 1 The beginning of the gospel. 2 As it is written.\n\n' +
        'Genesis 1:1 1 In the beginning. KJV'
    );
    expect(html).toContain('<b style="color: #b45309;">Mark 1:1-2</b>');
    expect(html).toContain('As it <i style="font-style: italic;">is</i> written.</p>');
    expect(html).toContain('In the beginning. KJV</p>');
  });
});
