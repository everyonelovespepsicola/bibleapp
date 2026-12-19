# What's New in ScriptureFlow

## v0.4.0 — Bug Fixes & Isolated Test Harness

### Bug Fixes
- **Zero-Padded & Case-Insensitive Strong's Search**: Fixed Strong's ID searches in `searchEngine.ts` so zero-padded and lowercase queries (e.g., `g0026`, `h07225`) normalize to `[g26]` / `[h7225]` and return full results instead of `0` matches.
- **EGW Ellipsis Spacing**: Normalized missing spaces after ellipses (`...Word` → `... Word`) at render time in `egwScriptureLinks.tsx` across EGW chapters and study notes without altering source JSON files.
- **Shared Translation-Switch Clamping**: Extracted `handleSelectTranslation` in `App.tsx` so switching to partial-canon translations (`WLC`, `TR`, `BYZ`) consistently loads and clamps book/chapter indices across both UI and programmatic navigation.
- **Concordance-First Drawer Coupling**: Ensured switching to `concordance-first` orientation automatically opens the study drawer when needed.

### Developer & Testing Tooling
- **Isolated Windows Agent Test Build (`test-only.ps1`)**: Added compile-time isolated desktop test build (`bin/bibleapp-windows-test/ScriptureFlow.exe`) with an internal loopback HTTP bridge (`http://127.0.0.1:19877`) for live state, DOM, and log inspection without affecting production builds.

---

## v0.3.0 — Reader Polish, EGW Enhancements & Cross-Platform Releases

### Highlights & Improvements
- **Parchment Theme & Reader Contrast**: Improved Parchment theme contrast and typography across `ChapterReader` and `EgwBookReaderView` for more comfortable long-form reading.
- **EGW Reader & Library Polish**:
  - Stabilized EGW book covers and optimized the EGW Library modal.
  - Polished EGW reader header spacing, mobile/compact header layout, and bottom sheet pointer drag behavior.
  - Added clickable scripture links inside EGW study notes so referenced verses open directly.
- **Lexicon & Concordance**:
  - Improved lexicon accent rendering and tagged **1 Timothy 3:16** Strong's mappings.
  - Refactored UI components, reader layout, and translation/utility scripts for cleaner maintainability.
- **Cross-Platform Builds**:
  - Updated version to `0.3.0` across web, Windows (Tauri), and Android (Capacitor) targets.

---

## v0.2.0 — Study Workspace Overhaul & Full-App Bug Fix Release

### Highlights & New Features
- **3-Tab Companion Panel (`Lexicon | EGW | Search`)**: Search results now dock directly in the right-hand companion panel alongside the Bible so you can click through verses without losing your search, page, root filter, or scroll position.
- **Decoupled Split Lexicon Header Button**: Split the Study Mode button into two independent halves — the left half toggles Strong's Lexicon tags inside the KJV text, while the right half opens/closes the companion panel without forcing Study Mode onto clean KJV reading.
- **Split Lexicon Tab (`Lexicon | ⇄`)**: Moved Concordance view right into a split button on the **Lexicon** tab so browsing all Bible occurrences of a Hebrew/Greek root stays inside the Lexicon tab without taking over the whole panel.
- **Pinned Static Companion Header & Tabs**: Kept both the top bar and the 3-tab bar pinned at the top of the companion panel while scrolling.
- **Search & EGW Book History**: Top-left Back/Forward buttons now preserve search queries, pagination, active Strong's root filters, scroll position, and open EGW books.
- **Grouped Per-Reference Copy All & MS Word Rich-Text Polish**: **Copy All** automatically groups consecutive verses into ranges (e.g. `Mark 1:1-4`) and prefixes each separate passage with its own bold reference header, superscript verse numbers, clean single space, and MS Word-compatible italics (`<i style="font-style: italic;">`).
- **Unified Scrubber Pagination**: Replaced the bulky search pagination box with the sleek `ChapterScrubber` + editable `Page [ ] of N` bar across both Search and Concordance.

---

### Bug Fixes (45/45 Full-App Audit Resolved)

#### High Severity
- Fixed React Rules of Hooks crash in `ConcordanceCardView` when `entry` transitioned between `null` and a Strong's entry.
- Fixed chapter-only searches (`>= 10`, e.g. `Psalm 23`, `Psalm 119`, `John 14`, `Isaiah 53`) being hijacked as `chapter:verse` by fused shorthand parsing.
- Fixed `"Psalms"` vs `"Psalm"` normalization in `egwService.ts` so all 370 Psalm verses match their EGW commentary notes.
- Fixed EGW search comment book resolution (`searchEgwComments`) so search matches display real book titles/abbreviations and open the exact chapter instead of falling back to `"EGW"` Ch. 1.
- Fixed crash & book/chapter desync when switching to partial-canon (`WLC`, `TR`, `BYZ`) or failed lazy translations.
- Fixed stale chapter, `pageRef`, and missing desktop auto-scroll when switching EGW books or clicking **Read Chapter** in `EgwBookReaderView`.
- Fixed EGW drawer silently failing to open on Daily Devotional, Random Devotional, and verse clicks when Study Mode was off.
- Fixed blank `VersesStreamDrawer` when switching from a multi-page Strong's root to a single-page root.
- Added sticky **Close (`✕`)** bar to EGW 2-card desktop view and wired `onBackToBible`.
- Preserved all 13 lazy-loaded built-in translations and sort order when importing or deleting custom JSON translations.
- Fixed `768px–1279px` (`md`/`lg`) responsive layout bugs when swapping columns or opening EGW books.
- Escaped HTML special characters in rich-text clipboard generation while preserving translator italics.

#### Medium Severity
- Added support for spaced numbered-book abbreviations (`1 Jn 4:8`, `1 Kgs 18:21`, `2 Chr 7:14`) and dotted abbreviations (`Gen. 1:1`, `Matt. 5:3`, `1 Cor. 13:4`).
- Enriched all 2,436 EGW verse index entries with full book titles and publication years from `egwBookMeta.json`.
- Fixed Compare mode showing Matthew 1 beside Genesis 1 for NT-only translations (`TR`/`BYZ`).
- Fixed Lexicon history index desync on duplicate consecutive word clicks.
- Wired the header **`⇄`** button to move the companion panel between left and right sides.
- Made bookmark restoration load lazy translations, close stale EGW books, and clear stale verse highlights.
- Added `activeEgwBook` tracking to Back/Forward history and fixed Random Devotional exiting `'search'` mode.
- Fixed IndexedDB v2 → v3 upgrade transaction store clearing.
- Fixed **Copy All** respecting active Strong's root filters and fixed stacked Strong's tags + punctuation in the roots breakdown table (plus non-wrapping `HEBREW`/`GREEK` badges).
- Fixed `ChapterScrubber` getting stuck when releasing pointer outside the track and enabled keyboard arrow scrubbing.
- Fixed page-jump inputs so they can be backspaced/cleared cleanly to type a new page.
- Guarded Paragraph mode verse clicks so dragging to highlight text no longer overwrites the clipboard.
- Reset `JsonImporterModal` state on close/confirm and preserved `strongsText`, `isParagraphStart`, and prefixed chapter/verse keys in `jsonImporter.ts`.
- Added async fetch cancellation and `onClearDirectEgwChapterTarget` cleanup in `StudyDrawer`.
- Improved Hebrew lexicon KJV usage extraction for entries with fewer than 3 translation terms (e.g. `H2`, `H3`, `H5`, `H7`, `H8`).

#### Low Severity
- Cleared `highlightRange` on chapter scrubber selection, refreshed active search results on translation switch, added `activeTranslation` null guard, fixed empty-Lexicon header fallback, fixed `SwipeableBottomSheet` upward-drag reset & `onTouchCancel`, guarded missing `pageRef` in `EgwChapterReader`, expanded `LexiconBody` subpoint labels to `a–z`, fixed `BookNavigator` chapter numbers for partial translations, added `highlightRange` to one-sided Compare mode, and hardened edge cases across `referenceParser`, `searchEngine`, `egwService`, `lexiconParser`, `jsonImporter`, and `clipboard`.

---

## v0.1.0 — Initial Release
- Initial release of ScriptureFlow with 13+ public domain translations, Strong's Hebrew/Greek concordance, Ellen G. White public domain library, multi-reference search, and offline IndexedDB caching.
