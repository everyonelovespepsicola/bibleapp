# AGENTS.md — ScriptureFlow Development Guide & Agent Instructions

This document provides system instructions, architectural guidelines, operational workflows, and domain context for AI agents and developers working on the **ScriptureFlow** codebase.

---

## 1. Deployment Workflow

- Deployments are automated through GitHub Actions upon pushing to the `main` branch.
- Windows deployment script: `publish.ps1` (verifies tools via `winget`, builds Vite project).
- Always use `.\commit.ps1` (or `.\push.ps1`, which calls `commit.ps1` automatically) when committing and pushing changes:
  - `.\commit.ps1 [-Message "..."]`: Skips if the working tree is clean; otherwise runs `npx vitest run` and `npm run build`, then stages and commits.
  - `.\push.ps1 [-Message "..."]`: Runs `commit.ps1`, executes `git pull --rebase origin main` and `git push origin main` (the daily devotional Action commits `public/daily_verse.json` to `main`), then watches `Deploy to GitHub Pages` and automatically re-runs it if it hits a transient `actions/deploy-pages@v4` artifact metadata error.

---

## 2. Project Overview & Architecture

**ScriptureFlow** is a modern, high-performance Bible study web application built with:
- **Framework**: React 19 + TypeScript
- **Styling**: Tailwind CSS (via `@tailwindcss/vite`)
- **Icons**: `lucide-react`
- **Testing**: `vitest`
- **Build Tool**: Vite
- **Storage**: IndexedDB (via `idb`) for offline caching of translations and concordance dictionaries
- **Deployment**: Automated GitHub Pages deployment via `.github/workflows/deploy.yml`

Repository: `https://github.com/everyonelovespepsicola/bibleapp`
Live Site: `https://everyonelovespepsicola.github.io/bibleapp/`

---

## 2. Core Modules & Directory Layout

- `src/types/bible.ts`: Canonical TypeScript interfaces for translations, books, chapters, verses, Strong's entries, and search queries.
- `src/utils/referenceParser.ts`:
  - Parses colon (`John 3:16`, `Gen 1:1-5`), space (`John 3 16`, `mat 13 12`), and fused shorthand (`joh 113`).
  - Supports multi-reference queries separated by semicolons (`;`) or newlines (e.g., `Gen 1:1; John 3:16; Rom 8:28`).
  - Guards against parsing Strong's numbers (`^[HG]\d{1,5}$`) as scripture references.
- `src/utils/books.ts`: Full canonical meta-index of all 66 books with testament designation (`OT` / `NT`), chapter counts, and abbreviations/aliases.
- `src/utils/searchEngine.ts`: Full-Bible keyword, passage range, and Strong's concordance search engine.
- `src/utils/clipboard.tsx`: Dual-format HTML (`text/html`) and plain text clipboard generator that preserves translator-added italics (`<i>word</i>`) for seamless pasting into Microsoft PowerPoint, Word, and Google Slides.
- `src/components/ChapterReader.tsx`: Dual layout reader (Paragraph Flow vs. Verse-by-verse list) with interactive Strong's chips.
- `src/components/StudyDrawer.tsx`: Pinned right-hand study card showing lemma, phonetic pronunciation, definition, family roots, and concordance search.
- `src/components/SearchResultsView.tsx`: Displays keyword, multi-passage, and concordance matches with a unified track-riding page scrubber and direct jump input.
- `src/components/ConcordanceCardView.tsx`: Flipped layout main card presenting the exhaustive Greek/Hebrew lexicon view on the left.
- `src/components/VersesStreamDrawer.tsx`: Pinned right-hand companion stream listing every Bible occurrence of a selected Strong's root.
- `public/kjv.json`: 31,102 verses with canonical paragraph breaks, translator italics, and 781,600+ Strong's concordance mappings.
- `public/strongs_lexicon.json`: Exhaustive lexicon entries for Hebrew (`H1`–`H8674` + prefixes `H8711`–`H8714`) and Greek (`G1`–`G5624`).

---

## 3. Biblical Languages & Concordance Principles

When modifying concordance data, tags, or search features, agents must adhere to the following principles:

1. **Strict Language Separation**:
   - Old Testament is Biblical Hebrew/Aramaic (`H1`–`H8674`).
   - New Testament is Koine Greek (`G1`–`G5624`).
   - Old and New Testament never share Strong's numbers, even when the English translation uses identical words (e.g., *Peace* is `H7965` in Hebrew and `G1515` in Greek; *Love* is `H157`/`H2617` in Hebrew and `G25`/`G26`/`G5368` in Greek).
2. **Lexicon vs. Commentary**:
   - Concordance definitions must remain strictly linguistic and literal (dictionary definitions of roots, lemmas, and etymologies). Do not inject theological commentaries into lexical entries.
3. **Inseparable Prefixes & Fused Words**:
   - In Hebrew, prepositions and articles are prefixes (e.g., `הַ-` [H8712], `וְ-` [H8711], `בְּ-` [H8713], `לְ-` [H8714]). In Greek, particles and articles (`ὁ` [G3588], `καί` [G2532]) are distinct.
   - Verbs frequently fuse pronouns (e.g., *thou*, *thee*, *ye*, *I*). These map to the corresponding pronominal entries (`H859`, `G4771`, `G4675`, `G5210`, `H589`, `G1473`).

---

## 4. Coding Conventions & Invariants

1. **TypeScript Strictness**:
   - Ensure `verbatimModuleSyntax` compatibility: use `import type { ... }` for type-only imports.
   - Clean up any unused imports or variables (`TS6133`) to prevent build failures.
2. **Path Resolution**:
   - Vite `base` is configured as `./`. Assets must resolve relative to `import.meta.env.BASE_URL` so GitHub Pages subpaths operate cleanly.
3. **Formatting Preservation**:
   - Translator-added words in the KJV are bracketed with asterisks (`*word*`) in `text`.
   - Never strip these asterisks destructively from base text data; render them as italics (`<i>word</i>`) in the UI and clipboard helpers.
4. **Testing Before Pushing**:
   - Always run `npx vitest run` and `npm run build` before pushing commits to verify all unit and audit tests pass.

---

## 5. Isolated Agent Testing Build & Internal HTTP Bridge

ScriptureFlow supports an isolated Windows desktop test build (`bin/bibleapp-windows-test/ScriptureFlow.exe`) with an internal HTTP loopback bridge so agents can inspect live React state, query the DOM, capture console/runtime logs, and drive in-app actions without touching production builds (`publish.ps1` / GitHub Pages).

- **Compile-time isolation**: Gated behind `VITE_AGENT_TEST=true` (frontend `src/utils/agentTestBridge.ts`) and Cargo feature `agent-test` (backend `src-tauri/src/agent_test.rs`). Production builds strip all test bridge code.
- **Default port**: `19877` (overridable via `--test-port=<port>` or disabled with `--no-test-server`).

### Build & Launch Commands

```powershell
# Build isolated test binary into bin/bibleapp-windows-test/
.\test-only.ps1

# Build and launch immediately
.\test-only.ps1 -Launch

# Launch already-built test binary (optional custom port)
.\bin\bibleapp-windows-test\launch_test.ps1 -Port 19877
```

### HTTP Endpoints (`http://127.0.0.1:19877`)

- `GET /health` — Server status, app version, port, and `webviewReady` boolean.
- `GET /state` — Live React state snapshot (active/loaded translations, current book/chapter/highlight range, search summary, study mode & drawer state, Strong's selection, EGW book, theme, nav history).
- `GET /logs` — Captured `console.log`/`warn`/`error` and uncaught error ring buffer (append `?clear=1` to clear after reading).
- `GET /dom?selector=<css>&limit=<n>` or `POST /dom` (`{"selector":"...","limit":25}`) — Query rendered DOM elements, text, visibility, and bounding rects.
- `POST /navigate` — Jump to a passage: `{"reference":"John 3:16"}` or `{"bookIndex":42,"chapter":3,"verseStart":16,"verseEnd":16}`.
- `POST /search` — Run a Bible search: `{"query":"grace"}` or `{"clear":true}`.
- `POST /study` — Control study mode/drawer/lexicon: `{"studyMode":true,"orientation":"scripture-first","drawerOpen":true,"tab":"strongs","strongsId":"G26"}`.
- `POST /translation` — Switch or compare translations: `{"id":"asv"}` or `{"compareId":"web"}`.
- `POST /egw` — Open or close EGW reader: `{"bookAbbrev":"da","chapterNumber":1}` or `{"close":true}`.
- `POST /theme` — Switch theme: `{"theme":"dark"}`.
- `POST /click` — Click a DOM element: `{"selector":"button[aria-label='...']"}`.
- `POST /type` — Type into an input/textarea: `{"selector":"input","value":"grace","submit":true}`.
- `POST /eval` — Evaluate JS expression in the WebView: `{"code":"document.title"}`.
- `POST /action` — Generic dispatcher: `{"action":"navBack"}` / `{"action":"navForward"}`.

### Quick PowerShell Check Example

```powershell
Invoke-RestMethod http://127.0.0.1:19877/health
Invoke-RestMethod http://127.0.0.1:19877/state
Invoke-RestMethod -Method POST http://127.0.0.1:19877/navigate -ContentType "application/json" -Body '{"reference":"John 3:16"}'
Invoke-RestMethod -Method POST http://127.0.0.1:19877/search -ContentType "application/json" -Body '{"query":"grace"}'
```
