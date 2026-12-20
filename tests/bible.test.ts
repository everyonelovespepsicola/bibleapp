import { test, expect } from 'vitest';
import { parseVerseReference, parseMultipleReferences } from './src/utils/referenceParser';
import { searchBible } from './src/utils/searchEngine';
import { groupVersesIntoParagraphs } from '../src/utils/paragraphs';
import kjvData from './public/kjv.json';
import asvData from '../public/asv.json';
import webData from '../public/web.json';

test('Parse verse references with colon and space and abbreviations', () => {
  const q1 = parseVerseReference('john 3:4-10');
  expect(q1?.bookName).toBe('John');
  expect(q1?.chapter).toBe(3);
  expect(q1?.startVerse).toBe(4);
  expect(q1?.endVerse).toBe(10);

  const q2 = parseVerseReference('mat 13 12');
  expect(q2?.bookName).toBe('Matthew');
  expect(q2?.chapter).toBe(13);
  expect(q2?.startVerse).toBe(12);

  const q3 = parseVerseReference('joh 113');
  expect(q3?.bookName).toBe('John');
  expect(q3?.chapter).toBe(1);
  expect(q3?.startVerse).toBe(13);

  const q4 = parseVerseReference('1 cor 13 4-8');
  expect(q4?.bookName).toBe('1 Corinthians');
  expect(q4?.chapter).toBe(13);
  expect(q4?.startVerse).toBe(4);
  expect(q4?.endVerse).toBe(8);
});

test('Search John 3:4-10 pulls exact verses', () => {
  const result1 = searchBible(kjvData as any, 'john 3:4-10');
  expect(result1.type).toBe('reference');
  expect(result1.count).toBe(7);
  expect(result1.verses[0].verse).toBe(4);
  expect(result1.verses[result1.verses.length - 1].verse).toBe(10);
});

test('Search abbreviated list of verses all at once', () => {
  const query = 'mat 13 12; joh 1 13; rom 8 28; gen 1 1; psa 23 1';
  const result = searchBible(kjvData as any, query);
  expect(result.type).toBe('reference');
  expect(result.count).toBe(5);
  expect(result.verses.map((v) => v.reference)).toEqual([
    'Matthew 13:12',
    'John 1:13',
    'Romans 8:28',
    'Genesis 1:1',
    'Psalms 23:1',
  ]);
});

test('Word / Keyword search for "light world"', () => {
  const result = searchBible(kjvData as any, 'light world');
  expect(result.type).toBe('keyword');
  expect(result.verses.length).toBeGreaterThan(0);
  const hasMatt514 = result.verses.some((v) => v.reference === 'Matthew 5:14');
  expect(hasMatt514).toBe(true);
});

test('Lexicon parser splits outline and annotates linked Greek words and Strongs IDs', async () => {
  const { initLexiconWordMaps, parseLexiconDescription, tokenizeLexiconText } = await import('../src/utils/lexiconParser');
  const strongsData = (await import('../public/strongs_lexicon.json')).default;
  initLexiconWordMaps(strongsData as any);

  const g3326 = (strongsData as any)['G3326'];
  const parsed = parseLexiconDescription(g3326.description);

  expect(parsed.outlinePoints.length).toBeGreaterThanOrEqual(1);
  expect(parsed.derivation).toContain('preposition');
  expect(parsed.kjvChips.length).toBeGreaterThan(0);

  const tokens = tokenizeLexiconText(parsed.fullDefinition, 'G3326');
  const greekWords = tokens.filter((t) => t.type === 'greek_word');
  expect(greekWords.some((t) => t.strongsId === 'G575')).toBe(true);
  expect(greekWords.some((t) => t.strongsId === 'G1537')).toBe(true);
});

test('Strong\'s search normalizes case and leading zeros', () => {
  const canonical = searchBible(kjvData as any, 'G26');
  const zeroPadded = searchBible(kjvData as any, 'g0026');
  expect(canonical.type).toBe('keyword');
  expect(canonical.verses.length).toBeGreaterThan(0);
  expect(zeroPadded.verses.length).toBe(canonical.verses.length);

  const hebrewCanonical = searchBible(kjvData as any, 'H7225');
  const hebrewZeroPadded = searchBible(kjvData as any, 'h07225');
  expect(hebrewCanonical.verses.length).toBeGreaterThan(0);
  expect(hebrewZeroPadded.verses.length).toBe(hebrewCanonical.verses.length);
});

test('groupVersesIntoParagraphs falls back to KJV paragraph breaks when translation lacks them', () => {
  const kjvGen1 = (kjvData as any).books[0].chapters[0].verses;
  const asvGen1 = (asvData as any).books[0].chapters[0].verses;
  const webGen1 = (webData as any).books[0].chapters[0].verses;
  const translations = [kjvData as any, asvData as any, webData as any];

  const kjvParas = groupVersesIntoParagraphs(kjvGen1, 'Genesis', 1, translations);
  const asvParas = groupVersesIntoParagraphs(asvGen1, 'Genesis', 1, translations);
  const webParas = groupVersesIntoParagraphs(webGen1, 'Genesis', 1, translations);

  // ASV has no own isParagraphStart, so it borrows KJV's paragraph structure
  expect(asvParas.length).toBe(kjvParas.length);
  expect(asvParas.map((p) => p.map((v) => v.verse))).toEqual(
    kjvParas.map((p) => p.map((v) => v.verse))
  );

  // WEB keeps its own native paragraph structure
  expect(webParas.length).toBeGreaterThan(1);
  expect(webParas.map((p) => p[0].verse)).toEqual(
    webGen1.filter((v: any, i: number) => i === 0 || v.isParagraphStart).map((v: any) => v.verse)
  );
});
