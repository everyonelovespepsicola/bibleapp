import { describe, it, expect } from 'vitest';
import { parseMultipleReferences, parseVerseReference } from '../src/utils/referenceParser';

describe('parseMultipleReferences', () => {
  it('parses comma-separated verse continuations like "Matthew 7:13, 14"', () => {
    const refs = parseMultipleReferences('Matthew 7:13, 14');
    expect(refs).toHaveLength(2);
    expect(refs[0]).toMatchObject({ bookName: 'Matthew', chapter: 7, startVerse: 13, endVerse: 13 });
    expect(refs[1]).toMatchObject({ bookName: 'Matthew', chapter: 7, startVerse: 14, endVerse: 14 });
  });

  it('parses space-separated verse continuations like "Matthew 7:13 14"', () => {
    const refs = parseMultipleReferences('Matthew 7:13 14');
    expect(refs).toHaveLength(2);
    expect(refs[0]).toMatchObject({ bookName: 'Matthew', chapter: 7, startVerse: 13, endVerse: 13 });
    expect(refs[1]).toMatchObject({ bookName: 'Matthew', chapter: 7, startVerse: 14, endVerse: 14 });
  });

  it('parses mixed comma and space continuations and ranges like "Matthew 7:13, 14-16 18"', () => {
    const refs = parseMultipleReferences('Matthew 7:13, 14-16 18');
    expect(refs).toHaveLength(3);
    expect(refs[0]).toMatchObject({ bookName: 'Matthew', chapter: 7, startVerse: 13, endVerse: 13 });
    expect(refs[1]).toMatchObject({ bookName: 'Matthew', chapter: 7, startVerse: 14, endVerse: 16 });
    expect(refs[2]).toMatchObject({ bookName: 'Matthew', chapter: 7, startVerse: 18, endVerse: 18 });
  });

  it('parses chapter:verse continuations in the same book like "Matthew 7:13, 8:1"', () => {
    const refs = parseMultipleReferences('Matthew 7:13, 8:1');
    expect(refs).toHaveLength(2);
    expect(refs[0]).toMatchObject({ bookName: 'Matthew', chapter: 7, startVerse: 13, endVerse: 13 });
    expect(refs[1]).toMatchObject({ bookName: 'Matthew', chapter: 8, startVerse: 1, endVerse: 1 });
  });

  it('parses space-separated full references like "Matthew 7:13 John 3:16"', () => {
    const refs = parseMultipleReferences('Matthew 7:13 John 3:16');
    expect(refs).toHaveLength(2);
    expect(refs[0]).toMatchObject({ bookName: 'Matthew', chapter: 7, startVerse: 13, endVerse: 13 });
    expect(refs[1]).toMatchObject({ bookName: 'John', chapter: 3, startVerse: 16, endVerse: 16 });
  });

  it('does not split single space-delimited references like "mat 13 12" or "1 cor 13 4-8"', () => {
    expect(parseMultipleReferences('mat 13 12')).toEqual([]);
    expect(parseVerseReference('mat 13 12')).toMatchObject({
      bookName: 'Matthew',
      chapter: 13,
      startVerse: 12,
      endVerse: 12,
    });

    expect(parseMultipleReferences('1 cor 13 4-8')).toEqual([]);
    expect(parseVerseReference('1 cor 13 4-8')).toMatchObject({
      bookName: '1 Corinthians',
      chapter: 13,
      startVerse: 4,
      endVerse: 8,
    });
  });
});
