import React from 'react';

/**
 * Escapes regex special characters.
 */
function escapeRegExp(string: string): string {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Extracts searchable terms from a query string.
 * Filters out single letters, digits, and punctuation.
 */
export function extractSearchTerms(query: string): string[] {
  if (!query || !query.trim()) return [];

  // Ignore Strong's references e.g. "H7225", "G3056" as word highlight terms
  if (/^[HG]\d{1,5}$/i.test(query.trim())) {
    return [];
  }

  return query
    .toLowerCase()
    .split(/\s+/)
    .map((term) => term.replace(/[^\p{L}\p{N}]/gu, ''))
    .filter((term) => term.length >= 2)
    .sort((a, b) => b.length - a.length);
}

/**
 * Renders text with optional search term highlighting and KJV translator italics (*word*).
 * Highlights words with a radiant golden glow mark.
 */
export function renderFormattedText(text: string, highlightQuery?: string): React.ReactNode {
  if (!text) return null;

  const terms = highlightQuery ? extractSearchTerms(highlightQuery) : [];

  // Helper to highlight terms inside a plain string chunk
  const highlightTermsInChunk = (chunk: string, keyPrefix: string): React.ReactNode => {
    if (terms.length === 0 || !chunk) return chunk;

    // Build regex matching whole word or word prefixes for terms
    const pattern = new RegExp(`(${terms.map(escapeRegExp).join('|')})`, 'gi');
    const subParts = chunk.split(pattern);

    if (subParts.length === 1) return chunk;

    return subParts.map((subPart, subIdx) => {
      const isMatch = terms.some((t) => t.toLowerCase() === subPart.toLowerCase());
      if (isMatch) {
        return (
          <mark
            key={`${keyPrefix}-m-${subIdx}`}
            className="bg-amber-400/30 text-amber-200 font-semibold px-0.5 py-0.5 rounded border-b border-amber-400/80 shadow-xs"
          >
            {subPart}
          </mark>
        );
      }
      return subPart;
    });
  };

  if (!text.includes('*')) {
    return highlightTermsInChunk(text, 'plain');
  }

  // Handle *italic* text while also highlighting terms inside and outside italics
  const parts = text.split(/(\*[^*]+\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      const innerText = part.slice(1, -1);
      return (
        <em key={index} className="italic text-slate-100 font-serif not-italic-markers">
          {highlightTermsInChunk(innerText, `em-${index}`)}
        </em>
      );
    }
    return highlightTermsInChunk(part, `txt-${index}`);
  });
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function toHtmlFormatted(text: string): string {
  return escapeHtml(text).replace(/\*([^*]+)\*/g, '<i style="font-style: italic;">$1</i>');
}

export function toCleanPlainText(text: string): string {
  return text.replace(/\*([^*]+)\*/g, '$1');
}

/**
 * Builds both rich HTML (for PowerPoint, Word, Google Slides) and plain text
 * representations for a single verse or multi-verse passage.
 */
export function buildRichScriptureClipboard(
  referenceTitle: string,
  verses: { verse: number; text: string }[],
  paragraphs?: { verse: number; text: string }[][],
  translationAbbreviation?: string
): { html: string; plain: string } {
  const abbrSuffix = translationAbbreviation?.trim()
    ? ` ${translationAbbreviation.trim()}`
    : '';
  const htmlSuffix = abbrSuffix ? escapeHtml(abbrSuffix) : '';

  let html = `<div style="font-family: Georgia, 'Times New Roman', serif; font-size: 16pt; color: #1e293b; line-height: 1.6;">`;
  const titleHtml = `<b style="color: #b45309;">${escapeHtml(referenceTitle)}</b> `;

  let plain = `${referenceTitle} `;

  if (paragraphs && paragraphs.length > 0) {
    paragraphs.forEach((para, pIdx) => {
      const isLast = pIdx === paragraphs.length - 1;
      const paraHtml = para
        .map(
          (v) =>
            `<sup style="font-size: 10pt; font-weight: bold; color: #b45309;">${v.verse}</sup> ${toHtmlFormatted(v.text)}`
        )
        .join(' ');
      const paraPlain = para
        .map((v) => `${v.verse} ${toCleanPlainText(v.text)}`)
        .join(' ');

      html += `<p style="margin-bottom: 10pt;">${pIdx === 0 ? titleHtml : ''}${paraHtml}${isLast ? htmlSuffix : ''}</p>`;
      plain += `${paraPlain}${isLast ? abbrSuffix : '\n\n'}`;
    });
  } else {
    verses.forEach((v, vIdx) => {
      const isLast = vIdx === verses.length - 1;
      const verseHtmlText = toHtmlFormatted(v.text);
      const versePlainText = toCleanPlainText(v.text);

      html += `<p style="margin-bottom: 6pt;">${vIdx === 0 ? titleHtml : ''}<sup style="font-size: 10pt; font-weight: bold; color: #b45309;">${v.verse}</sup> ${verseHtmlText}${isLast ? htmlSuffix : ''}</p>`;
      plain += `${vIdx > 0 ? '\n' : ''}${v.verse} ${versePlainText}${isLast ? abbrSuffix : ''}`;
    });
  }
  html += `</div>`;

  return { html, plain };
}

/**
 * Copies both HTML (for PowerPoint, Word, Google Slides) and Plain text
 * to the clipboard using the modern Clipboard API.
 */
export async function copyRichScripture(
  referenceTitle: string,
  verses: { verse: number; text: string }[],
  paragraphs?: { verse: number; text: string }[][],
  translationAbbreviation?: string
): Promise<void> {
  const { html, plain } = buildRichScriptureClipboard(
    referenceTitle,
    verses,
    paragraphs,
    translationAbbreviation
  );

  try {
    if (navigator.clipboard && window.ClipboardItem) {
      const blobHtml = new Blob([html], { type: 'text/html' });
      const blobText = new Blob([plain], { type: 'text/plain' });
      const item = new ClipboardItem({
        'text/html': blobHtml,
        'text/plain': blobText,
      });
      await navigator.clipboard.write([item]);
    } else {
      await navigator.clipboard.writeText(plain);
    }
  } catch (err) {
    // Fallback to text copy
    console.warn('ClipboardItem not supported or denied, falling back to writeText:', err);
    await navigator.clipboard.writeText(plain);
  }
}

export interface GroupedVerseInput {
  bookName: string;
  chapter: number;
  verse: number;
  text: string;
}

/**
 * Groups consecutive verses from the same book and chapter together and formats
 * each group with its own reference header (e.g. "Mark 1:1-4" or "1 John 4:8").
 */
export function buildGroupedScriptureClipboard(
  verses: GroupedVerseInput[]
): { html: string; plain: string } {
  const groups: GroupedVerseInput[][] = [];

  for (const v of verses) {
    const currentGroup = groups[groups.length - 1];
    const prev = currentGroup?.[currentGroup.length - 1];
    if (
      prev &&
      prev.bookName === v.bookName &&
      prev.chapter === v.chapter &&
      v.verse === prev.verse + 1
    ) {
      currentGroup.push(v);
    } else {
      groups.push([v]);
    }
  }

  let html = `<div style="font-family: Georgia, 'Times New Roman', serif; font-size: 16pt; color: #1e293b; line-height: 1.6;">`;
  const plainBlocks: string[] = [];

  for (const group of groups) {
    const first = group[0];
    const last = group[group.length - 1];
    const header =
      group.length === 1
        ? `${first.bookName} ${first.chapter}:${first.verse}`
        : `${first.bookName} ${first.chapter}:${first.verse}-${last.verse}`;

    const groupHtml = group
      .map(
        (v) =>
          `<sup style="font-size: 10pt; font-weight: bold; color: #b45309;">${v.verse}</sup> ${toHtmlFormatted(v.text)}`
      )
      .join(' ');
    const groupPlain = group
      .map((v) => `${v.verse} ${toCleanPlainText(v.text)}`)
      .join(' ');

    html += `<p style="margin-bottom: 10pt;"><b style="color: #b45309;">${escapeHtml(header)}</b> ${groupHtml}</p>`;
    plainBlocks.push(`${header} ${groupPlain}`);
  }

  html += `</div>`;
  return { html, plain: plainBlocks.join('\n\n') };
}

export async function copyGroupedScriptures(verses: GroupedVerseInput[]): Promise<void> {
  if (verses.length === 0) return;
  const { html, plain } = buildGroupedScriptureClipboard(verses);

  try {
    if (navigator.clipboard && window.ClipboardItem) {
      const blobHtml = new Blob([html], { type: 'text/html' });
      const blobText = new Blob([plain], { type: 'text/plain' });
      const item = new ClipboardItem({
        'text/html': blobHtml,
        'text/plain': blobText,
      });
      await navigator.clipboard.write([item]);
    } else {
      await navigator.clipboard.writeText(plain);
    }
  } catch (err) {
    console.warn('ClipboardItem not supported or denied, falling back to writeText:', err);
    await navigator.clipboard.writeText(plain);
  }
}
