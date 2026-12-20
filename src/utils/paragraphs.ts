import type { BibleTranslation, Verse } from '../types/bible';

/**
 * Groups a chapter's verses into paragraphs using each verse's `isParagraphStart`
 * flag, falling back to the KJV chapter's paragraph breaks when the active
 * translation has no paragraph markers of its own.
 */
export function groupVersesIntoParagraphs(
  verses: Verse[],
  bookName: string,
  chapterNumber: number,
  translations: BibleTranslation[] = []
): Verse[][] {
  if (verses.length === 0) return [];

  const hasOwnParagraphs = verses.some((v) => Boolean(v.isParagraphStart));
  let kjvParagraphStarts: Set<number> | null = null;

  if (!hasOwnParagraphs) {
    const kjv = translations.find((t) => t.id === 'kjv');
    const kjvBook = kjv?.books.find(
      (b) => b.name.toLowerCase() === bookName.toLowerCase()
    );
    const kjvChapter = kjvBook?.chapters.find((c) => c.chapter === chapterNumber);
    if (kjvChapter) {
      kjvParagraphStarts = new Set(
        kjvChapter.verses.filter((kv) => kv.isParagraphStart).map((kv) => kv.verse)
      );
    }
  }

  const paragraphs: Verse[][] = [];
  let currentParagraph: Verse[] = [];

  verses.forEach((v, idx) => {
    const startsNew = hasOwnParagraphs
      ? Boolean(v.isParagraphStart)
      : Boolean(kjvParagraphStarts?.has(v.verse));

    if (startsNew && idx > 0 && currentParagraph.length > 0) {
      paragraphs.push(currentParagraph);
      currentParagraph = [v];
    } else {
      currentParagraph.push(v);
    }
  });

  if (currentParagraph.length > 0) {
    paragraphs.push(currentParagraph);
  }

  return paragraphs;
}
