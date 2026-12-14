import { describe, it, expect } from 'vitest';
import { absorbBibleJson } from '../src/utils/jsonImporter';
import { parseLexiconDescription } from '../src/utils/lexiconParser';

describe('jsonImporter (#28)', () => {
  it('preserves strongsText and isParagraphStart on standard-format imports', () => {
    const imported = absorbBibleJson(
      {
        id: 'custom-kjv',
        name: 'Custom KJV',
        abbreviation: 'CKJV',
        books: [
          {
            name: 'Genesis',
            chapters: [
              {
                chapter: 1,
                verses: [
                  {
                    verse: 1,
                    text: 'In the beginning God created...',
                    strongsText: 'In[H7225] God[H430]',
                    isParagraphStart: true,
                  },
                ],
              },
            ],
          },
        ],
      },
      'custom.json'
    );

    const v1 = imported.books[0].chapters[0].verses[0];
    expect(v1.strongsText).toBe('In[H7225] God[H430]');
    expect(v1.isParagraphStart).toBe(true);
  });

  it('rejects invalid null-valued objects', () => {
    expect(() => absorbBibleJson({ foo: null }, 'bad.json')).toThrow();
  });

  it('extracts numeric keys from prefixed chapter/verse keys in nested dictionaries', () => {
    const imported = absorbBibleJson(
      {
        Genesis: {
          chapter_1: { v1: 'Verse one', v2: 'Verse two' },
          chapter_2: { v1: 'Chapter two verse one' },
        },
      },
      'nested.json'
    );

    expect(imported.language).toBe('en');
    expect(imported.books[0].chapters.map((c) => c.chapter)).toEqual([1, 2]);
    expect(imported.books[0].chapters[0].verses.map((v) => v.verse)).toEqual([1, 2]);
  });
});

describe('lexiconParser Hebrew KJV usage (#29)', () => {
  it('extracts kjvUsage and kjvChips for Hebrew entries with fewer than 3 comma-separated items', () => {
    const h2 = parseLexiconDescription('(Aramaic) corresponding to אָב; {father}; father.');
    expect(h2.kjvUsage).toBe('father.');
    expect(h2.kjvChips).toEqual(['father']);

    const h3 = parseLexiconDescription('from the same as אָבִיב; a green plant; greenness, fruit.');
    expect(h3.kjvUsage).toBe('greenness, fruit.');
    expect(h3.kjvChips).toEqual(['greenness', 'fruit']);

    const h8 = parseLexiconDescription(
      'active of participle of אָבַד; (concrete) wretched or (abstract) destruction; perish.'
    );
    expect(h8.kjvUsage).toBe('perish.');
    expect(h8.kjvChips).toEqual(['perish']);
  });
});
