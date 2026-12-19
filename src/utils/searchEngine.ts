import type { BibleTranslation, FlatVerse, SearchFilter } from '../types/bible';
import { parseVerseReference, parseMultipleReferences } from './referenceParser';
import { CANONICAL_BOOKS, findBookMeta } from './books';

export interface SearchResult {
  type: 'reference' | 'keyword';
  title: string;
  count: number;
  verses: FlatVerse[];
}

export function searchBible(
  translation: BibleTranslation,
  query: string,
  filter?: SearchFilter,
  limit = 100000
): SearchResult {
  const trimmed = query.trim();
  if (!trimmed) {
    return { type: 'keyword', title: '', count: 0, verses: [] };
  }

  // 1. Try Multiple References Parser first (e.g. "John 3:16; Genesis 1:1; Romans 8:28")
  const multiRefs = parseMultipleReferences(trimmed);
  if (multiRefs.length > 0) {
    const collectedVerses: FlatVerse[] = [];
    const titles: string[] = [];

    for (const refQuery of multiRefs) {
      const bookIdx = translation.books.findIndex((b) => {
        const meta = findBookMeta(b.name);
        return (
          meta?.index === refQuery.matchedBookIndex ||
          b.name.toLowerCase() === refQuery.bookName.toLowerCase() ||
          (b.abbrev && b.abbrev.toLowerCase() === refQuery.bookName.toLowerCase())
        );
      });
      const book = bookIdx !== -1 ? translation.books[bookIdx] : undefined;

      if (book) {
        const chapter = book.chapters.find((c) => c.chapter === refQuery.chapter);
        if (chapter) {
          let matchedVerses = chapter.verses;
          if (refQuery.startVerse !== undefined) {
            const start = refQuery.startVerse;
            const end = refQuery.endVerse ?? start;
            matchedVerses = chapter.verses.filter((v) => v.verse >= start && v.verse <= end);
          }

          if (matchedVerses.length > 0) {
            let itemTitle = `${book.name} ${chapter.chapter}`;
            if (refQuery.startVerse !== undefined) {
              itemTitle += `:${refQuery.startVerse}`;
              if (refQuery.endVerse && refQuery.endVerse !== refQuery.startVerse) {
                itemTitle += `-${refQuery.endVerse}`;
              }
            }
            titles.push(itemTitle);
          }

          for (const v of matchedVerses) {
            collectedVerses.push({
              bookIndex: bookIdx,
              bookName: book.name,
              chapter: chapter.chapter,
              verse: v.verse,
              text: v.text,
              strongsText: v.strongsText,
              reference: `${book.name} ${chapter.chapter}:${v.verse}`,
            });
          }
        }
      }
    }

    if (collectedVerses.length > 0) {
      return {
        type: 'reference',
        title: titles.join('; '),
        count: collectedVerses.length,
        verses: collectedVerses,
      };
    }
  }

  // 2. Try Single Reference Parser
  const refQuery = parseVerseReference(trimmed);
  if (refQuery) {
    const bookIdx = translation.books.findIndex((b) => {
      const meta = findBookMeta(b.name);
      return (
        meta?.index === refQuery.matchedBookIndex ||
        b.name.toLowerCase() === refQuery.bookName.toLowerCase() ||
        (b.abbrev && b.abbrev.toLowerCase() === refQuery.bookName.toLowerCase())
      );
    });
    const book = bookIdx !== -1 ? translation.books[bookIdx] : undefined;

    if (book) {
      const chapter = book.chapters.find((c) => c.chapter === refQuery.chapter);
      if (chapter) {
        let matchedVerses = chapter.verses;
        if (refQuery.startVerse !== undefined) {
          const start = refQuery.startVerse;
          const end = refQuery.endVerse ?? start;
          matchedVerses = chapter.verses.filter((v) => v.verse >= start && v.verse <= end);
        }

        const flatResults: FlatVerse[] = matchedVerses.map((v) => ({
          bookIndex: bookIdx,
          bookName: book.name,
          chapter: chapter.chapter,
          verse: v.verse,
          text: v.text,
          strongsText: v.strongsText,
          reference: `${book.name} ${chapter.chapter}:${v.verse}`,
        }));

        let rangeTitle = `${book.name} ${chapter.chapter}`;
        if (refQuery.startVerse !== undefined) {
          rangeTitle += `:${refQuery.startVerse}`;
          if (refQuery.endVerse && refQuery.endVerse !== refQuery.startVerse) {
            rangeTitle += `-${refQuery.endVerse}`;
          }
        }

        return {
          type: 'reference',
          title: rangeTitle,
          count: flatResults.length,
          verses: flatResults,
        };
      }
    }
  }

  // 3. Fall back to Keyword / Word Search
  const terms = trimmed.toLowerCase().split(/\s+/).filter(Boolean);
  const results: FlatVerse[] = [];

  for (let bIdx = 0; bIdx < translation.books.length; bIdx++) {
    const book = translation.books[bIdx];
    const canonicalMeta = findBookMeta(book.name) || CANONICAL_BOOKS[bIdx];

    if (filter?.bookIndex !== undefined && canonicalMeta && canonicalMeta.index !== filter.bookIndex) {
      continue;
    }

    if (filter?.testament && filter.testament !== 'ALL' && canonicalMeta) {
      if (canonicalMeta.testament !== filter.testament) {
        continue;
      }
    }

    for (const chap of book.chapters) {
      for (const v of chap.verses) {
        // Strip markdown asterisks so search matches naturally regardless of italics
        const cleanVerseText = v.text.replace(/\*/g, '').toLowerCase();
        const matchesAll = terms.every((t) => {
          // If searching by Strong's number e.g. "H7225", "G3056", or zero-padded "g0026"
          const strongsMatch = t.match(/^([hg])0*(\d+)$/i);
          if (strongsMatch) {
            const normalized = `${strongsMatch[1].toLowerCase()}${strongsMatch[2]}`;
            return (v.strongsText || '').toLowerCase().includes(`[${normalized}]`);
          }
          return cleanVerseText.includes(t);
        });

        if (matchesAll) {
          results.push({
            bookIndex: bIdx,
            bookName: book.name,
            chapter: chap.chapter,
            verse: v.verse,
            text: v.text,
            strongsText: v.strongsText,
            reference: `${book.name} ${chap.chapter}:${v.verse}`,
          });

          if (results.length >= limit) {
            break;
          }
        }
      }
      if (results.length >= limit) break;
    }
    if (results.length >= limit) break;
  }

  return {
    type: 'keyword',
    title: `Matches for "${trimmed}"`,
    count: results.length,
    verses: results,
  };
}
