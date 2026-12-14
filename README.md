# ScriptureFlow Bible App

A high-performance modern Bible study application built with **React 19**, **TypeScript**, **Tailwind CSS**, **IndexedDB**, and **Tauri** (Windows Desktop) / **Capacitor** (Android). Designed for offline reading with 13+ bundled public domain translations, an exhaustive Greek/Hebrew Strong's concordance, public domain Christian books, multi-reference & shorthand search, and rich paragraph/narrative reading modes.

<div align="center" style="margin: 24px 0;">
  <table>
    <tr>
      <td align="center" style="padding: 16px; border: 1px solid #334155; border-radius: 12px; background: #0f172a;">
        <a href="https://everyonelovespepsicola.github.io/bibleapp/">
          <img src="https://img.shields.io/badge/%E2%96%B6%20TRY%20ME-Live%20Web%20App-amber?style=for-the-badge&logoColor=black&labelColor=0f172a&color=f59e0b" alt="Try Me - Live Web App" height="42" />
        </a>
        <br/><br/>
        <a href="https://everyonelovespepsicola.github.io/bibleapp/"><strong>👉 Open ScriptureFlow in Browser</strong></a>
      </td>
      <td align="center" style="padding: 16px; border: 1px solid #334155; border-radius: 12px; background: #0f172a;">
        <a href="https://everyonelovespepsicola.github.io/bibleapp/">
          <img src="public/qr-code.png" alt="Scan QR Code to Open on Phone" width="130" height="130" style="border-radius: 8px; background: white; padding: 4px;" />
        </a>
        <br/>
        <small style="color: #94a3b8;">📱 Scan with Phone Camera</small>
      </td>
    </tr>
  </table>
</div>

- **GitHub Repository:** [https://github.com/everyonelovespepsicola/bibleapp](https://github.com/everyonelovespepsicola/bibleapp)
- **What's New (v0.2.0):** [WHATS_NEW.md](WHATS_NEW.md)

---

## Bundled Public Domain Translations

All preloaded translations in ScriptureFlow are in the **Public Domain** and cached locally in **IndexedDB** for instant offline access:

| Translation | Abbr | Language | Notes |
| :--- | :--- | :--- | :--- |
| **King James Version** (1611/1769) | **KJV** | English | 31,102 verses with canonical paragraph breaks, translator italics, and 781,600+ Strong's concordance mappings |
| **World English Bible** | **WEB** | English | Modern English public domain translation with natural paragraphs & poetry stanzas |
| **American Standard Version** (1901) | **ASV** | English | Classic literal American translation based on the 1881 Revised Version |
| **Bible in Basic English** | **BBE** | English | Clear, simplified English translation |
| **Literal Standard Version** | **LSV** | English | Modern literal translation |
| **Open English Bible** | **OEB** | English | Open-source modern English translation |
| **Revised Version** (1885) | **RV** | English | British 19th-century revision of the KJV |
| **Webster Bible** (1833) | **WBT** | English | Noah Webster's revision of the KJV |
| **Wycliffe Bible** (1382 & 1395) | **WYC** | Middle English | Historic John Wycliffe translations (`wycliffe.json`, `wycliffe1395.json`) |
| **Latin Vulgate** | **VUL** | Latin | Classic Latin translation |
| **Westminster Leningrad Codex** | **WLC** | Hebrew (OT) | Original Hebrew/Aramaic Old Testament text |
| **Byzantine Majority Text** | **BYZ** | Greek (NT) | Koine Greek New Testament (Byzantine text-type) |
| **Textus Receptus** | **TR** | Greek (NT) | Koine Greek New Testament (Received Text) |

---

## Bundled Public Domain Books

ScriptureFlow also includes a dedicated **Book Reader** (`egw_books_public_domain.json`) with chapter navigation, custom book covers, and study notes.

---

## Features

1. **Exhaustive Strong's Concordance & 3-Tab Companion Panel (`Lexicon | EGW | Search`)**:
   - Interactive Strong's word chips in KJV with strict OT Hebrew (`H1`–`H8674` + prefixes `H8711`–`H8714`) and NT Greek (`G1`–`G5624`) separation.
   - Split header **Lexicon / Panel** button lets you toggle KJV Strong's tags independently from opening the companion panel.
   - Split **Lexicon (`Lexicon | ⇄`)** tab flips between definitions and Bible occurrences without hiding your **EGW** or **Search** tabs.
2. **Smart Multi-Reference & Shorthand Search**:
   - Colon, space, dotted, and fused shorthand: `John 3:16`, `Gen. 1:1-5`, `1 Jn 4:8`, `mat 13 12`, `joh 113`, `Psalm 23`.
   - Multi-reference queries separated by `;`, `,`, spaces, or newlines: `Gen. 1:1; 1 Cor. 13:4-7; Rev. 21:1-4, 22:20`.
   - Direct Strong's lookup (`H7965`, `G26`) and full-text keyword search docked beside the Bible with Back/Forward history.
3. **Paragraph vs. Verse-by-Verse Layout**:
   - **Paragraph Mode (Default)**: Natural reading paragraphs with subtle superscript verse numbers and translator-added italics.
   - **Verses Mode**: Clean line-by-line format for study and side-by-side translation comparison.
4. **PowerPoint / Word / Slides-Ready Clipboard**:
   - Copies dual-format HTML + plain text preserving translator-added italics (`<i>word</i>`) and automatically grouping consecutive verses with per-passage bold headers on **Copy All**.
5. **Multiple Themes**:
   - Includes **Slate**, **Modern** (Neutral Dark), **Warm Sepia**, **Deep Forest**, and more.
6. **Universal JSON Importer ("Absorb JSON")**:
   - Drag and drop or browse any Bible JSON file; auto-detects hierarchical, array, and flat verse schemas.
7. **Cross-Platform (Web, Windows Desktop, Android)**:
   - **Web / PWA**: Offline-ready via IndexedDB and automated GitHub Pages deployment.
   - **Windows Desktop (Tauri)**: Native executable with a themed WebView2 setup prompt and fallback installer (`direct` → `winget` → `choco`).
   - **Android**: Native Android project in `android/`.

---

## Development & Publishing

### Test locally
```bash
npm install
npm run dev
```

### Run tests & production build
```bash
npx vitest run
npm run build
```

### Build Windows Desktop (Tauri)
```bash
npm run tauri build
```

### Publish (Windows)
```powershell
.\publish.ps1
```

### Automated GitHub Pages Deployment
Every push to `main` automatically runs [.github/workflows/deploy.yml](.github/workflows/deploy.yml) and publishes the web app to GitHub Pages.
