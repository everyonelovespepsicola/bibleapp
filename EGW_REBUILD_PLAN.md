# EGW Books Rebuild & Verification Plan

## 1. Why We Need to Rebuild
During our audit of `public/egw/books/col.json` (*Christ's Object Lessons*, 1900), we found:
- **Our `col.json`**: 23 chapters, 66,288 words
- **Archive.org 1900 scan (`christsobjectles00whit`)**: 29 chapters, 119,235 words

The White Estate website splits chapters into separate sub-heading pages (e.g., `36/61`, `37/61`, etc.). Our original scrape (`scripts/bookDownloader.cjs`) skipped or merged several of those sub-heading pages, leaving missing chapters and sub-headings in the local JSONs.

---

## 2. Step-by-Step Rebuild Workflow

1. **Use Archive.org Scans as the Structural Base**
   - For each book (starting with *Christ's Object Lessons* and the core Conflict Series), locate the pre-1929 public-domain scan on Archive.org.
   - Extract the canonical Table of Contents: exact chapter count, chapter titles, and every sub-heading within each chapter.

2. **Update `scripts/bookDownloader.cjs` for Sub-Headings**
   - Follow **all** pages/sub-heading links in the White Estate book navigation instead of stopping at top-level chapter links.
   - Nest sub-heading sections under their parent chapter (preserving sub-heading titles and `{BOOK PAGE.PARA}` refcodes).

3. **Process a Handful of Books at a Time**
   - Rebuild 3–5 books per batch into `public/egw/books/`.
   - Run a comparison script against the Archive.org scan text to verify:
     - Chapter count matches
     - Every chapter title and sub-heading is present in order
     - Word count aligns with the scan (excluding front/back index matter)

4. **Re-Index & Test**
   - Run `node scripts/reindexAll.cjs` to regenerate `public/egw/egw_verse_index.json`.
   - Run `npx vitest run && npm run build` to verify all tests and the production bundle pass.

---

## 3. Completed Books

- [x] **Christ's Object Lessons (`col`, 1900)** — 29 chapters (+ Preface), 1,092 paragraphs, 32 inline sub-headings, 105,008 words (`christsobjectles00whit`)
- [x] **Patriarchs and Prophets (`pp`, 1890)** — 75 chapters (+ Preface), 2,280 paragraphs, 61 *"This chapter is based on..."* lines, 276,700 words (`storyofpatriarch0000elle_c7x2`)
- [x] **Prophets and Kings (`pk`, 1917)** — 60 chapters (+ Foreword & Introduction), 1,924 paragraphs, 20 *"This chapter is based on..."* lines, 175,428 words (`storyofprophetsk0000elle`)
- [x] **The Desire of Ages (`da`, 1898)** — 87 chapters (+ Preface), 2,605 paragraphs, 77 *"This chapter is based on..."* lines, 283,547 words (`desireofages0000elle_f1x7`)
- [x] **The Acts of the Apostles (`aa`, 1911)** — 58 chapters (+ Preface), 1,539 paragraphs, 41 *"This chapter is based on..."* lines, 153,916 words (`actsofapostles0000elle`)
- [x] **The Great Controversy (`gc`, 1911)** — 42 chapters (+ Preface, Introduction, Appendix), 1,907 paragraphs, 238,204 words (`greatcontroversy00whit`)
- [x] **Education (`ed`, 1903)** — 35 chapters (+ Foreword), 1,052 paragraphs, 20 inline sub-headings, 76,253 words (`education00whit`)
- [x] **The Ministry of Healing (`mh`, 1905)** — 43 chapters (+ Preface), 1,646 paragraphs, 134 inline sub-headings, 121,645 words (`ministryofhealin00whitrich`)
- [x] **Steps to Christ (`sc`, 1892)** — 13 chapters (+ Foreword), 273 paragraphs, 30,366 words
- [x] **Thoughts From the Mount of Blessing (`mb`, 1896)** — 6 chapters (+ Foreword & Preface), 413 paragraphs, 51 inline sub-headings, 41,488 words
- [x] **Testimonies for the Church, Vol. 1 (`1t`, 1868)** — 121 chapters (+ Preface), 1,766 paragraphs, 247,200 words
- [x] **Testimonies for the Church, Vol. 2 (`2t`, 1871)** — 82 chapters (+ intro), 1,575 paragraphs, 5 inline sub-headings, 240,404 words
- [x] **Testimonies for the Church, Vol. 3 (`3t`, 1875)** — 49 chapters (+ intro), 1,540 paragraphs, 44 inline sub-headings, 209,449 words
- [x] **Testimonies for the Church, Vol. 4 (`4t`, 1881)** — 64 chapters (+ intro), 1,960 paragraphs, 29 inline sub-headings, 238,115 words
- [x] **Testimonies for the Church, Vol. 5 (`5t`, 1889)** — 91 chapters (+ intro), 2,171 paragraphs, 33 inline sub-headings, 264,329 words
- [x] **Testimonies for the Church, Vol. 6 (`6t`, 1900)** — 67 chapters (+ intro), 1,635 paragraphs, 115 inline sub-headings, 147,518 words
- [x] **Testimonies for the Church, Vol. 7 (`7t`, 1902)** — 64 chapters (+ intro), 979 paragraphs, 59 inline sub-headings, 85,238 words
- [x] **Testimonies for the Church, Vol. 8 (`8t`, 1904)** — 54 chapters (+ intro), 1,264 paragraphs, 144 inline sub-headings, 99,188 words
- [x] **Testimonies for the Church, Vol. 9 (`9t`, 1909)** — 45 chapters (+ intro), 916 paragraphs, 96 inline sub-headings, 81,714 words
- [x] **Counsels on Health (`ch`, 1923)** — 14 sections (+ Preface), 1,946 paragraphs, 554 inline sub-headings, 178,078 words
- [x] **Fundamentals of Christian Education (`fe`, 1923)** — 74 chapters (+ Preface), 1,239 paragraphs, 38 inline sub-headings, 176,780 words
- [x] **Testimonies to Ministers and Gospel Workers (`tm`, 1923)** — 86 chapters (+ Preface), 1,577 paragraphs, 305 inline sub-headings, 163,085 words
- [x] **Gospel Workers (1892) (`gw92`, 1892)** — 3 sections (+ Preface), 1,194 paragraphs, 129 inline sub-headings, 150,175 words
- [x] **Gospel Workers (1915) (`gw`, 1915)** — 12 sections (+ Preface), 1,600 paragraphs, 233 inline sub-headings, 135,328 words
- [x] **Counsels to Parents, Teachers, and Students (`ct`, 1913)** — 14 sections (+ Preface), 1,583 paragraphs, 325 inline sub-headings, 140,931 words
- [x] **The Spirit of Prophecy, Vol. 4 (`4sp`, 1884)** — 38 chapters (+ Preface), 1,105 paragraphs, 133,665 words
- [x] **Life Sketches of Ellen G. White (`ls`, 1915)** — 61 chapters (+ Preface), 1,561 paragraphs, 226 inline sub-headings, 131,826 words
- [x] **The Spirit of Prophecy, Vol. 3 (`3sp`, 1878)** — 72 chapters (+ Preface & explanation), 2,069 paragraphs, 241,728 words
- [x] **The Spirit of Prophecy, Vol. 1 (`1sp`, 1870)** — 71 chapters (+ intro), 1,666 paragraphs, 232,739 words
- [x] **The Spirit of Prophecy, Vol. 2 (`2sp`, 1877)** — 33 chapters (+ Preface), 872 paragraphs, 110,032 words
- [x] **Early Writings (`ew`, 1882)** — 6 sections (+ Preface), 790 paragraphs, 92 inline sub-headings, 101,179 words
- [x] **Sketches from the Life of Paul (`lp`, 1883)** — 32 chapters (+ Preface), 791 paragraphs, 91,568 words
- [x] **Christian Temperance and Bible Hygiene (`ctbh`, 1890)** — 19 chapters (+ Preface), 454 paragraphs, 3 inline sub-headings, 51,822 words
- [x] **Spiritual Gifts, Vol. 1 (`1sg`, 1858)** — 42 chapters (+ Preface), 324 paragraphs, 51,450 words
- [x] **Spiritual Gifts, Vol. 2 (`2sg`, 1860)** — 37 chapters (+ Preface), 604 paragraphs, 73,418 words
- [x] **Spiritual Gifts, Vol. 3 (`3sg`, 1864)** — 23 chapters (+ Preface), 557 paragraphs, 75,789 words
- [x] **Spiritual Gifts, Vol. 4a (`4asg`, 1864)** — 19 chapters, 369 paragraphs, 51,315 words
- [x] **Supplement to Experience and Views (1854) (`exv54`, 1854)** — 4 chapters, 87 paragraphs, 5 inline sub-headings, 10,302 words
- [x] **The Story of Jesus (`sj`, 1896)** — 32 chapters (+ Preface), 965 paragraphs, 33,151 words
- [x] **The Southern Work (`sw`, 1898)** — 4 sections (+ Introduction), 240 paragraphs, 19 inline sub-headings, 35,658 words
- [x] **Testimonies on Sabbath-School Work (`tssw`, 1900)** — 30 chapters (+ Introduction), 238 paragraphs, 28 inline sub-headings, 31,633 words
- [x] **The Sanctified Life (`sl`, 1889)** — 11 chapters (+ intro), 203 paragraphs, 59 inline sub-headings, 21,929 words
- [x] **A Solemn Appeal (`sa`, 1870)** — 5 chapters, 180 paragraphs, 2 inline sub-headings
- [x] **An Appeal to the Youth (`ay`, 1864)** — 1 section, 110 paragraphs, 19 inline sub-headings, 8,692 words
- [x] **An Appeal to Mothers (`am`, 1864)** — 2 sections, 62 paragraphs, 7,972 words
- [x] **Christian Education (`ce`, 1893)** — 26 chapters, 559 paragraphs, 78,472 words
- [x] **Christian Experience and Teachings of Ellen G. White (`cet`, 1922)** — 42 chapters, 691 paragraphs, 96 inline sub-headings, 61,948 words
- [x] **Life Sketches of James and Ellen White (1880) (`ls80`, 1880)** — 9 chapters (incl. James White Ch. 1–4 from Archive.org scan), 1,076 paragraphs
- [x] **Life Sketches of James and Ellen White (1888) (`ls88`, 1888)** — 7 chapters, 552 paragraphs, 72,060 words
- [x] **A Word to the Little Flock (`wlf`, 1847)** — 4 chapters, 32 paragraphs, 5,490 words
- [x] **Christian Experience and Views (1851) (`exv`, 1851)** — 22 chapters, 264 paragraphs, 22,800 words
- [x] **A Call to Medical Evangelism (`cme`, 1910)** — 10 chapters, 182 paragraphs, 88 inline sub-headings, 13,735 words
- [x] **Healthful Living (`hl`, 1897)** — 45 chapters, 1,278 paragraphs, 73,495 words
- [x] **Special Testimonies on Education (`spted`, 1897)** — 30 chapters, 485 paragraphs, 68,498 words
- [x] **Manual for Canvassers (`mc`, 1902)** — 8 chapters, 181 paragraphs, 21 inline sub-headings, 18,741 words
- [x] **Spiritual Gifts, Vol. 4b (`4bsg`, 1864)** — 10 chapters, 393 paragraphs, 57,453 words
- [x] **Historical Sketches of Foreign Missions (`hs`, 1886)** — 61 chapters, 636 paragraphs, 82,356 words
- [x] **The Impending Conflict (`ic`, 1888)** — 9 chapters, 261 paragraphs, 32,361 words
- [x] **The Colporteur Evangelist (`cev`, 1920)** — 17 chapters, 232 paragraphs, 24,357 words

---

## 4. Remaining Books (0)

All 59 pre-1929 public-domain books are complete!

