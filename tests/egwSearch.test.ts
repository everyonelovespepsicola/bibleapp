import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { searchEgwCommentsInIndex, getEgwCommentsForVerseInIndex } from '../src/utils/egwService';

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
