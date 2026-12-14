import { describe, it, expect } from 'vitest';
import { escapeHtml, toHtmlFormatted, toCleanPlainText } from '../src/utils/clipboard';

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
});
