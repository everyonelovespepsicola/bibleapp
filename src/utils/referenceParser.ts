import { findBookMeta } from './books';
import type { VerseReferenceQuery } from '../types/bible';

/**
 * Parses user input queries like:
 * - "john 3:16", "joh 3 16", "jn 3 16"
 * - "mat 13 12", "mt 13 12"
 * - "joh 1 13" or "joh 1:13"
 * - "1 cor 13 4-8"
 * - "genesis 1:1-5"
 * - "psalm 23"
 */
export function parseVerseReference(input: string): VerseReferenceQuery | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Never treat Strong's concordance numbers (e.g. H6153, G3056, H7225) as verse references!
  if (/^[HG]\d{1,5}$/i.test(trimmed)) {
    return null;
  }

  // 1. Standard pattern: Book name followed by chapter : or space verse (- verse)
  // e.g. "mat 13 12", "mat 13:12", "1 cor 13 4-8"
  const verseRangeRegex = /^\s*([0-9]?\s*[a-zA-Z.\s]+?)\s*(\d+)[\s:]+(\d+)(?:\s*[-–—]\s*(\d+))?\s*$/i;
  const match = trimmed.match(verseRangeRegex);

  if (match) {
    const rawBook = match[1].trim();
    const chapter = parseInt(match[2], 10);
    const startVerse = parseInt(match[3], 10);
    const endVerse = match[4] ? parseInt(match[4], 10) : startVerse;

    const bookMeta = findBookMeta(rawBook);
    if (bookMeta && chapter > 0 && chapter <= bookMeta.chapterCount) {
      return {
        bookName: bookMeta.name,
        matchedBookIndex: bookMeta.index,
        chapter,
        startVerse: Math.min(startVerse, endVerse),
        endVerse: Math.max(startVerse, endVerse),
      };
    }
  }

  // 2. Chapter-only pattern: e.g. "john 3", "john 14", "psalm 23", "psalm 119"
  // Checked before fused shorthand so valid chapter numbers (>= 10) are not misparsed as chapter:verse.
  const chapterOnlyRegex = /^\s*([0-9]?\s*[a-zA-Z.\s]+?)\s*(\d+)\s*$/i;
  const matchChapter = trimmed.match(chapterOnlyRegex);
  if (matchChapter) {
    const rawBook = matchChapter[1].trim();
    const chapter = parseInt(matchChapter[2], 10);
    const bookMeta = findBookMeta(rawBook);
    if (bookMeta && chapter > 0 && chapter <= bookMeta.chapterCount) {
      return {
        bookName: bookMeta.name,
        matchedBookIndex: bookMeta.index,
        chapter,
        startVerse: undefined,
        endVerse: undefined,
      };
    }
  }

  // 3. Compact fused pattern without spaces: e.g. "joh 113" -> John 1:13 or "john 316" -> John 3:16
  // Try matching letters followed by contiguous digits when the number exceeds the book's chapter count
  const fusedRegex = /^\s*([0-9]?\s*[a-zA-Z.]+)\s*(\d{2,4})\s*$/i;
  const matchFused = trimmed.match(fusedRegex);
  if (matchFused) {
    const rawBook = matchFused[1].trim();
    const digits = matchFused[2];
    const bookMeta = findBookMeta(rawBook);
    if (bookMeta) {
      // Test different split positions (chapter vs verse) that match the book's chapter count
      for (let splitAt = 1; splitAt < digits.length; splitAt++) {
        const chap = parseInt(digits.slice(0, splitAt), 10);
        const vNum = parseInt(digits.slice(splitAt), 10);
        if (chap > 0 && chap <= bookMeta.chapterCount && vNum > 0) {
          return {
            bookName: bookMeta.name,
            matchedBookIndex: bookMeta.index,
            chapter: chap,
            startVerse: vNum,
            endVerse: vNum,
          };
        }
      }
    }
  }

  return null;
}

/**
 * Parses multi-reference queries separated by semicolons, commas, line breaks, or spaces:
 * e.g. "mat 13 12; joh 1 13; rom 8 28; gen 1 1"
 *      "Matthew 7:13, 14"
 *      "Matthew 7:13 14"
 *      "Matthew 7:13, 14-16, 8:1"
 *      "Matthew 7:13 John 3:16"
 */
export function parseMultipleReferences(input: string): VerseReferenceQuery[] {
  const delimiterRegex = /[;\n\r]+|(?<=\d)\s*,\s*(?=[0-9a-zA-Z])/;
  const rawParts = input.split(delimiterRegex).map((p) => p.trim()).filter(Boolean);

  // Expand any part that contains space-separated verse continuations or multiple references
  // (e.g. "Matthew 7:13 14", "14 15", "Matthew 7:13 John 3:16") when it isn't a single valid reference.
  const parts: string[] = [];
  for (const rawPart of rawParts) {
    if (parseVerseReference(rawPart)) {
      parts.push(rawPart);
      continue;
    }
    const subParts = rawPart
      .split(
        /(?<=\d)\s+(?=\d+(?::\d+)?(?:\s*[-–—]\s*\d+)?(?:\s|$))|(?<=\d)\s+(?=(?:[1-3]\s*)?[a-zA-Z.]+\s+\d+)/
      )
      .map((p) => p.trim())
      .filter(Boolean);
    parts.push(...subParts);
  }

  if (parts.length <= 1) return [];

  const parsedList: VerseReferenceQuery[] = [];
  let lastParsed: VerseReferenceQuery | null = null;

  for (const part of parts) {
    const parsed = parseVerseReference(part);
    if (parsed) {
      parsedList.push(parsed);
      lastParsed = parsed;
      continue;
    }

    if (lastParsed) {
      // Continuation verse or verse range in the same book & chapter: e.g. "14" or "14-16"
      if (lastParsed.startVerse !== undefined) {
        const verseContMatch = part.match(/^(\d+)(?:\s*[-–—]\s*(\d+))?$/);
        if (verseContMatch) {
          const startVerse = parseInt(verseContMatch[1], 10);
          const endVerse = verseContMatch[2] ? parseInt(verseContMatch[2], 10) : startVerse;
          const contRef: VerseReferenceQuery = {
            bookName: lastParsed.bookName,
            matchedBookIndex: lastParsed.matchedBookIndex,
            chapter: lastParsed.chapter,
            startVerse: Math.min(startVerse, endVerse),
            endVerse: Math.max(startVerse, endVerse),
          };
          parsedList.push(contRef);
          lastParsed = contRef;
          continue;
        }
      }

      // Continuation chapter:verse(-verse) in the same book: e.g. "8:1" or "8:1-3"
      const chapVerseContMatch = part.match(/^(\d+):(\d+)(?:\s*[-–—]\s*(\d+))?$/);
      if (chapVerseContMatch) {
        const chapter = parseInt(chapVerseContMatch[1], 10);
        const startVerse = parseInt(chapVerseContMatch[2], 10);
        const endVerse = chapVerseContMatch[3] ? parseInt(chapVerseContMatch[3], 10) : startVerse;
        const contRef: VerseReferenceQuery = {
          bookName: lastParsed.bookName,
          matchedBookIndex: lastParsed.matchedBookIndex,
          chapter,
          startVerse: Math.min(startVerse, endVerse),
          endVerse: Math.max(startVerse, endVerse),
        };
        parsedList.push(contRef);
        lastParsed = contRef;
      }
    }
  }

  return parsedList;
}
