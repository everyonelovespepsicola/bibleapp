const fs = require('fs');
const path = require('path');
const https = require('https');

function fetchUrl(url, redirectsLeft = 5) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirectsLeft > 0) {
        const nextUrl = res.headers.location.startsWith('http')
          ? res.headers.location
          : new URL(res.headers.location, url).toString();
        res.resume();
        return resolve(fetchUrl(nextUrl, redirectsLeft - 1));
      }
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    }).on('error', reject);
  });
}

function cleanHtml(html) {
  return html
    .replace(/<span class="egw_refcode"[\s\S]*?<\/span>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#039;/g, "'")
    .replace(/&rsquo;/g, "'")
    .replace(/&lsquo;/g, "'")
    .replace(/&ldquo;/g, '"')
    .replace(/&rdquo;/g, '"')
    .replace(/&#x2019;/gi, "'")
    .replace(/&#x2018;/gi, "'")
    .replace(/&#x201c;/gi, '"')
    .replace(/&#x201d;/gi, '"')
    .replace(/&mdash;/g, '—')
    .replace(/&hellip;/g, '...')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

// Common Bible books regex for extracting cited verses from paragraph text
const BIBLE_BOOKS = [
  'Genesis', 'Exodus', 'Leviticus', 'Numbers', 'Deuteronomy', 'Joshua', 'Judges', 'Ruth',
  '1 Samuel', '2 Samuel', '1 Kings', '2 Kings', '1 Chronicles', '2 Chronicles', 'Ezra',
  'Nehemiah', 'Esther', 'Job', 'Psalm', 'Psalms', 'Proverbs', 'Ecclesiastes', 'Song of Solomon',
  'Isaiah', 'Jeremiah', 'Lamentations', 'Ezekiel', 'Daniel', 'Hosea', 'Joel', 'Amos',
  'Obadiah', 'Jonah', 'Micah', 'Nahum', 'Habakkuk', 'Zephaniah', 'Haggai', 'Zechariah', 'Malachi',
  'Matthew', 'Mark', 'Luke', 'John', 'Acts', 'Romans', '1 Corinthians', '2 Corinthians',
  'Galatians', 'Ephesians', 'Philippians', 'Colossians', '1 Thessalonians', '2 Thessalonians',
  '1 Timothy', '2 Timothy', 'Titus', 'Philemon', 'Hebrews', 'James', '1 Peter', '2 Peter',
  '1 John', '2 John', '3 John', 'Jude', 'Revelation'
];

const BIBLE_REF_REGEX = new RegExp(`\\b(${BIBLE_BOOKS.join('|')})\\s+(\\d+):(\\d+)`, 'gi');

function extractTargetVerses(text) {
  const matches = new Set();
  let m;
  while ((m = BIBLE_REF_REGEX.exec(text)) !== null) {
    const book = m[1].replace('Psalms', 'Psalm');
    matches.add(`${book} ${m[2]}:${m[3]}`);
  }
  return Array.from(matches);
}

/**
 * Downloads a single EGW book from m.egwwritings.org by its book ID
 */
async function downloadBook(bookMeta) {
  console.log(`\n📚 Downloading: ${bookMeta.title} (${bookMeta.abbrev}) [ID: ${bookMeta.id}]...`);
  const tocUrl = `https://m.egwwritings.org/en/book/${bookMeta.id}/toc`;
  const tocHtml = await fetchUrl(tocUrl);

  const tocRegex = /<a[^>]*href="\/en\/book\/(\d+\.\d+)"[^>]*>([^<]+)<\/a>/g;
  const chapterLinks = [];
  const seenParams = new Set();
  let tMatch;
  while ((tMatch = tocRegex.exec(tocHtml)) !== null) {
    const pageParam = tMatch[1]; // e.g. "108.7"
    const rawTitle = cleanHtml(tMatch[2]);
    if (pageParam.endsWith('.0') || rawTitle === 'Read' || seenParams.has(pageParam)) continue;
    seenParams.add(pageParam);
    chapterLinks.push({ pageParam, title: rawTitle });
  }

  console.log(`Found ${chapterLinks.length} sections/chapters in Table of Contents.`);

  const bookData = {
    id: bookMeta.code,
    title: bookMeta.title,
    abbrev: bookMeta.abbrev,
    year: bookMeta.year,
    chapters: []
  };

  const verseIndexEntries = [];
  const globalVisitedParams = new Set();

  for (let cIdx = 0; cIdx < chapterLinks.length; cIdx++) {
    const cLink = chapterLinks[cIdx];
    if (globalVisitedParams.has(cLink.pageParam)) continue;
    const chapterNumber = cIdx + 1;
    const nextChapterParam = cIdx < chapterLinks.length - 1 ? chapterLinks[cIdx + 1].pageParam : null;
    process.stdout.write(`  [${chapterNumber}/${chapterLinks.length}] ${cLink.title.slice(0, 30)}... `);

    const paragraphs = [];
    const visitedParams = new Set();
    let currentParam = cLink.pageParam;
    let subPageCount = 0;
    let pendingChapterTitle = null;
    let pendingSubHeading = null;

    try {
      while (currentParam && !visitedParams.has(currentParam)) {
        visitedParams.add(currentParam);
        globalVisitedParams.add(currentParam);
        subPageCount++;
        const url = `https://m.egwwritings.org/en/book/${currentParam}`;
        const pageHtml = await fetchUrl(url);
        const blockRegex = /<(h[2-5]|p)[^>]*class="[^"]*egw_content_wrapper[^"]*"([^>]*)>([\s\S]*?)<\/\1>/gi;
        let bMatch;

        while ((bMatch = blockRegex.exec(pageHtml)) !== null) {
          const tag = bMatch[1].toLowerCase();
          const attrs = bMatch[2];
          const inner = bMatch[3];

          if (tag.startsWith('h')) {
            const headingText = cleanHtml(inner);
            if (headingText && headingText !== cLink.title) {
              if (/^Chapter\s+\d+/i.test(headingText)) {
                pendingChapterTitle = headingText;
              } else {
                pendingSubHeading = headingText;
              }
            }
            continue;
          }

          const refMatch = attrs.match(/data-refcode="([A-Za-z0-9]+)\s+([^"]+)"/i);
          const pageRef = refMatch ? refMatch[2].trim() : '';
          const text = cleanHtml(inner);
          if (text.length > 0 && !/^\[See Appendix\.?\]$/i.test(text) && !/^[\*\s]{3,}$/.test(text)) {
            const targetVerses = extractTargetVerses(text);
            const paraObj = {
              pageRef,
              text,
              targetVerses
            };
            if (pendingChapterTitle) {
              paraObj.chapterHeading = pendingChapterTitle;
              pendingChapterTitle = null;
            }
            if (pendingSubHeading) {
              paraObj.subHeading = pendingSubHeading;
              pendingSubHeading = null;
            }
            paragraphs.push(paraObj);

            // Add to verse index entries (only when pageRef exists)
            if (pageRef) {
              for (const vRef of targetVerses) {
                verseIndexEntries.push({
                  verse: vRef,
                  comment: {
                    id: `${bookMeta.code}-${pageRef.replace('.', '-')}`,
                    sourceBook: bookMeta.title,
                    sourceAbbrev: bookMeta.abbrev,
                    year: bookMeta.year,
                    pageRef,
                    chapterNumber,
                    chapterTitle: cLink.title,
                    paragraphText: text,
                    targetVerses
                  }
                });
              }
            }
          }
        }

        const nextMatch = pageHtml.match(/href="\/en\/book\/([^"]+)"[^>]*>[^<]*Next/i)
          || pageHtml.match(/class="[^"]*next[^"]*"[^>]*href="\/en\/book\/([^"]+)"/i);
        const nextParam = nextMatch ? nextMatch[1] : null;

        if (nextParam && nextParam !== nextChapterParam && !visitedParams.has(nextParam)) {
          currentParam = nextParam;
          await new Promise(r => setTimeout(r, 1000));
        } else {
          break;
        }
      }

      const prevChapter = cIdx > 0 ? { number: cIdx, title: chapterLinks[cIdx - 1].title } : undefined;
      const nextChapter = cIdx < chapterLinks.length - 1 ? { number: cIdx + 2, title: chapterLinks[cIdx + 1].title } : undefined;

      // If this section contains nested "Chapter N..." headings,
      // split them into individual top-level chapters.
      const hasNestedChapters = paragraphs.some(p => p.chapterHeading || (p.subHeading && /^Chapter\s+\d+/i.test(p.subHeading)));
      if (hasNestedChapters) {
        let currentTitle = cLink.title;
        let currentParas = [];
        for (const p of paragraphs) {
          const chHeading = p.chapterHeading || (p.subHeading && /^Chapter\s+\d+/i.test(p.subHeading) ? p.subHeading : null);
          if (chHeading) {
            if (currentParas.length > 0) {
              bookData.chapters.push({
                chapterNumber: bookData.chapters.length + 1,
                chapterTitle: currentTitle,
                paragraphs: currentParas
              });
            }
            currentTitle = chHeading;
            const { chapterHeading, ...rest } = p;
            if (rest.subHeading === chHeading) delete rest.subHeading;
            currentParas = [rest];
          } else {
            const { chapterHeading, ...rest } = p;
            currentParas.push(rest);
          }
        }
        if (currentParas.length > 0) {
          bookData.chapters.push({
            chapterNumber: bookData.chapters.length + 1,
            chapterTitle: currentTitle,
            paragraphs: currentParas
          });
        }
      } else {
        bookData.chapters.push({
          chapterNumber: bookData.chapters.length + 1,
          chapterTitle: cLink.title,
          prevChapter,
          nextChapter,
          paragraphs
        });
      }

      console.log(`(${paragraphs.length} paras, ${subPageCount} pages)`);
    } catch (err) {
      console.log(`❌ Error: ${err.message}`);
    }

    // Gentle delay to respect server
    await new Promise(r => setTimeout(r, 1000));
  }

  // Save book JSON file
  const outPath = path.join(__dirname, '..', 'public', 'egw', 'books', `${bookMeta.code}.json`);
  fs.writeFileSync(outPath, JSON.stringify(bookData, null, 2), 'utf-8');
  console.log(`✅ Saved ${bookMeta.title} to: ${outPath} (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB)`);

  return verseIndexEntries;
}

module.exports = { downloadBook };

