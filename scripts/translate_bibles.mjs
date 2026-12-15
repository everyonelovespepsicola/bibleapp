import fs from 'node:fs';
import path from 'node:path';

const API_KEY = process.env.GEMINI_API_KEY;
if (!API_KEY) {
  console.error('Missing GEMINI_API_KEY environment variable.');
  process.exit(1);
}

const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const CONCURRENCY = Number(process.env.CONCURRENCY || 1);
const DELAY_MS = Number(process.env.DELAY_MS || 4000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const TARGETS = [
  { file: 'wlc.json', out: 'wlc_generated_EN.json', lang: 'Biblical Hebrew / Aramaic' },
  { file: 'tr.json', out: 'tr_generated_EN.json', lang: 'Koine Greek (Textus Receptus)' },
  { file: 'byz.json', out: 'byz_generated_EN.json', lang: 'Koine Greek (Byzantine Majority Text)' },
  { file: 'vulgate.json', out: 'vulgate_generated_EN.json', lang: 'Latin (Vulgate)' },
];

async function translateChapter(bookName, chapterNum, verses, sourceLang) {
  const payload = verses.map((v) => ({ verse: v.verse, text: v.text }));
  const prompt = [
    `Translate the following ${sourceLang} Bible chapter (${bookName} ${chapterNum}) into clear, literal English.`,
    `Return ONLY a valid JSON array of objects with the exact same "verse" numbers and translated "text" strings.`,
    `Do not add commentary, markdown, or extra keys.`,
    JSON.stringify(payload),
  ].join('\n\n');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`;
  let lastErr = new Error('Translation failed after retries');
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json',
            responseSchema: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  verse: { type: 'INTEGER' },
                  text: { type: 'STRING' },
                },
                required: ['verse', 'text'],
              },
            },
          },
        }),
      });

      if (res.status === 429 || res.status === 503 || res.status === 500 || res.status === 502 || res.status === 504) {
        lastErr = new Error(`Gemini API ${res.status} (transient error)`);
        const waitMs = 15000 * (attempt + 1);
        console.warn(`Transient error (${res.status}) on ${bookName} ${chapterNum}, waiting ${waitMs / 1000}s...`);
        await sleep(waitMs);
        continue;
      }

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Gemini API ${res.status}: ${errText.slice(0, 200)}`);
      }

      const data = await res.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!raw) throw new Error('Empty response from Gemini API');

      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error('Expected JSON array');

      const map = new Map(parsed.map((item) => [Number(item.verse), String(item.text || '')]));
      return verses.map((v) => ({
        ...v,
        text: map.get(v.verse) ?? v.text,
      }));
    } catch (err) {
      lastErr = err;
      if (attempt < 3) {
        const waitMs = 5000 * (attempt + 1);
        console.warn(`Retryable error on ${bookName} ${chapterNum} (${err.message}), retrying in ${waitMs / 1000}s...`);
        await sleep(waitMs);
      }
    }
  }

  throw lastErr;
}

async function processBible({ file, out, lang }) {
  const inPath = path.resolve('public', file);
  const outPath = path.resolve('public', out);

  const rawData = JSON.parse(fs.readFileSync(inPath, 'utf8'));
  const isWrapped = !Array.isArray(rawData) && Array.isArray(rawData.books);
  const books = isWrapped ? rawData.books : rawData;

  let existingBooks = null;
  if (fs.existsSync(outPath)) {
    const prev = JSON.parse(fs.readFileSync(outPath, 'utf8'));
    existingBooks = Array.isArray(prev) ? prev : prev.books;
  }

  const outBooks = books.map((b, bIdx) => ({
    ...b,
    chapters: b.chapters.map((c, cIdx) => {
      const prevChapter = existingBooks?.[bIdx]?.chapters?.[cIdx];
      return prevChapter ? prevChapter : c;
    }),
  }));

  const tasks = [];
  books.forEach((book, bIdx) => {
    book.chapters.forEach((chap, cIdx) => {
      const hasText = chap.verses.some((v) => v.text && v.text.trim().length > 0);
      if (!hasText) return;

      const alreadyDone =
        existingBooks?.[bIdx]?.chapters?.[cIdx]?.verses?.some(
          (v, i) => v.text && v.text !== chap.verses[i]?.text
        );
      if (alreadyDone) return;

      tasks.push({ bIdx, cIdx, bookName: book.name, chapNum: cIdx + 1, verses: chap.verses });
    });
  });

  console.log(`[${file}] ${tasks.length} chapters to translate -> ${out}`);

  let completed = 0;
  let cursor = 0;

  async function worker() {
    while (cursor < tasks.length) {
      const idx = cursor++;
      const t = tasks[idx];
      try {
        const translatedVerses = await translateChapter(t.bookName, t.chapNum, t.verses, lang);
        outBooks[t.bIdx].chapters[t.cIdx] = {
          ...outBooks[t.bIdx].chapters[t.cIdx],
          verses: translatedVerses,
        };
        completed++;
        if (completed % 10 === 0 || completed === tasks.length) {
          const toSave = isWrapped ? { ...rawData, books: outBooks } : outBooks;
          fs.writeFileSync(outPath, JSON.stringify(toSave));
          console.log(`[${file}] ${completed}/${tasks.length} chapters saved`);
        }
        if (DELAY_MS > 0) await sleep(DELAY_MS);
      } catch (err) {
        console.error(`[${file}] Failed ${t.bookName} ${t.chapNum}:`, err?.message || err);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  const finalSave = isWrapped ? { ...rawData, books: outBooks } : outBooks;
  fs.writeFileSync(outPath, JSON.stringify(finalSave));
  console.log(`[${file}] Done -> ${outPath}`);
}

async function testConnection() {
  console.log(`Testing Gemini API connection (model: ${MODEL})...`);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: 'Reply with OK' }] }],
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    console.error(`Connection test failed (HTTP ${res.status}):\n${errText}`);
    process.exit(1);
  }
  console.log('Connection OK! Starting translation...\n');
}

await testConnection();

for (const target of TARGETS) {
  await processBible(target);
  console.log('First Bible completed. Stopping.');
  break;
}
