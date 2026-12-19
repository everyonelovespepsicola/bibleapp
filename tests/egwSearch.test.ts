import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  searchEgwCommentsInIndex,
  getEgwCommentsForVerseInIndex,
  getEgwCommentsForChapterInIndex,
  extractVerseNumbersForChapter,
} from '../src/utils/egwService';

describe('searchEgwCommentsInIndex', () => {
  it('resolves real book abbreviations, titles, and chapter numbers for "love world" in egw_verse_index.json', () => {
    const indexPath = path.resolve(process.cwd(), 'public/egw/egw_verse_index.json');
    const raw = JSON.parse(fs.readFileSync(indexPath, 'utf-8')) as Record<string, any[]>;

    const matches = searchEgwCommentsInIndex(raw, 'love world', 0);
    expect(matches.length).toBeGreaterThan(0);

    // None should fall back to generic "EGW"
    const genericFallbacks = matches.filter((m) => m.sourceAbbrev === 'EGW');
    expect(genericFallbacks).toHaveLength(0);

    // Chapter numbers beyond 1 should be preserved from the index
    expect(matches.some((m) => m.chapterNumber > 1)).toBe(true);

    // Spot-check that the first match's book JSON file exists and contains its chapter
    const first = matches[0];
    const bookFile = path.resolve(
      process.cwd(),
      `public/egw/books/${first.sourceAbbrev.toLowerCase()}.json`
    );
    expect(fs.existsSync(bookFile)).toBe(true);
    const bookData = JSON.parse(fs.readFileSync(bookFile, 'utf-8'));
    const hasChapter = bookData.chapters.some(
      (c: { chapterNumber: number }) => c.chapterNumber === first.chapterNumber
    );
    expect(hasChapter).toBe(true);
  });

  it('still supports legacy { book, refcode, text } index items', () => {
    const legacyIndex = {
      'John 3:16': [
        {
          book: 'da',
          refcode: '22.1',
          text: 'God so loved the world that He gave His only begotten Son.',
        },
      ],
    };

    const matches = searchEgwCommentsInIndex(legacyIndex, 'love world', 0);
    expect(matches).toHaveLength(1);
    expect(matches[0].sourceAbbrev).toBe('DA');
    expect(matches[0].sourceBook).toBe('The Desire of Ages');
    expect(matches[0].pageRef).toBe('22.1');
    expect(matches[0].chapterNumber).toBe(1);
  });

  it('matches plural "Psalms" verse references against singular "Psalm" keys in egw_verse_index.json', () => {
    const indexPath = path.resolve(process.cwd(), 'public/egw/egw_verse_index.json');
    const raw = JSON.parse(fs.readFileSync(indexPath, 'utf-8')) as Record<string, any[]>;

    const psalm33 = getEgwCommentsForVerseInIndex(raw, 'Psalms 33:6');
    expect(psalm33.length).toBeGreaterThan(0);

    const psalm23 = getEgwCommentsForVerseInIndex(raw, 'Psalms 23:1');
    expect(psalm23.length).toBeGreaterThan(0);

    // Enriches raw abbreviation sourceBook ("1SG") and placeholder year (1900) from egwBookMeta.json
    const mark16 = getEgwCommentsForVerseInIndex(raw, 'Mark 16:15');
    const sg1 = mark16.find((c) => c.sourceAbbrev === '1SG');
    expect(sg1).toBeDefined();
    expect(sg1?.sourceBook).toBe('Spiritual Gifts, Vol. 1');
    expect(sg1?.year).toBe(1858);
  });
});

describe('getEgwCommentsForChapterInIndex', () => {
  it('pulls all EGW writings for the entire chapter when any verse is clicked (e.g., John 3:16 or John 3:1)', () => {
    const indexPath = path.resolve(process.cwd(), 'public/egw/egw_verse_index.json');
    const raw = JSON.parse(fs.readFileSync(indexPath, 'utf-8')) as Record<string, any[]>;

    const singleVerse = getEgwCommentsForVerseInIndex(raw, 'John 3:16');
    const chapterFromV16 = getEgwCommentsForChapterInIndex(raw, 'John 3:16');
    const chapterFromV1 = getEgwCommentsForChapterInIndex(raw, 'John 3:1');
    const chapterOnly = getEgwCommentsForChapterInIndex(raw, 'John 3');

    // Whole chapter should include far more writings than John 3:16 alone
    expect(chapterFromV16.length).toBeGreaterThan(singleVerse.length);
    expect(chapterFromV16.length).toBe(87);
    // Clicking any verse in John 3 (even one with no direct hit like v.1) yields the same chapter results
    expect(chapterFromV1.map((c) => c.id)).toEqual(chapterFromV16.map((c) => c.id));
    expect(chapterOnly.map((c) => c.id)).toEqual(chapterFromV16.map((c) => c.id));

    // Sorted in ascending canonical verse order within John 3
    const firstMinVerses = chapterFromV16.map(
      (c) => extractVerseNumbersForChapter(c.targetVerses, 'john', 3)[0] ?? Number.MAX_SAFE_INTEGER
    );
    for (let i = 1; i < firstMinVerses.length; i++) {
      expect(firstMinVerses[i]).toBeGreaterThanOrEqual(firstMinVerses[i - 1]);
    }
    expect(firstMinVerses[0]).toBe(3);
    expect(firstMinVerses[firstMinVerses.length - 1]).toBe(36);
  });

  it('deduplicates paragraphs cited under multiple verses in the same chapter and avoids cross-book false matches', () => {
    const mockIndex = {
      'John 3:16': [
        { id: 'da-175-1', sourceAbbrev: 'DA', pageRef: '175.1', text: 'Shared paragraph', targetVerses: ['John 3:14'] },
      ],
      'John 3:14': [
        { id: 'da-175-1', sourceAbbrev: 'DA', pageRef: '175.1', text: 'Shared paragraph', targetVerses: ['John 3:14'] },
      ],
      'John 3:3': [
        { id: 'da-171-1', sourceAbbrev: 'DA', pageRef: '171.1', text: 'Born again', targetVerses: ['John 3:3'] },
      ],
      '1 John 3:1': [
        { id: 'sc-15-1', sourceAbbrev: 'SC', pageRef: '15.1', text: 'Behold what manner of love', targetVerses: ['1 John 3:1'] },
      ],
      'John 30:1': [
        { id: 'fake-1', sourceAbbrev: 'DA', pageRef: '999.1', text: 'Should not match John 3', targetVerses: ['John 30:1'] },
      ],
      'Psalm 23:4': [
        { id: 'da-480-1', sourceAbbrev: 'DA', pageRef: '480.1', text: 'Shepherd psalm', targetVerses: ['Psalm 23:4'] },
      ],
    };

    const john3 = getEgwCommentsForChapterInIndex(mockIndex, 'John 3:16');
    expect(john3).toHaveLength(2);
    expect(john3[0].id).toBe('da-171-1');
    expect(john3[1].id).toBe('da-175-1');
    expect(john3[1].targetVerses).toContain('John 3:14');
    expect(john3[1].targetVerses).toContain('John 3:16');

    const psalms23 = getEgwCommentsForChapterInIndex(mockIndex, 'Psalms 23:1');
    expect(psalms23).toHaveLength(1);
    expect(psalms23[0].id).toBe('da-480-1');
  });
});
