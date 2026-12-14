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

  it('parses chapter-only references >= 10 without hijacking them as fused chapter:verse', () => {
    expect(parseVerseReference('Psalm 23')).toMatchObject({
      bookName: 'Psalms',
      chapter: 23,
      startVerse: undefined,
      endVerse: undefined,
    });
    expect(parseVerseReference('Psalm 119')).toMatchObject({
      bookName: 'Psalms',
      chapter: 119,
      startVerse: undefined,
      endVerse: undefined,
    });
    expect(parseVerseReference('John 14')).toMatchObject({
      bookName: 'John',
      chapter: 14,
      startVerse: undefined,
      endVerse: undefined,
    });
    expect(parseVerseReference('Isaiah 53')).toMatchObject({
      bookName: 'Isaiah',
      chapter: 53,
      startVerse: undefined,
      endVerse: undefined,
    });
    expect(parseVerseReference('1 Corinthians 13')).toMatchObject({
      bookName: '1 Corinthians',
      chapter: 13,
      startVerse: undefined,
      endVerse: undefined,
    });
  });

  it('still parses fused shorthand when digits exceed the book chapter count', () => {
    expect(parseVerseReference('joh 113')).toMatchObject({
      bookName: 'John',
      chapter: 1,
      startVerse: 13,
      endVerse: 13,
    });
    expect(parseVerseReference('john 316')).toMatchObject({
      bookName: 'John',
      chapter: 3,
      startVerse: 16,
      endVerse: 16,
    });
  });

  it('parses spaced numbered-book abbreviations and dotted abbreviations', () => {
    expect(parseVerseReference('1 Jn 4:8')).toMatchObject({
      bookName: '1 John',
      chapter: 4,
      startVerse: 8,
      endVerse: 8,
    });
    expect(parseVerseReference('1 Kgs 18:21')).toMatchObject({
      bookName: '1 Kings',
      chapter: 18,
      startVerse: 21,
      endVerse: 21,
    });
    expect(parseVerseReference('2 Chr 7:14')).toMatchObject({
      bookName: '2 Chronicles',
      chapter: 7,
      startVerse: 14,
      endVerse: 14,
    });
    expect(parseVerseReference('Gen. 1:1')).toMatchObject({
      bookName: 'Genesis',
      chapter: 1,
      startVerse: 1,
      endVerse: 1,
    });
    expect(parseVerseReference('Matt. 5:3')).toMatchObject({
      bookName: 'Matthew',
      chapter: 5,
      startVerse: 3,
      endVerse: 3,
    });
    expect(parseVerseReference('1 Cor. 13:4')).toMatchObject({
      bookName: '1 Corinthians',
      chapter: 13,
      startVerse: 4,
      endVerse: 4,
    });
  });
});
