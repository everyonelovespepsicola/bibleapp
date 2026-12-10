const https = require('https');
const fs = require('fs');
const path = require('path');

const URL = 'https://www.amazingfacts.org/study/daily-devotional/';
const OUT_PATH = path.join(__dirname, '..', 'public', 'daily_verse.json');

function fetchHtml(url) {
  return new Promise((resolve, reject) => {
    https
      .get(url, { headers: { 'User-Agent': 'ScriptureFlow/1.0' } }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          return resolve(fetchHtml(res.headers.location));
        }
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => resolve(data));
      })
      .on('error', reject);
  });
}

(async () => {
  try {
    const html = await fetchHtml(URL);
    const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const refRegex = /\b(?:[1-3]\s+)?(?:Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|Samuel|Kings|Chronicles|Ezra|Nehemiah|Esther|Job|Psalms?|Proverbs|Ecclesiastes|Song of Solomon|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Matthew|Mark|Luke|John|Acts|Romans|Corinthians|Galatians|Ephesians|Philippians|Colossians|Thessalonians|Timothy|Titus|Philemon|Hebrews|James|Peter|Jude|Revelation)\s+\d+:\d+(?:-\d+)?/gi;
    const matches = Array.from(new Set(text.match(refRegex) || []));
    const today = new Date().toISOString().slice(0, 10);

    const payload = {
      date: today,
      source: URL,
      references: matches,
    };

    fs.writeFileSync(OUT_PATH, JSON.stringify(payload, null, 2) + '\n', 'utf8');
    console.log(`Saved ${matches.length} reference(s) for ${today}:`, matches.slice(0, 5));
  } catch (err) {
    console.error('Failed to fetch daily devotional:', err);
    process.exit(1);
  }
})();
