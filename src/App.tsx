import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  BookOpen,
  Upload,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Library,
  Trash2,
  GraduationCap,
  PanelRightClose,
  PanelRightOpen,
  ArrowRightLeft,
  Shuffle,
  Bookmark,
  Plus,
  X,
  Bug,
  Play,
  Square,
} from 'lucide-react';
import type { BibleTranslation, FlatVerse, StrongsEntry } from './types/bible';
import type { StudyDrawerTab } from './types/egw';
import { getEgwCommentsForVerse, loadEgwBook, loadMasterVerseIndex } from './utils/egwService';
import egwBookMetaRaw from './utils/egwBookMeta.json';
import { parseVerseReference, parseMultipleReferences } from './utils/referenceParser';
import { searchBible, type SearchResult } from './utils/searchEngine';
import {
  createInitialNavHistory,
  recordNavHistory,
  updateCurrentSearchMeta,
  stepNavBack,
  stepNavForward,
  type AppViewMode,
  type NavHistoryEntry,
  type NavHistoryState,
} from './utils/navHistory';
import { initLexiconWordMaps } from './utils/lexiconParser';
import strongsKjvMap from './utils/strongsKjvMap.json';
import { ChapterReader } from './components/ChapterReader';
import { SearchResultsView } from './components/SearchResultsView';
import { EgwBookReaderView } from './components/EgwBookReaderView';
import { BookNavigator } from './components/BookNavigator';
import { LibraryModal } from './components/LibraryModal';
import { JsonImporterModal } from './components/JsonImporterModal';
import { StudyDrawer } from './components/StudyDrawer';
import { SwipeableBottomSheet } from './components/SwipeableBottomSheet';
import {
  registerAgentTestBridge,
  type AgentActionHandler,
  type AgentAppSnapshot,
} from './utils/agentTestBridge';
import {
  getAllTranslations,
  saveTranslation,
  deleteTranslation,
} from './services/db';

const LAZY_TRANSLATIONS: Array<{ id: string; file: string; name: string; abbreviation: string }> = [
  { id: 'wycliffe1395', file: 'wycliffe1395.json', name: 'Wycliffe Bible (1395)', abbreviation: 'WYC' },
  { id: 'wbt', file: 'wbt.json', name: "Webster's Bible (1833)", abbreviation: 'WBT' },
  { id: 'rv', file: 'rv.json', name: 'Revised Version (1885)', abbreviation: 'RV' },
  { id: 'asv', file: 'asv.json', name: 'American Standard Version (1901)', abbreviation: 'ASV' },
  { id: 'bbe', file: 'bbe.json', name: 'Bible in Basic English (1949)', abbreviation: 'BBE' },
  { id: 'web', file: 'web.json', name: 'World English Bible', abbreviation: 'WEB' },
  { id: 'wycliffe', file: 'wycliffe.json', name: 'Wycliffe (Modernized)', abbreviation: 'WYC-M' },
  { id: 'lsv', file: 'lsv.json', name: 'Literal Standard Version (2020)', abbreviation: 'LSV' },
  { id: 'oeb', file: 'oeb.json', name: 'Open English Bible (2023)', abbreviation: 'OEB' },
  { id: 'vulgate', file: 'vulgate.json', name: 'Latin Vulgate (405)', abbreviation: 'VULG' },
  { id: 'byz', file: 'byz.json', name: 'Byzantine Majority Text', abbreviation: 'BYZ' },
  { id: 'wlc', file: 'wlc.json', name: 'Westminster Leningrad Codex (1008)', abbreviation: 'WLC' },
  { id: 'tr', file: 'tr.json', name: 'Textus Receptus (1550)', abbreviation: 'TR' },
];

const TRANSLATION_ORDER: Record<string, number> = {
  kjv: 0, // Always default and on top
  wycliffe1395: 1395,
  wbt: 1833,
  rv: 1885,
  asv: 1901,
  bbe: 1949,
  web: 2000,
  wycliffe: 2010,
  lsv: 2020,
  oeb: 2023,
  // Original & historical texts at the bottom, ordered by year
  vulgate: 10405,
  byz: 10500,
  wlc: 11008,
  tr: 11550,
};

function mergeAndSortTranslations(dbList: BibleTranslation[]): BibleTranslation[] {
  const mergedList: BibleTranslation[] = [...dbList];
  for (const meta of LAZY_TRANSLATIONS) {
    if (!mergedList.some((t) => t.id === meta.id)) {
      mergedList.push({
        id: meta.id,
        name: meta.name,
        abbreviation: meta.abbreviation,
        books: [],
      });
    }
  }
  return mergedList.sort(
    (a, b) => (TRANSLATION_ORDER[a.id] ?? 9999) - (TRANSLATION_ORDER[b.id] ?? 9999)
  );
}

export function App() {
  const [translations, setTranslations] = useState<BibleTranslation[]>([]);
  const [activeTranslationId, setActiveTranslationId] = useState<string>('kjv');
  const [compareTranslationIds, setCompareTranslationIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Navigation State
  const [currentBookIndex, setCurrentBookIndex] = useState<number>(0); // Genesis
  const [currentChapter, setCurrentChapter] = useState<number>(1); // Chapter 1
  const [highlightRange, setHighlightRange] = useState<{ start?: number; end?: number } | undefined>(undefined);
  const [primaryFocus, setPrimaryFocus] = useState<'bible' | 'egw'>('bible');
  // Search & Reader Mode State
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [submittedQuery, setSubmittedQuery] = useState<string>('');
  const [searchResult, setSearchResult] = useState<SearchResult | null>(null);
  const [searchPage, setSearchPage] = useState<number>(1);
  const [searchRootFilter, setSearchRootFilter] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<AppViewMode>('reader');
  const [activeEgwBook, setActiveEgwBook] = useState<{
    bookAbbrev: string;
    chapterNumber: number;
    pageRef?: string;
  } | null>(null);

  const [navHistoryState, setNavHistoryState] = useState<NavHistoryState>(() =>
    createInitialNavHistory({
      viewMode: 'reader',
      bookIndex: 0,
      chapter: 1,
      primaryFocus: 'bible',
    })
  );
  const navHistory = navHistoryState.entries;
  const navHistoryIndex = navHistoryState.index;
  const isNavigatingHistoryRef = React.useRef<boolean>(false);
  const latestSearchScrollTopRef = React.useRef<number>(0);
  const pendingSearchScrollTopRef = React.useRef<number | null>(null);
  const isRestoringSearchScrollRef = React.useRef<boolean>(false);

  const [isDebugMenuOpen, setIsDebugMenuOpen] = useState<boolean>(false);
  const [crawlStatus, setCrawlStatus] = useState<string | null>(null);
  const [isCrawling, setIsCrawling] = useState<boolean>(false);
  const [isCrawlPaused, setIsCrawlPaused] = useState<boolean>(false);
  const crawlAbortRef = React.useRef<boolean>(false);
  const crawlPausedRef = React.useRef<boolean>(false);
  const debugMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isDebugMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (debugMenuRef.current && !debugMenuRef.current.contains(e.target as Node)) {
        setIsDebugMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isDebugMenuOpen]);

  const togglePauseDebugCrawl = () => {
    const next = !crawlPausedRef.current;
    crawlPausedRef.current = next;
    setIsCrawlPaused(next);
  };

  const cancelDebugCrawl = () => {
    crawlAbortRef.current = true;
    crawlPausedRef.current = false;
    setIsCrawlPaused(false);
    setIsCrawling(false);
    setCrawlStatus('Cancelled');
  };

  const waitIfCrawlPaused = async () => {
    while (crawlPausedRef.current && !crawlAbortRef.current) {
      await new Promise((r) => setTimeout(r, 150));
    }
  };

  const scrollVisibleContainerToBottom = (kind: 'bible' | 'egw') => {
    const els = Array.from(document.querySelectorAll<HTMLElement>(`[data-scroll-container="${kind}"]`));
    const target = els.find((el) => el.clientHeight > 0) || els[0];
    if (target) {
      target.scrollTo({ top: target.scrollHeight, behavior: 'smooth' });
    }
  };

  const runEgwCrawl = async () => {
    if (isCrawling) return;
    crawlAbortRef.current = false;
    crawlPausedRef.current = false;
    setIsCrawlPaused(false);
    setIsCrawling(true);
    const books = Object.values(egwBookMetaRaw as Record<string, { title: string; abbrev: string; year?: number }>);
    try {
      for (let bIdx = 0; bIdx < books.length; bIdx++) {
        await waitIfCrawlPaused();
        if (crawlAbortRef.current) break;
        const meta = books[bIdx];
        setCrawlStatus(`Loading ${meta.abbrev} (${bIdx + 1}/${books.length})...`);
        const bookData = await loadEgwBook(meta.abbrev);
        const chapters: number[] = Array.isArray(bookData?.chapters)
          ? bookData.chapters
              .filter((c: { paragraphs?: unknown[] }) => !Array.isArray(c.paragraphs) || c.paragraphs.length > 0)
              .map((c: { chapterNumber?: number; number?: number }, idx: number) => c.chapterNumber ?? c.number ?? idx + 1)
          : [1];
        for (let cIdx = 0; cIdx < chapters.length; cIdx++) {
          await waitIfCrawlPaused();
          if (crawlAbortRef.current) break;
          const chNum = chapters[cIdx];
          setActiveEgwBook({ bookAbbrev: meta.abbrev, chapterNumber: chNum });
          setCrawlStatus(`EGW: ${meta.abbrev} Ch.${chNum} (${cIdx + 1}/${chapters.length}) • Book ${bIdx + 1}/${books.length}`);
          await new Promise((r) => setTimeout(r, 350));
          await waitIfCrawlPaused();
          if (crawlAbortRef.current) break;
          scrollVisibleContainerToBottom('egw');
          await new Promise((r) => setTimeout(r, 450));
        }
      }
      if (!crawlAbortRef.current) {
        setCrawlStatus('EGW crawl complete!');
      }
    } finally {
      crawlPausedRef.current = false;
      setIsCrawlPaused(false);
      setIsCrawling(false);
    }
  };

  const runBibleCrawl = async () => {
    if (isCrawling || !activeTranslation) return;
    crawlAbortRef.current = false;
    crawlPausedRef.current = false;
    setIsCrawlPaused(false);
    setIsCrawling(true);
    setViewMode('reader');
    const books = activeTranslation.books;
    try {
      for (let bIdx = 0; bIdx < books.length; bIdx++) {
        await waitIfCrawlPaused();
        if (crawlAbortRef.current) break;
        const book = books[bIdx];
        for (let cIdx = 0; cIdx < book.chapters.length; cIdx++) {
          await waitIfCrawlPaused();
          if (crawlAbortRef.current) break;
          const chNum = book.chapters[cIdx].chapter;
          setCurrentBookIndex(bIdx);
          setCurrentChapter(chNum);
          setCrawlStatus(`Bible: ${book.name} ${chNum}/${book.chapters.length} • Book ${bIdx + 1}/${books.length}`);
          await new Promise((r) => setTimeout(r, 250));
          await waitIfCrawlPaused();
          if (crawlAbortRef.current) break;
          scrollVisibleContainerToBottom('bible');
          await new Promise((r) => setTimeout(r, 350));
        }
      }
      if (!crawlAbortRef.current) {
        setCrawlStatus('Bible crawl complete!');
      }
    } finally {
      crawlPausedRef.current = false;
      setIsCrawlPaused(false);
      setIsCrawling(false);
    }
  };

  useEffect(() => {
    if (isNavigatingHistoryRef.current) {
      isNavigatingHistoryRef.current = false;
      return;
    }
    setNavHistoryState((prev) =>
      recordNavHistory(
        prev,
        {
          viewMode,
          bookIndex: currentBookIndex,
          chapter: currentChapter,
          highlightRange,
          primaryFocus,
          activeEgwBook: activeEgwBook ? { ...activeEgwBook } : null,
          ...(viewMode === 'search'
            ? {
                searchQuery,
                submittedQuery,
                searchPage,
                searchRootFilter,
                searchScrollTop: 0,
              }
            : {}),
        },
        {
          searchScrollTop: latestSearchScrollTopRef.current,
        }
      )
    );
  }, [
    viewMode,
    submittedQuery,
    currentBookIndex,
    currentChapter,
    primaryFocus,
    activeEgwBook?.bookAbbrev,
    activeEgwBook?.chapterNumber,
    activeEgwBook?.pageRef,
  ]);

  useEffect(() => {
    if (viewMode !== 'search') return;
    setNavHistoryState((prev) =>
      updateCurrentSearchMeta(prev, {
        searchPage,
        searchRootFilter,
      })
    );
  }, [viewMode, searchPage, searchRootFilter]);

  useEffect(() => {
    if (viewMode !== 'search' || pendingSearchScrollTopRef.current === null) return;
    const targetScrollTop = pendingSearchScrollTopRef.current;
    pendingSearchScrollTopRef.current = null;
    isRestoringSearchScrollRef.current = true;

    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        const el = findScrollable('bible');
        if (el) {
          el.scrollTop = targetScrollTop;
        }
        latestSearchScrollTopRef.current = targetScrollTop;
        isRestoringSearchScrollRef.current = false;
      });
    });

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      isRestoringSearchScrollRef.current = false;
    };
  }, [viewMode, submittedQuery, searchPage, searchRootFilter, navHistoryIndex]);

  const applyNavHistoryEntry = (entry: NavHistoryEntry) => {
    isNavigatingHistoryRef.current = true;
    setCurrentBookIndex(entry.bookIndex);
    setCurrentChapter(entry.chapter);
    setHighlightRange(entry.highlightRange);
    setPrimaryFocus(entry.primaryFocus);
    setActiveEgwBook(entry.activeEgwBook ? { ...entry.activeEgwBook } : null);
    setViewMode(entry.viewMode);

    if (entry.viewMode === 'search') {
      const query = entry.submittedQuery ?? entry.searchQuery ?? '';
      setSearchQuery(entry.searchQuery ?? query);
      setSubmittedQuery(query);
      if (query && activeTranslation) {
        setSearchResult(searchBible(activeTranslation, query));
      }
      setSearchPage(entry.searchPage ?? 1);
      setSearchRootFilter(entry.searchRootFilter ?? null);
      pendingSearchScrollTopRef.current = entry.searchScrollTop ?? 0;
    }
  };

  const handleNavBack = () => {
    const { state: nextState, entry } = stepNavBack(
      navHistoryState,
      viewMode === 'search' ? latestSearchScrollTopRef.current : undefined
    );
    if (!entry) return;
    setNavHistoryState(nextState);
    applyNavHistoryEntry(entry);
  };

  const handleNavForward = () => {
    const { state: nextState, entry } = stepNavForward(
      navHistoryState,
      viewMode === 'search' ? latestSearchScrollTopRef.current : undefined
    );
    if (!entry) return;
    setNavHistoryState(nextState);
    applyNavHistoryEntry(entry);
  };

  const isRandomJumpRef = React.useRef<boolean>(false);
  const mobileCarouselRef = React.useRef<HTMLDivElement>(null);
  const [mobileSlideIndex, setMobileSlideIndex] = useState<0 | 1>(0);

  // On mobile, when an EGW book is opened, briefly show the Bible then smoothly slide to the EGW book
  useEffect(() => {
    if (!activeEgwBook) {
      setMobileSlideIndex(0);
      return;
    }
    const timer = setTimeout(() => {
      const el = mobileCarouselRef.current;
      if (el && el.clientWidth > 0) {
        el.scrollTo({ left: el.clientWidth, behavior: 'smooth' });
        setMobileSlideIndex(1);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [activeEgwBook?.bookAbbrev, activeEgwBook?.chapterNumber, activeEgwBook?.pageRef]);

  interface RecentLookupItem {
    id: string;
    label: string;
    type: 'bible' | 'egw' | 'search';
    bible?: {
      bookIndex: number;
      chapter: number;
      highlightRange?: { start?: number; end?: number };
    };
    egw?: {
      bookAbbrev: string;
      chapterNumber: number;
      pageRef?: string;
    };
    query?: string;
  }

  const [recentLookups, setRecentLookups] = useState<RecentLookupItem[]>(() => {
    try {
      const raw = localStorage.getItem('scriptureflow_recent_lookups');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('scriptureflow_recent_lookups', JSON.stringify(recentLookups));
    } catch {
      // Ignore storage quota errors
    }
  }, [recentLookups]);

  const addRecentLookup = (item: Omit<RecentLookupItem, 'id'>) => {
    setRecentLookups((prev) => {
      const filtered = prev.filter((x) => !(x.type === item.type && x.label === item.label));
      return [{ ...item, id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }, ...filtered].slice(0, 25);
    });
  };

  const hasMountedRecentRef = useRef(false);
  useEffect(() => {
    if (!hasMountedRecentRef.current) {
      hasMountedRecentRef.current = true;
      return;
    }
    const bookName = currentBook?.name;
    if (!bookName) return;
    const versePart =
      highlightRange?.start !== undefined
        ? `:${highlightRange.start}${
            highlightRange.end && highlightRange.end !== highlightRange.start
              ? `-${highlightRange.end}`
              : ''
          }`
        : '';
    addRecentLookup({
      type: 'bible',
      label: `${bookName} ${currentChapter}${versePart}`,
      bible: {
        bookIndex: currentBookIndex,
        chapter: currentChapter,
        highlightRange: highlightRange ? { ...highlightRange } : undefined,
      },
    });
  }, [currentBookIndex, currentChapter, highlightRange?.start, highlightRange?.end]);

  useEffect(() => {
    if (!activeEgwBook?.bookAbbrev) return;
    const label = `${activeEgwBook.bookAbbrev}${
      activeEgwBook.pageRef ? ` ${activeEgwBook.pageRef}` : ` ch.${activeEgwBook.chapterNumber}`
    }`;
    addRecentLookup({
      type: 'egw',
      label,
      egw: { ...activeEgwBook },
    });
  }, [activeEgwBook?.bookAbbrev, activeEgwBook?.chapterNumber, activeEgwBook?.pageRef]);

  interface BookmarkItem {
    id: string;
    label: string;
    bible: {
      bookIndex: number;
      chapter: number;
      translationId: string;
    };
    egw?: {
      bookAbbrev: string;
      chapterNumber: number;
      pageRef?: string;
    } | null;
    studyMode?: boolean;
    lexicon?: {
      isOpen: boolean;
      word: string;
      strongsNumber?: string;
    } | null;
    primaryFocus?: 'bible' | 'egw';
    studyLayoutOrientation?: 'scripture-first' | 'concordance-first';
    columnOrder?: Array<'bible' | 'egw' | 'lexicon' | `compare:${string}`>;
    compareTranslationIds?: string[];
    studyDrawerTab?: StudyDrawerTab;
    bibleScrollRatio?: number;
    egwScrollRatio?: number;
    createdAt: number;
  }

  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() => {
    try {
      const raw = localStorage.getItem('scriptureflow_bookmarks');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [isBookmarkMenuOpen, setIsBookmarkMenuOpen] = useState<boolean>(false);
  const bookmarkMenuRef = useRef<HTMLDivElement>(null);

  const THEMES = [
    { id: 'midnight', label: 'Midnight (Default)', swatch: '#020617', accent: '#f59e0b' },
    { id: 'modern', label: 'Modern', swatch: '#181818', accent: '#f59e0b' },
    { id: 'sepia', label: 'Warm Sepia', swatch: '#1a1410', accent: '#d97706' },
    { id: 'forest', label: 'Deep Forest', swatch: '#07130f', accent: '#10b981' },
    { id: 'parchment', label: 'Parchment Light', swatch: '#faf6ee', accent: '#b45309' },
  ] as const;

  const [theme, setTheme] = useState<string>(() => {
    try {
      return localStorage.getItem('scriptureflow_theme') || 'midnight';
    } catch {
      return 'midnight';
    }
  });
  const [previewTheme, setPreviewTheme] = useState<string | null>(null);
  const [isThemeMenuOpen, setIsThemeMenuOpen] = useState<boolean>(false);
  const themeMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const active = previewTheme || theme;
    if (active === 'midnight') {
      delete document.documentElement.dataset.theme;
    } else {
      document.documentElement.dataset.theme = active;
    }
  }, [theme, previewTheme]);

  useEffect(() => {
    if (!isThemeMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(e.target as Node)) {
        setPreviewTheme(null);
        setIsThemeMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isThemeMenuOpen]);

  useEffect(() => {
    try {
      localStorage.setItem('scriptureflow_bookmarks', JSON.stringify(bookmarks));
    } catch {
      // Ignore storage quota errors
    }
  }, [bookmarks]);

  useEffect(() => {
    if (!isBookmarkMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (bookmarkMenuRef.current && !bookmarkMenuRef.current.contains(e.target as Node)) {
        setIsBookmarkMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isBookmarkMenuOpen]);

  // Study Mode & Lexicon State
  type CardId = 'egw' | 'bible' | 'lexicon' | `compare:${string}`;
  const [isStudyMode, setIsStudyMode] = useState<boolean>(false);
  const [studyLayoutOrientation, setStudyLayoutOrientation] = useState<'scripture-first' | 'concordance-first'>('scripture-first');
  const [columnOrder, setColumnOrder] = useState<CardId[]>(['egw', 'bible', 'lexicon']);
  const swapCards = (cardA: CardId, cardB: CardId) => {
    setColumnOrder((prev) => {
      const next = [...prev];
      const idxA = next.indexOf(cardA);
      const idxB = next.indexOf(cardB);
      if (idxA !== -1 && idxB !== -1) {
        [next[idxA], next[idxB]] = [next[idxB], next[idxA]];
      }
      return next;
    });
  };
  const toggleCompareTranslation = async (id: string) => {
    if (compareTranslationIds.includes(id)) {
      setCompareTranslationIds((prev) => prev.filter((x) => x !== id));
      setColumnOrder((prev) => prev.filter((c) => c !== (`compare:${id}` as CardId)));
      return;
    }
    const loaded = await ensureTranslationLoaded(id);
    if (!loaded || loaded.books.length === 0) return;
    const cardKey = `compare:${id}` as CardId;
    setCompareTranslationIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setColumnOrder((prev) => {
      if (prev.includes(cardKey)) return prev;
      const next = [...prev];
      const bibleIdx = next.indexOf('bible');
      if (bibleIdx === -1) return [...next, cardKey];
      let insertIdx = bibleIdx + 1;
      while (insertIdx < next.length && next[insertIdx].startsWith('compare:')) {
        insertIdx++;
      }
      next.splice(insertIdx, 0, cardKey);
      return next;
    });
  };
  const clearCompareTranslations = () => {
    setCompareTranslationIds([]);
    setColumnOrder((prev) => prev.filter((c) => !c.startsWith('compare:')));
  };
  const replaceCompareTranslation = async (oldId: string, newId: string) => {
    if (oldId === newId) return;
    const loaded = await ensureTranslationLoaded(newId);
    if (!loaded || loaded.books.length === 0) return;

    if (compareTranslationIds.includes(newId)) {
      swapCards(`compare:${oldId}` as CardId, `compare:${newId}` as CardId);
      return;
    }

    setCompareTranslationIds((prev) => prev.map((id) => (id === oldId ? newId : id)));
    setColumnOrder((prev) =>
      prev.map((c) => (c === (`compare:${oldId}` as CardId) ? (`compare:${newId}` as CardId) : c))
    );
  };
  const [strongsLexicon, setStrongsLexicon] = useState<Record<string, StrongsEntry>>({});
  const [selectedStrongsEntry, setSelectedStrongsEntry] = useState<StrongsEntry | null>(null);
  const [selectedWord, setSelectedWord] = useState<string>('');
  const [isStudyDrawerOpen, setIsStudyDrawerOpen] = useState<boolean>(false);

  // EGW Study Drawer Tab State
  const [studyDrawerTab, setStudyDrawerTab] = useState<StudyDrawerTab>('strongs');
  const [selectedVerseRef, setSelectedVerseRef] = useState<string>('');
  const [selectedVerseText, setSelectedVerseText] = useState<string>('');

  // History stack for navigating backwards/forwards through viewed lexicon words
  const [historyStack, setHistoryStack] = useState<Array<{ entry: StrongsEntry; word: string }>>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);

  // History stack for navigating backwards/forwards through viewed EGW verse notes
  const [egwHistoryStack, setEgwHistoryStack] = useState<Array<{ ref: string; text: string }>>([]);
  const [egwHistoryIndex, setEgwHistoryIndex] = useState<number>(-1);

  // History stack for navigating backwards/forwards through docked Bible searches
  const [searchHistoryStack, setSearchHistoryStack] = useState<
    Array<{ query: string; result: SearchResult; page: number; rootFilter: string | null }>
  >([]);
  const [searchHistoryIndex, setSearchHistoryIndex] = useState<number>(-1);

  // Modals & Panels
  const [isImporterOpen, setIsImporterOpen] = useState(false);
  const [isNavigatorOpen, setIsNavigatorOpen] = useState(false);
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const [directEgwTarget, setDirectEgwTarget] = useState<{
    bookAbbrev: string;
    chapterNumber: number;
    activePageRef?: string;
  } | null>(null);
  const [isTranslationMenuOpen, setIsTranslationMenuOpen] = useState(false);
  const translationMenuRef = useRef<HTMLDivElement>(null);

  // Close translation dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        isTranslationMenuOpen &&
        translationMenuRef.current &&
        !translationMenuRef.current.contains(event.target as Node)
      ) {
        setIsTranslationMenuOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isTranslationMenuOpen]);

  const ensureTranslationLoaded = async (id: string): Promise<BibleTranslation | undefined> => {
    const existing = translations.find((t) => t.id === id);
    if (existing && existing.books.length > 0) return existing;
    const meta = LAZY_TRANSLATIONS.find((m) => m.id === id);
    if (!meta) return existing;
    try {
      const base = import.meta.env.BASE_URL || './';
      const resp = await fetch(`${base}${meta.file}`);
      if (!resp.ok) return existing;
      const data: BibleTranslation = await resp.json();
      if (data) {
        await saveTranslation(data);
        setTranslations((prev) => prev.map((t) => (t.id === id ? data : t)));
        return data;
      }
    } catch (err) {
      console.warn(`Could not lazy-load ${meta.name}:`, err);
    }
    return existing;
  };

  // 1. Initialize Bibles and Strong's Lexicon
  useEffect(() => {
    async function loadData() {
      setIsLoading(true);
      try {
        const base = import.meta.env.BASE_URL.endsWith('/')
          ? import.meta.env.BASE_URL
          : `${import.meta.env.BASE_URL}/`;

        const stored = await getAllTranslations();
        let defaultKjv: BibleTranslation | null = null;

        // Ensure KJV with 100% full-lexical Strongs coverage is loaded
        const existingKjv = stored.find((t) => t.id === 'kjv');
        const exoVerse = existingKjv?.books?.[0]?.chapters?.[0]?.verses?.[20]?.strongsText;
        const hasFullCoverage = exoVerse && exoVerse.includes('living[H2416]') && exoVerse.includes('every[H3605]') && exoVerse.includes('brought[H935]');

        if (!existingKjv || !hasFullCoverage) {
          const resp = await fetch(`${base}kjv.json?v=4`);
          if (resp.ok) {
            defaultKjv = await resp.json();
            if (defaultKjv) {
              await saveTranslation(defaultKjv);
            }
          }
        }

        // Only preload KJV on startup; all other translations lazy-load on demand
        const dbList = await getAllTranslations();
        const freshList = mergeAndSortTranslations(dbList);
        setTranslations(freshList);

        if (freshList.length > 0) {
          const kjv = freshList.find((t) => t.id === 'kjv');
          setActiveTranslationId(kjv ? kjv.id : freshList[0].id);
        }

        // Preload Strong's Lexicon
        try {
          const respLex = await fetch(`${base}strongs_lexicon.json`);
          if (respLex.ok) {
            const lexData = await respLex.json();
            setStrongsLexicon(lexData);
            initLexiconWordMaps(lexData);
          }
        } catch (eLex) {
          console.warn('Failed to load Strongs Lexicon:', eLex);
        }

        // Preload EGW Master Verse Index & open Daily Devotional verse (or random EGW-linked passage) on startup
        try {
          const egwIndex = await loadMasterVerseIndex();
          const kjvTranslation = freshList.find((t) => t.id === 'kjv') || freshList[0];
          let startupRef: string | null = null;

          try {
            const respDaily = await fetch(`${base}daily_verse.json`);
            if (respDaily.ok) {
              const dailyData = await respDaily.json();
              if (Array.isArray(dailyData?.references) && dailyData.references.length > 0) {
                startupRef =
                  dailyData.references[Math.floor(Math.random() * dailyData.references.length)];
              }
            }
          } catch {
            // Fall back to random EGW-linked passage
          }

          if (!startupRef && egwIndex) {
            const keys = Object.keys(egwIndex).filter((k) => egwIndex[k] && egwIndex[k].length > 0);
            if (keys.length > 0) {
              startupRef = keys[Math.floor(Math.random() * keys.length)];
            }
          }

          if (startupRef && kjvTranslation) {
            const m = startupRef.match(/^(.+?)\s+(\d+):(\d+)(?:-\d+)?$/);
            if (m) {
              const [, bName, chStr, vStr] = m;
              const chNum = parseInt(chStr, 10);
              const vNum = parseInt(vStr, 10);
              const bIdx = kjvTranslation.books.findIndex((b) => b.name.toLowerCase() === bName.toLowerCase());
              if (bIdx !== -1) {
                const vText =
                    kjvTranslation.books[bIdx]?.chapters.find((c) => c.chapter === chNum)?.verses.find((v) => v.verse === vNum)?.text || '';
                  isRandomJumpRef.current = true;
                  setCurrentBookIndex(bIdx);
                  setCurrentChapter(chNum);
                  setHighlightRange({ start: vNum, end: vNum });
                  selectEgwVerse(startupRef, vText);
                  setStudyDrawerTab('egw');
                }
              }
            }
        } catch (eEgw) {
          console.warn('Failed to load EGW verse index:', eEgw);
        }
      } catch (e) {
        console.error('Failed to load translations:', e);
      } finally {
        setIsLoading(false);
      }
    }
    loadData();
  }, []);

  const activeTranslation =
    translations.find((t) => t.id === activeTranslationId) || translations[0];

  const currentBook = activeTranslation?.books[currentBookIndex] || activeTranslation?.books[0];
  const currentChapterObj = currentBook?.chapters.find((c) => c.chapter === currentChapter) || currentBook?.chapters[0];

  // Memoized concordance occurrences for currently selected Strong's root
  const currentStrongsVerses = React.useMemo(() => {
    if (!selectedStrongsEntry || !activeTranslation) return [];
    const searchRes = searchBible(activeTranslation, selectedStrongsEntry.number);
    return searchRes.verses;
  }, [selectedStrongsEntry?.number, activeTranslation]);

  const currentEgwComments = React.useMemo(() => {
    if (!selectedVerseRef) return [];
    return getEgwCommentsForVerse(selectedVerseRef);
  }, [selectedVerseRef]);

  // Strong's interaction & history stack navigation
  const navigateToLexiconEntry = (entry: StrongsEntry, word: string) => {
    setSelectedStrongsEntry(entry);
    setSelectedWord(word);
    setIsStudyDrawerOpen(true);
    setStudyDrawerTab('strongs');

    const nextStack = historyIndex >= 0 ? historyStack.slice(0, historyIndex + 1) : [];
    const last = nextStack[nextStack.length - 1];
    if (last && last.entry.number === entry.number && last.word === word) {
      return;
    }
    const updatedStack = [...nextStack, { entry, word }];
    setHistoryStack(updatedStack);
    setHistoryIndex(updatedStack.length - 1);
  };

  const selectEgwVerse = (ref: string, text: string) => {
    setSelectedVerseRef(ref);
    setSelectedVerseText(text);
    const nextStack = egwHistoryIndex >= 0 ? egwHistoryStack.slice(0, egwHistoryIndex + 1) : [];
    const last = nextStack[nextStack.length - 1];
    if (last && last.ref === ref) {
      return;
    }
    const updatedStack = [...nextStack, { ref, text }];
    setEgwHistoryStack(updatedStack);
    setEgwHistoryIndex(updatedStack.length - 1);
  };

  const handleWordClick = (
    word: string,
    strongsId: string,
    verseContext?: { bookName: string; chapter: number; verse: number; text: string }
  ) => {
    if (verseContext) {
      selectEgwVerse(
        `${verseContext.bookName} ${verseContext.chapter}:${verseContext.verse}`,
        verseContext.text
      );
    }
    const entry = strongsLexicon[strongsId.toUpperCase()];
    if (entry) {
      navigateToLexiconEntry(entry, word);
    }
  };

  const handleVerseSelect = (verse: { bookName: string; chapter: number; verse: number; text: string }) => {
    selectEgwVerse(`${verse.bookName} ${verse.chapter}:${verse.verse}`, verse.text);
    setStudyDrawerTab('egw');
    setIsStudyDrawerOpen(true);
  };

  const findScrollable = (id: 'bible' | 'egw') => {
    const candidates = Array.from(
      document.querySelectorAll<HTMLElement>(`[data-scroll-container="${id}"]`)
    );
    const el = candidates.find((node) => node.clientHeight > 0) || candidates[0];
    if (!el) return null;
    if (el.scrollHeight > el.clientHeight) return el;
    return el.querySelector<HTMLElement>('.overflow-y-auto') || el;
  };

  const handleBiblePaneScroll = (e: React.UIEvent<HTMLElement>) => {
    if (viewMode === 'search' && !isRestoringSearchScrollRef.current) {
      latestSearchScrollTopRef.current = e.currentTarget.scrollTop;
    }
  };

  const getScrollRatio = (id: 'bible' | 'egw') => {
    const el = findScrollable(id);
    if (!el) return undefined;
    const maxScroll = el.scrollHeight - el.clientHeight;
    return maxScroll > 0 ? el.scrollTop / maxScroll : 0;
  };

  const handleSaveBookmark = () => {
    const bookName = currentBook?.name || `Book ${currentBookIndex + 1}`;
    const bibleLabel = `${bookName} ${currentChapter}`;
    const egwLabel = activeEgwBook
      ? ` • ${activeEgwBook.bookAbbrev}${activeEgwBook.pageRef ? ` ${activeEgwBook.pageRef}` : ''}`
      : '';
    const newBookmark: BookmarkItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      label: `${bibleLabel}${egwLabel}`,
      bible: {
        bookIndex: currentBookIndex,
        chapter: currentChapter,
        translationId: activeTranslationId,
      },
      egw: activeEgwBook ? { ...activeEgwBook } : null,
      studyMode: isStudyMode,
      lexicon: isStudyDrawerOpen
        ? {
            isOpen: true,
            word: selectedWord,
            strongsNumber: selectedStrongsEntry?.number,
          }
        : null,
      primaryFocus,
      studyLayoutOrientation,
      columnOrder: [...columnOrder],
      compareTranslationIds: [...compareTranslationIds],
      studyDrawerTab,
      bibleScrollRatio: getScrollRatio('bible'),
      egwScrollRatio: activeEgwBook ? getScrollRatio('egw') : undefined,
      createdAt: Date.now(),
    };
    setBookmarks((prev) => [newBookmark, ...prev]);
  };

  const handleRestoreBookmark = async (bookmark: BookmarkItem) => {
    setIsBookmarkMenuOpen(false);
    if (bookmark.bible.translationId) {
      await ensureTranslationLoaded(bookmark.bible.translationId);
      setActiveTranslationId(bookmark.bible.translationId);
    }
    setSearchResult(null);
    setViewMode('reader');
    setPrimaryFocus(bookmark.primaryFocus || 'bible');
    setCurrentBookIndex(bookmark.bible.bookIndex);
    setCurrentChapter(bookmark.bible.chapter);
    setHighlightRange(undefined);
    setActiveEgwBook(bookmark.egw?.bookAbbrev ? bookmark.egw : null);
    if (bookmark.studyMode !== undefined) {
      setIsStudyMode(bookmark.studyMode);
    }
    if (bookmark.studyLayoutOrientation) {
      setStudyLayoutOrientation(bookmark.studyLayoutOrientation);
    }
    if (bookmark.columnOrder && bookmark.columnOrder.length >= 3) {
      setColumnOrder(bookmark.columnOrder);
    }
    if (bookmark.compareTranslationIds) {
      for (const compId of bookmark.compareTranslationIds) {
        await ensureTranslationLoaded(compId);
      }
      setCompareTranslationIds(bookmark.compareTranslationIds);
    }
    if (bookmark.studyDrawerTab) {
      setStudyDrawerTab(bookmark.studyDrawerTab);
    }
    if (bookmark.lexicon?.isOpen) {
      setIsStudyDrawerOpen(true);
      setSelectedWord(bookmark.lexicon.word || '');
      if (bookmark.lexicon.strongsNumber && strongsLexicon) {
        const entry = strongsLexicon[bookmark.lexicon.strongsNumber] || null;
        setSelectedStrongsEntry(entry);
      }
    } else if (bookmark.lexicon === null) {
      setIsStudyDrawerOpen(false);
    }
    setIsBookmarkMenuOpen(false);

    if (bookmark.bibleScrollRatio !== undefined || bookmark.egwScrollRatio !== undefined) {
      const applyScroll = (id: 'bible' | 'egw', ratio: number) => {
        const el = findScrollable(id);
        if (el && el.scrollHeight > el.clientHeight) {
          el.scrollTop = ratio * (el.scrollHeight - el.clientHeight);
          return true;
        }
        return false;
      };

      [150, 450, 900].forEach((delay) => {
        setTimeout(() => {
          if (bookmark.bibleScrollRatio !== undefined) {
            applyScroll('bible', bookmark.bibleScrollRatio);
          }
          if (bookmark.egwScrollRatio !== undefined) {
            applyScroll('egw', bookmark.egwScrollRatio);
          }
        }, delay);
      });
    }
  };

  const handleDeleteBookmark = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setBookmarks((prev) => prev.filter((b) => b.id !== id));
  };

  const handleRandomDevotional = async () => {
    const targetTrans = activeTranslation || translations[0];
    if (!targetTrans) return;

    let pickedRef: string | null = null;
    try {
      const base = import.meta.env.BASE_URL || './';
      const respDaily = await fetch(`${base}daily_verse.json`);
      if (respDaily.ok) {
        const dailyData = await respDaily.json();
        const refs: string[] = Array.isArray(dailyData?.references) ? dailyData.references : [];
        if (refs.length > 0) {
          const candidates = refs.length > 1 ? refs.filter((r) => r !== selectedVerseRef) : refs;
          pickedRef = candidates[Math.floor(Math.random() * candidates.length)];
        }
      }
    } catch {
      // Fall back to EGW index
    }

    if (!pickedRef) {
      const egwIndex = await loadMasterVerseIndex();
      if (!egwIndex) return;
      const keys = Object.keys(egwIndex).filter((k) => egwIndex[k] && egwIndex[k].length > 0);
      if (keys.length === 0) return;
      pickedRef = keys[Math.floor(Math.random() * keys.length)];
    }

    const m = pickedRef.match(/^(.+?)\s+(\d+):(\d+)(?:-\d+)?$/);
    if (!m) return;
    const [, bName, chStr, vStr] = m;
    const chNum = parseInt(chStr, 10);
    const vNum = parseInt(vStr, 10);
    const bIdx = targetTrans.books.findIndex((b) => b.name.toLowerCase() === bName.toLowerCase());
    if (bIdx === -1) return;
    const vText = targetTrans.books[bIdx]?.chapters.find((c) => c.chapter === chNum)?.verses.find((v) => v.verse === vNum)?.text || '';
    isRandomJumpRef.current = true;
    setSearchResult(null);
    setViewMode('reader');
    setActiveEgwBook(null);
    setCurrentBookIndex(bIdx);
    setCurrentChapter(chNum);
    setHighlightRange({ start: vNum, end: vNum });
    selectEgwVerse(pickedRef, vText);
    setStudyDrawerTab('egw');
    setIsStudyDrawerOpen(true);
  };

  const otherWordEntries = React.useMemo(() => {
    if (!selectedWord || !selectedStrongsEntry) return [];
    const clean = selectedWord.toLowerCase().replace(/[^a-z']/g, '');
    if (clean.length < 2) return [];
    const wordRegex = new RegExp(`\\b${clean}\\b`, 'i');
    const results: StrongsEntry[] = [];
    for (const item of Object.values(strongsLexicon)) {
      if (item.number === selectedStrongsEntry.number) continue;
      const def = item.description || '';
      if (wordRegex.test(def)) {
        results.push(item);
      }
    }
    return results;
  }, [selectedWord, selectedStrongsEntry, strongsLexicon]);

  const handleSelectRelatedStrongs = (relatedId: string) => {
    const upperId = relatedId.toUpperCase();
    const entry = strongsLexicon[upperId];
    if (entry) {
      const englishWord = (strongsKjvMap as Record<string, string>)[upperId] || entry.lemma;
      navigateToLexiconEntry(entry, englishWord);
    }
  };

  const handleLexiconHistoryBack = () => {
    if (historyIndex > 0) {
      const prevIdx = historyIndex - 1;
      const item = historyStack[prevIdx];
      if (item) {
        setSelectedStrongsEntry(item.entry);
        setSelectedWord(item.word);
        setHistoryIndex(prevIdx);
      }
    }
  };

  const handleLexiconHistoryForward = () => {
    if (historyIndex < historyStack.length - 1) {
      const nextIdx = historyIndex + 1;
      const item = historyStack[nextIdx];
      if (item) {
        setSelectedStrongsEntry(item.entry);
        setSelectedWord(item.word);
        setHistoryIndex(nextIdx);
      }
    }
  };

  const handleEgwHistoryBack = () => {
    if (egwHistoryIndex > 0) {
      const prevIdx = egwHistoryIndex - 1;
      const item = egwHistoryStack[prevIdx];
      if (item) {
        setSelectedVerseRef(item.ref);
        setSelectedVerseText(item.text);
        setEgwHistoryIndex(prevIdx);
      }
    }
  };

  const handleEgwHistoryForward = () => {
    if (egwHistoryIndex < egwHistoryStack.length - 1) {
      const nextIdx = egwHistoryIndex + 1;
      const item = egwHistoryStack[nextIdx];
      if (item) {
        setSelectedVerseRef(item.ref);
        setSelectedVerseText(item.text);
        setEgwHistoryIndex(nextIdx);
      }
    }
  };

  const stepSearchHistory = (delta: -1 | 1) => {
    const nextIdx = searchHistoryIndex + delta;
    if (nextIdx < 0 || nextIdx >= searchHistoryStack.length) return;
    const item = searchHistoryStack[nextIdx];
    if (!item) return;
    const refreshedResult = activeTranslation ? searchBible(activeTranslation, item.query) : item.result;
    setSearchQuery(item.query);
    setSubmittedQuery(item.query);
    setSearchResult(refreshedResult);
    setSearchPage(item.page);
    setSearchRootFilter(item.rootFilter);
    setSearchHistoryIndex(nextIdx);
  };

  const updateSearchPage = (page: number) => {
    setSearchPage(page);
    pendingSearchScrollTopRef.current = 0;
    if (searchHistoryIndex >= 0 && searchHistoryIndex < searchHistoryStack.length) {
      setSearchHistoryStack((prev) =>
        prev.map((entry, idx) => (idx === searchHistoryIndex ? { ...entry, page } : entry))
      );
    }
  };

  const updateSearchRootFilter = (rootId: string | null) => {
    setSearchRootFilter(rootId);
    if (searchHistoryIndex >= 0 && searchHistoryIndex < searchHistoryStack.length) {
      setSearchHistoryStack((prev) =>
        prev.map((entry, idx) =>
          idx === searchHistoryIndex ? { ...entry, rootFilter: rootId, page: 1 } : entry
        )
      );
    }
  };

  const executeBibleSearch = (rawQuery: string): SearchResult | null => {
    const query = rawQuery.trim();
    if (!query || !activeTranslation) return null;

    const ref = parseVerseReference(query);
    const result = searchBible(activeTranslation, query);

    setSearchQuery(query);
    setSearchResult(result);
    setSubmittedQuery(query);

    if (ref && result.type === 'reference' && ref.startVerse === undefined) {
      setCurrentBookIndex(ref.matchedBookIndex);
      setCurrentChapter(ref.chapter);
      setHighlightRange(undefined);
      setViewMode('reader');
    } else {
      setSearchPage(1);
      setSearchRootFilter(null);
      pendingSearchScrollTopRef.current = 0;
      setViewMode('reader');
      setStudyLayoutOrientation('scripture-first');
      setStudyDrawerTab('search');
      setIsStudyDrawerOpen(true);

      const nextStack =
        searchHistoryIndex >= 0 ? searchHistoryStack.slice(0, searchHistoryIndex + 1) : [];
      const last = nextStack[nextStack.length - 1];
      if (!last || last.query.toLowerCase() !== query.toLowerCase()) {
        const updatedStack = [...nextStack, { query, result, page: 1, rootFilter: null }];
        setSearchHistoryStack(updatedStack);
        setSearchHistoryIndex(updatedStack.length - 1);
      }
    }

    return result;
  };

  const handleSearchSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    executeBibleSearch(searchQuery);
  };

  const scrollToVerseInVisibleBible = (verseNum: number) => {
    setTimeout(() => {
      const container = findScrollable('bible');
      if (!container || container.clientHeight === 0) return;
      const el = container.querySelector<HTMLElement>(`[data-verse-number="${verseNum}"]`);
      if (!el) return;
      const parentRect = container.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const targetTop =
        container.scrollTop +
        (elRect.top - parentRect.top) -
        container.clientHeight / 2 +
        elRect.height / 2;
      container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
    }, 150);
  };

  const handleSelectVerseFromSearch = (verse: FlatVerse, dockSearch = true) => {
    if (!activeTranslation) return;
    const bIdx = activeTranslation.books.findIndex((b) => b.name === verse.bookName);
    if (bIdx !== -1) {
      setCurrentBookIndex(bIdx);
      setCurrentChapter(verse.chapter);
      setHighlightRange({ start: verse.verse, end: verse.verse });
      setViewMode('reader');
      setPrimaryFocus('bible');
      if (mobileCarouselRef.current) {
        mobileCarouselRef.current.scrollTo({ left: 0, behavior: 'smooth' });
      }
      if (dockSearch && searchResult) {
        setStudyLayoutOrientation('scripture-first');
        setStudyDrawerTab('search');
        setIsStudyDrawerOpen(true);
      }
      scrollToVerseInVisibleBible(verse.verse);
    }
  };

  const handleSelectTranslation = async (id: string) => {
    setIsTranslationMenuOpen(false);
    const existing = translations.find((item) => item.id === id);
    const loaded = await ensureTranslationLoaded(id);
    const targetTrans = loaded || existing;
    if (!targetTrans || targetTrans.books.length === 0) {
      return;
    }
    const targetIdx = currentBook?.name
      ? targetTrans.books.findIndex(
          (b) => b.name.toLowerCase() === currentBook.name.toLowerCase()
        )
      : -1;
    const nextBookIdx = targetIdx !== -1 ? targetIdx : 0;
    const nextBook = targetTrans.books[nextBookIdx];
    const maxChapter = nextBook?.chapters.length || 1;
    const nextChapter =
      targetIdx !== -1 ? Math.max(1, Math.min(currentChapter, maxChapter)) : 1;

    if (nextBookIdx !== currentBookIndex) {
      setCurrentBookIndex(nextBookIdx);
    }
    if (nextChapter !== currentChapter) {
      setCurrentChapter(nextChapter);
    }
    if (targetIdx === -1) {
      setHighlightRange(undefined);
    }
    setActiveTranslationId(id);
    if (compareTranslationIds.includes(id)) {
      setCompareTranslationIds((prev) => prev.filter((x) => x !== id));
      setColumnOrder((prev) => prev.filter((c) => c !== `compare:${id}`));
    }
    if (submittedQuery.trim() && searchResult) {
      setSearchResult(searchBible(targetTrans, submittedQuery.trim()));
    }
  };

  const handleImportSuccess = async (newTranslation: BibleTranslation) => {
    await saveTranslation(newTranslation);
    const updated = mergeAndSortTranslations(await getAllTranslations());
    setTranslations(updated);
    setActiveTranslationId(newTranslation.id);
  };

  const handleDeleteCustomTranslation = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm('Are you sure you want to delete this custom translation?')) {
      await deleteTranslation(id);
      const updated = mergeAndSortTranslations(await getAllTranslations());
      setTranslations(updated);
      if (activeTranslationId === id) {
        setActiveTranslationId(updated[0]?.id || 'kjv');
      }
      if (compareTranslationIds.includes(id)) {
        setCompareTranslationIds((prev) => prev.filter((x) => x !== id));
        setColumnOrder((prev) => prev.filter((c) => c !== `compare:${id}`));
      }
    }
  };

  const handlePrevChapter = () => {
    if (!activeTranslation?.books?.length) return;
    const safeBookIndex = Math.max(0, Math.min(currentBookIndex, activeTranslation.books.length - 1));
    if (currentChapter > 1) {
      setCurrentChapter(currentChapter - 1);
      setHighlightRange(undefined);
    } else if (safeBookIndex > 0) {
      const prevBook = activeTranslation.books[safeBookIndex - 1];
      if (!prevBook) return;
      setCurrentBookIndex(safeBookIndex - 1);
      setCurrentChapter(prevBook.chapters.length || 1);
      setHighlightRange(undefined);
    }
  };

  const handleNextChapter = () => {
    if (!activeTranslation?.books?.length || !currentBook) return;
    const safeBookIndex = Math.max(0, Math.min(currentBookIndex, activeTranslation.books.length - 1));
    if (currentChapter < currentBook.chapters.length) {
      setCurrentChapter(currentChapter + 1);
      setHighlightRange(undefined);
    } else if (safeBookIndex < activeTranslation.books.length - 1) {
      setCurrentBookIndex(safeBookIndex + 1);
      setCurrentChapter(1);
      setHighlightRange(undefined);
    }
  };

  const agentBridgeRef = useRef<{
    getSnapshot: () => AgentAppSnapshot;
    dispatchAction: AgentActionHandler;
  } | null>(null);

  if (import.meta.env.VITE_AGENT_TEST === 'true') {
    agentBridgeRef.current = {
      getSnapshot: () => ({
        isLoading,
        activeTranslationId,
        compareTranslationIds,
        loadedTranslations: translations.map((t) => ({
          id: t.id,
          abbreviation: t.abbreviation,
          name: t.name,
          isLoaded: t.books.length > 0,
          bookCount: t.books.length,
        })),
        primaryFocus,
        viewMode,
        currentBookIndex,
        currentBookName: currentBook?.name ?? null,
        currentChapter,
        highlightRange,
        searchQuery,
        submittedQuery,
        searchPage,
        searchRootFilter,
        searchResultSummary: searchResult
          ? {
              type: searchResult.type,
              totalMatches: searchResult.verses.length,
            }
          : null,
        isStudyMode,
        studyLayoutOrientation,
        columnOrder,
        isStudyDrawerOpen,
        studyDrawerTab,
        selectedWord,
        selectedStrongsId: selectedStrongsEntry?.number ?? null,
        selectedVerseRef,
        activeEgwBook,
        theme,
        bookmarksCount: bookmarks.length,
        recentLookupsCount: recentLookups.length,
        navHistory: {
          index: navHistoryState.index,
          length: navHistoryState.entries.length,
          canGoBack: navHistoryState.index > 0,
          canGoForward: navHistoryState.index < navHistoryState.entries.length - 1,
        },
      }),
      dispatchAction: async (action, payload) => {
        switch (action) {
          case 'navigate': {
            if (typeof payload.reference === 'string') {
              const ref = parseVerseReference(payload.reference);
              if (!ref) {
                throw new Error(`Invalid reference: ${payload.reference}`);
              }
              setCurrentBookIndex(ref.matchedBookIndex);
              setCurrentChapter(ref.chapter);
              setHighlightRange(
                ref.startVerse !== undefined
                  ? { start: ref.startVerse, end: ref.endVerse ?? ref.startVerse }
                  : undefined
              );
              setViewMode('reader');
              setPrimaryFocus('bible');
              return { navigatedTo: payload.reference };
            }
            if (typeof payload.bookIndex === 'number') {
              setCurrentBookIndex(payload.bookIndex);
              setCurrentChapter(typeof payload.chapter === 'number' ? payload.chapter : 1);
              setHighlightRange(
                typeof payload.verseStart === 'number'
                  ? {
                      start: payload.verseStart,
                      end:
                        typeof payload.verseEnd === 'number'
                          ? payload.verseEnd
                          : payload.verseStart,
                    }
                  : undefined
              );
              setViewMode('reader');
              setPrimaryFocus('bible');
              return { bookIndex: payload.bookIndex, chapter: payload.chapter ?? 1 };
            }
            throw new Error('navigate requires "reference" or "bookIndex"');
          }
          case 'search': {
            if (payload.clear) {
              setSearchQuery('');
              setSubmittedQuery('');
              setSearchResult(null);
              return { cleared: true };
            }
            const q = String(payload.query || '').trim();
            if (!q || !activeTranslation) {
              throw new Error('search requires non-empty "query" and loaded translation');
            }
            const result = executeBibleSearch(q);
            return { query: q, type: result?.type, totalMatches: result?.verses.length ?? 0 };
          }
          case 'translation': {
            if (typeof payload.id === 'string') {
              await handleSelectTranslation(payload.id);
              return { activeTranslationId: payload.id };
            }
            if (typeof payload.compareId === 'string') {
              const cid = payload.compareId;
              setCompareTranslationIds((prev) =>
                prev.includes(cid) ? prev.filter((x) => x !== cid) : [...prev, cid]
              );
              return { toggledCompareId: cid };
            }
            throw new Error('translation requires "id" or "compareId"');
          }
          case 'study': {
            if (typeof payload.studyMode === 'boolean') {
              setIsStudyMode(payload.studyMode);
            }
            if (
              payload.orientation === 'scripture-first' ||
              payload.orientation === 'concordance-first'
            ) {
              setStudyLayoutOrientation(payload.orientation);
              if (payload.orientation === 'concordance-first' && payload.drawerOpen !== false) {
                setIsStudyDrawerOpen(true);
              }
            }
            if (typeof payload.drawerOpen === 'boolean') {
              setIsStudyDrawerOpen(payload.drawerOpen);
            }
            if (typeof payload.tab === 'string') {
              setStudyDrawerTab(payload.tab as StudyDrawerTab);
            }
            if (typeof payload.strongsId === 'string') {
              handleSelectRelatedStrongs(payload.strongsId);
            }
            return { updated: true };
          }
          case 'egw': {
            if (payload.close) {
              setActiveEgwBook(null);
              setPrimaryFocus('bible');
              return { closed: true };
            }
            if (typeof payload.bookAbbrev === 'string') {
              const chapterNumber =
                typeof payload.chapterNumber === 'number' ? payload.chapterNumber : 1;
              setActiveEgwBook({ bookAbbrev: payload.bookAbbrev, chapterNumber });
              setPrimaryFocus('egw');
              return { bookAbbrev: payload.bookAbbrev, chapterNumber };
            }
            throw new Error('egw requires "bookAbbrev" or "close: true"');
          }
          case 'theme': {
            if (typeof payload.theme === 'string') {
              setTheme(payload.theme);
              return { theme: payload.theme };
            }
            throw new Error('theme requires "theme"');
          }
          case 'navBack': {
            handleNavBack();
            return { navBack: true };
          }
          case 'navForward': {
            handleNavForward();
            return { navForward: true };
          }
          default:
            throw new Error(`Unknown action: ${action}`);
        }
      },
    };
  }

  useEffect(() => {
    if (import.meta.env.VITE_AGENT_TEST !== 'true') return;
    return registerAgentTestBridge(
      () => agentBridgeRef.current!.getSnapshot(),
      (action, payload) => agentBridgeRef.current!.dispatchAction(action, payload)
    );
  }, []);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-200">
        <div className="w-10 h-10 border-4 border-amber-500 border-t-transparent rounded-full animate-spin mb-4" />
        <h2 className="text-xl font-serif">Preparing Holy Scriptures & Strong's Lexicon...</h2>
        <p className="text-xs text-slate-500 mt-2">Loading King James Version (KJV) & Hebrew/Greek Concordance</p>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 w-full overflow-hidden bg-slate-950 text-slate-100 flex flex-col selection:bg-amber-400 selection:text-slate-950">
      {/* Top Navigation Bar */}
      <header className="flex-shrink-0 z-40 bg-slate-900 sm:bg-slate-900/95 sm:backdrop-blur-md border-b border-slate-800">
        <div className="max-w-[1800px] mx-auto px-4 sm:px-6 py-3 flex flex-col lg:flex-row items-center justify-between gap-3">
          {/* Logo & Current Book Button */}
          <div className="flex flex-nowrap items-center gap-1.5 sm:gap-3 w-full lg:w-auto justify-between lg:justify-start overflow-x-auto">
            <div className="relative flex items-center space-x-2" ref={themeMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setPreviewTheme(null);
                  setIsThemeMenuOpen((prev) => !prev);
                }}
                className="p-2 bg-gradient-to-tr from-amber-600 to-amber-400 rounded-xl shadow-md shadow-amber-500/20 text-slate-950 font-bold cursor-pointer hover:scale-105 transition-transform"
                title="Change Theme"
              >
                <Library className="w-5 h-5" />
              </button>
              <span className="font-serif font-bold text-lg tracking-tight text-slate-100 hidden md:inline">
                ScriptureFlow
              </span>

              {isThemeMenuOpen && (() => {
                const rect = themeMenuRef.current?.getBoundingClientRect();
                const style: React.CSSProperties = rect
                  ? {
                      position: 'fixed',
                      top: `${rect.bottom + 8}px`,
                      left: `${Math.max(8, Math.min(rect.left, window.innerWidth - 216))}px`,
                    }
                  : {};
                return (
                <div
                  style={style}
                  onMouseLeave={() => setPreviewTheme(null)}
                  className="fixed w-52 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl z-50 overflow-hidden py-1"
                >
                  <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-800">
                    Theme (hover to preview)
                  </div>
                  {THEMES.map((t) => {
                    const isSelected = theme === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onMouseEnter={() => setPreviewTheme(t.id)}
                        onClick={() => {
                          setTheme(t.id);
                          setPreviewTheme(null);
                          setIsThemeMenuOpen(false);
                          try {
                            localStorage.setItem('scriptureflow_theme', t.id);
                          } catch {
                            // Ignore storage errors
                          }
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium transition cursor-pointer ${
                          isSelected
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-slate-600 shrink-0"
                            style={{ background: `linear-gradient(135deg, ${t.swatch} 55%, ${t.accent} 55%)` }}
                          />
                          <span>{t.label}</span>
                        </span>
                        {isSelected && <span className="text-amber-400 text-[10px] font-bold">Active</span>}
                      </button>
                    );
                  })}
                </div>
                );
              })()}
            </div>

            {/* Back / Forward History Buttons (Desktop) */}
            <div className="hidden lg:flex items-center h-10 bg-slate-800/80 border border-slate-700/80 rounded-xl p-0.5 shrink-0">
              <button
                onClick={handleNavBack}
                disabled={navHistoryIndex <= 0}
                className="h-full px-2 rounded-lg text-amber-400 hover:bg-slate-700/80 disabled:text-slate-600 disabled:hover:bg-transparent transition cursor-pointer disabled:cursor-default flex items-center justify-center"
                title="Back to previous view"
              >
                <ChevronLeft className="w-5 h-5" strokeWidth={2.75} />
              </button>
              <button
                onClick={handleNavForward}
                disabled={navHistoryIndex >= navHistory.length - 1}
                className="h-full px-2 rounded-lg text-amber-400 hover:bg-slate-700/80 disabled:text-slate-600 disabled:hover:bg-transparent transition cursor-pointer disabled:cursor-default flex items-center justify-center"
                title="Forward to next view"
              >
                <ChevronRight className="w-5 h-5" strokeWidth={2.75} />
              </button>
            </div>

            {/* Random Bible + EGW Devotional Button */}
            <button
              onClick={handleRandomDevotional}
              className="hidden sm:flex h-10 px-2.5 bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700/80 rounded-xl text-amber-400 transition cursor-pointer items-center justify-center shrink-0"
              title="Open a random Bible verse & Ellen G. White quote"
            >
              <Shuffle className="w-4 h-4" />
            </button>

            {/* Bookmark Menu */}
            <div className="relative shrink-0 order-5 sm:order-none" ref={bookmarkMenuRef}>
              <button
                onClick={() => setIsBookmarkMenuOpen((prev) => !prev)}
                className="h-10 px-2.5 bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700/80 rounded-xl text-amber-400 transition cursor-pointer flex items-center justify-center"
                title="Bookmarks"
              >
                <Bookmark className="w-4 h-4" />
              </button>

              {isBookmarkMenuOpen && (() => {
                const rect = bookmarkMenuRef.current?.getBoundingClientRect();
                const style: React.CSSProperties = rect
                  ? {
                      position: 'fixed',
                      top: `${rect.bottom + 8}px`,
                      left: `${Math.max(8, Math.min(rect.left, window.innerWidth - 264))}px`,
                    }
                  : {};
                return (
                <div
                  style={style}
                  className="fixed w-64 bg-slate-900 border border-slate-700 rounded-xl shadow-xl z-50 overflow-hidden"
                >
                  <button
                    onClick={handleSaveBookmark}
                    className="w-full flex items-center space-x-2 px-3 py-2.5 text-sm font-medium text-amber-400 hover:bg-slate-800 border-b border-slate-800 transition cursor-pointer"
                  >
                    <Plus className="w-4 h-4 shrink-0" />
                    <span>Save current</span>
                  </button>

                  {bookmarks.length === 0 ? (
                    <div className="px-3 py-3 text-xs text-slate-400 text-center">
                      No bookmarks saved yet
                    </div>
                  ) : (
                    <div className="max-h-60 overflow-y-auto divide-y divide-slate-800/60">
                      {bookmarks.map((bm) => (
                        <div
                          key={bm.id}
                          onClick={() => handleRestoreBookmark(bm)}
                          className="flex items-center justify-between px-3 py-2 text-sm text-slate-200 hover:bg-slate-800/80 cursor-pointer transition group"
                        >
                          <span className="truncate pr-2">{bm.label}</span>
                          <button
                            onClick={(e) => handleDeleteBookmark(bm.id, e)}
                            className="p-1 text-slate-500 hover:text-rose-400 rounded transition cursor-pointer shrink-0"
                            title="Delete bookmark"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                );
              })()}
            </div>

            {/* Book & Chapter Picker Pill */}
            <button
              onClick={() => setIsNavigatorOpen(true)}
              className="h-10 flex items-center space-x-2 px-3.5 bg-slate-800 hover:bg-slate-700/80 border border-slate-700 rounded-xl text-sm font-medium transition cursor-pointer text-slate-200 whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-4 h-4 text-amber-400" />
              <span>
                {currentBook?.name} {currentChapter}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {/* Translation Picker Dropdown */}
            <div className="relative" ref={translationMenuRef}>
              <button
                onClick={() => setIsTranslationMenuOpen(!isTranslationMenuOpen)}
                className="h-10 flex items-center space-x-1.5 px-3 bg-slate-800 hover:bg-slate-700/80 border border-slate-700 rounded-xl text-xs font-semibold uppercase tracking-wider text-amber-400 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>{activeTranslation?.abbreviation || 'KJV'}</span>
                <ChevronDown className="w-3 h-3 text-slate-400" />
              </button>

              {isTranslationMenuOpen && (() => {
                const rect = translationMenuRef.current?.getBoundingClientRect();
                const style: React.CSSProperties = rect
                  ? {
                      position: 'fixed',
                      top: `${rect.bottom + 8}px`,
                      left: `${Math.max(8, Math.min(rect.left, window.innerWidth - 264))}px`,
                    }
                  : {};
                return (
                <div
                  style={style}
                  className="fixed w-64 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl py-2 z-50"
                >
                  <div className="px-3 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Available Translations
                  </div>
                  {translations.map((t) => {
                    const fallbackYear: Record<string, string> = {
                      kjv: '1611',
                      byz: 'Majority',
                      web: '2000',
                      wycliffe: '2010',
                    };
                    const yearSuffix = !/\(\d{4}\)$/.test(t.name) && fallbackYear[t.id] ? ` (${fallbackYear[t.id]})` : '';
                    return (
                    <div
                      key={t.id}
                      onClick={() => void handleSelectTranslation(t.id)}
                      className={`px-3 py-2 text-xs flex items-center justify-between cursor-pointer hover:bg-slate-800 ${
                        activeTranslationId === t.id ? 'bg-amber-500/10 text-amber-300 font-semibold' : 'text-slate-300'
                      }`}
                    >
                      <div className="truncate pr-2">
                        <span className="font-bold mr-1.5">{t.abbreviation}:</span>
                        <span>{t.name}{yearSuffix}</span>
                      </div>
                      {t.isCustom && (
                        <button
                          onClick={(e) => handleDeleteCustomTranslation(t.id, e)}
                          className="text-slate-500 hover:text-red-400 p-1"
                          title="Delete translation"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    );
                  })}

                  <div className="border-t border-slate-800 mt-2 pt-2 px-2">
                    <button
                      onClick={() => {
                        setIsTranslationMenuOpen(false);
                        setIsImporterOpen(true);
                      }}
                      className="w-full flex items-center justify-center space-x-2 px-3 py-2 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 rounded-lg text-xs font-medium transition cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Absorb / Import JSON Bible</span>
                    </button>
                  </div>
                </div>
                );
              })()}
            </div>

            {/* Library / Reader Mode Selector Button */}
            <button
              onClick={() => setIsLibraryOpen(true)}
              className="h-10 flex items-center space-x-1.5 px-3.5 rounded-xl text-xs font-semibold uppercase tracking-wider transition cursor-pointer border bg-slate-800 hover:bg-slate-700/80 text-amber-300 border-slate-700 hover:border-amber-500/50 whitespace-nowrap shrink-0"
              title="Open ScriptureFlow Library & Reader Mode (Strong's Concordance and Ellen G. White Collection)"
            >
              <Library className="w-4 h-4 text-amber-400" />
              <span className="hidden sm:inline">Library</span>
            </button>

            {/* Split Study Mode Button: Left = KJV Lexicon Tags, Right = Open/Close Study Panel */}
            <div className="h-10 inline-flex items-center rounded-xl overflow-hidden border border-slate-700 shrink-0">
              <button
                onClick={() => setIsStudyMode((prev) => !prev)}
                className={`h-full flex items-center space-x-1.5 px-3 text-xs font-semibold uppercase tracking-wider transition cursor-pointer whitespace-nowrap ${
                  isStudyMode
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                }`}
                title={isStudyMode ? "Turn off KJV Strong's Lexicon view" : "Turn on KJV Strong's Lexicon view"}
              >
                <GraduationCap className="w-4 h-4" />
                <span className="hidden sm:inline">Lexicon</span>
              </button>
              <div className="w-px h-full bg-slate-700/90" />
              <button
                onClick={() => setIsStudyDrawerOpen((prev) => !prev)}
                className={`h-full flex items-center justify-center px-2.5 transition cursor-pointer ${
                  isStudyDrawerOpen
                    ? 'bg-amber-500/20 text-amber-400 hover:bg-amber-500/30'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                }`}
                title={isStudyDrawerOpen ? 'Close Lexicon / EGW / Search panel' : 'Open Lexicon / EGW / Search panel'}
                aria-label={isStudyDrawerOpen ? 'Close Study Panel' : 'Open Study Panel'}
              >
                {isStudyDrawerOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
              </button>
            </div>

          </div>

          {/* Search Bar Row (with Back/Forward on Mobile) */}
          <div className="w-full lg:flex-1 lg:min-w-[260px] lg:max-w-xl flex items-center gap-2">
            <div className="flex lg:hidden items-center h-10 bg-slate-800/80 border border-slate-700/80 rounded-xl p-0.5 shrink-0">
              <button
                onClick={handleNavBack}
                disabled={navHistoryIndex <= 0}
                className="h-full px-2 rounded-lg text-amber-400 hover:bg-slate-700/80 disabled:text-slate-600 disabled:hover:bg-transparent transition cursor-pointer disabled:cursor-default flex items-center justify-center"
                title="Back to previous view"
              >
                <ChevronLeft className="w-5 h-5" strokeWidth={2.75} />
              </button>
              <button
                onClick={handleNavForward}
                disabled={navHistoryIndex >= navHistory.length - 1}
                className="h-full px-2 rounded-lg text-amber-400 hover:bg-slate-700/80 disabled:text-slate-600 disabled:hover:bg-transparent transition cursor-pointer disabled:cursor-default flex items-center justify-center"
                title="Forward to next view"
              >
                <ChevronRight className="w-5 h-5" strokeWidth={2.75} />
              </button>
            </div>
            <form
              onSubmit={handleSearchSubmit}
              className="flex-1 flex items-center relative"
            >
            <div className="relative w-full">
              <input
                type="text"
                placeholder='Search "John 3:4-10", "H7225", or words...'
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-10 w-full pl-9 pr-20 bg-slate-800/90 border border-slate-700/80 rounded-xl text-sm text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />

              <button
                type="submit"
                className="absolute right-1.5 top-1.5 h-7 px-3 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold rounded-lg transition shadow-xs cursor-pointer"
              >
                Go
              </button>
            </div>
          </form>
          </div>

          {/* Actions: Import */}
          <div className="hidden lg:flex items-center space-x-2">
            <button
              onClick={() => setIsImporterOpen(true)}
              className="h-10 flex items-center space-x-1.5 px-3.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700/80 rounded-xl text-xs font-medium transition cursor-pointer shadow-xs whitespace-nowrap shrink-0"
              title="Absorb custom JSON translation"
            >
              <Upload className="w-3.5 h-3.5 text-amber-400" />
              <span>Import JSON</span>
            </button>
          </div>
        </div>

        {viewMode === 'search' && (
          <div className="hidden sm:flex bg-slate-900/60 border-t border-slate-800/40 px-4 py-1.5 text-[11px] text-slate-400 items-center justify-end">
            <button
              onClick={() => setViewMode('reader')}
              className="text-xs font-semibold text-amber-400 hover:underline flex-shrink-0"
            >
              Back to Full Reader →
            </button>
          </div>
        )}
        {import.meta.env.DEV && (
          <div ref={debugMenuRef} className="fixed top-2 right-2 z-50">
            <button
              type="button"
              onClick={() => setIsDebugMenuOpen((prev) => !prev)}
              className={`w-7 h-7 flex items-center justify-center rounded-lg bg-rose-950/90 hover:bg-rose-900 border border-rose-500/40 text-rose-200 shadow-lg cursor-pointer transition relative ${
                isCrawling ? 'ring-2 ring-amber-400/80' : ''
              }`}
              title="Debug Menu"
              aria-label="Debug Menu"
            >
              <Bug className="w-3.5 h-3.5" />
              {isCrawling && (
                <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-amber-400 animate-ping" />
              )}
            </button>

            {isDebugMenuOpen && (
              <div className="absolute right-0 mt-2 w-64 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-2 space-y-1.5 z-50">
                <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-rose-300 border-b border-slate-800">
                  Debug Tools
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    try {
                      localStorage.clear();
                      sessionStorage.clear();
                      if ('caches' in window) {
                        const keys = await caches.keys();
                        await Promise.all(keys.map((k) => caches.delete(k)));
                      }
                      if ('indexedDB' in window && typeof indexedDB.databases === 'function') {
                        const dbs = await indexedDB.databases();
                        await Promise.all(
                          dbs
                            .map((db) => db.name)
                            .filter((name): name is string => Boolean(name))
                            .map(
                              (name) =>
                                new Promise<void>((resolve) => {
                                  const req = indexedDB.deleteDatabase(name);
                                  req.onsuccess = () => resolve();
                                  req.onerror = () => resolve();
                                  req.onblocked = () => resolve();
                                })
                            )
                        );
                      }
                    } finally {
                      window.location.reload();
                    }
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-rose-200 hover:bg-rose-950/80 transition cursor-pointer text-left"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <span>Wipe Cache & Reload</span>
                </button>

                {isCrawling ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={togglePauseDebugCrawl}
                      className="flex-1 flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold text-amber-300 bg-amber-500/15 hover:bg-amber-500/25 transition cursor-pointer text-left"
                    >
                      {isCrawlPaused ? (
                        <>
                          <Play className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span>Resume Crawl</span>
                        </>
                      ) : (
                        <>
                          <Square className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span>Pause Crawl</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={cancelDebugCrawl}
                      className="px-2 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-rose-300 hover:bg-slate-800 transition cursor-pointer"
                      title="Cancel auto-crawl"
                      aria-label="Cancel auto-crawl"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={runEgwCrawl}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-200 hover:bg-slate-800 transition cursor-pointer text-left"
                    >
                      <Play className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>Test: Crawl All EGW Books</span>
                    </button>
                    <button
                      type="button"
                      onClick={runBibleCrawl}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-200 hover:bg-slate-800 transition cursor-pointer text-left"
                    >
                      <Play className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>Test: Crawl Whole Bible</span>
                    </button>
                  </>
                )}

                {crawlStatus && (
                  <div className="px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800 text-[11px] font-mono text-amber-300 truncate" title={crawlStatus}>
                    {crawlStatus}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </header>

      {/* Main Content Area (Unified 1 / 2 / 3-Way Split Screen) */}
      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        {(() => {
          const activeCards = columnOrder.filter((id) => {
            if (id === 'egw') return Boolean(activeEgwBook);
            if (id === 'lexicon') return isStudyDrawerOpen;
            if (id.startsWith('compare:')) {
              return compareTranslationIds.includes(id.slice(8));
            }
            return true;
          });

          const renderCompareBibleContent = (translationId: string) => {
            const compTrans = translations.find((t) => t.id === translationId);
            const compBook = compTrans?.books.find(
              (b) => b.name.toLowerCase() === (currentBook?.name || '').toLowerCase()
            );
            const compVerses =
              compBook?.chapters.find((c) => c.chapter === currentChapter)?.verses || [];

            return (
              <ChapterReader
                bookName={currentBook?.name || 'Genesis'}
                chapterNumber={currentChapter}
                totalChapters={compBook?.chapters.length || currentBook?.chapters.length || 1}
                verses={compVerses}
                highlightRange={highlightRange}
                onPrevChapter={handlePrevChapter}
                onNextChapter={handleNextChapter}
                onSelectChapter={(ch) => {
                  setCurrentChapter(ch);
                  setHighlightRange(undefined);
                }}
                hasPrev={currentBookIndex > 0 || currentChapter > 1}
                hasNext={
                  currentBookIndex < (activeTranslation?.books.length || 0) - 1 ||
                  currentChapter < (currentBook?.chapters.length || 0)
                }
                isStudyMode={isStudyMode}
                onWordClick={handleWordClick}
                onVerseSelect={handleVerseSelect}
                translations={translations}
                activeTranslationId={translationId}
                onSwitchTranslation={(newId) => void replaceCompareTranslation(translationId, newId)}
                isCompareCard
                onCloseCompareCard={() => toggleCompareTranslation(translationId)}
                onOpenBookNavigator={() => setIsNavigatorOpen(true)}
              />
            );
          };

          const renderBibleContent = () => {
            if (viewMode === 'search' && searchResult) {
              return (
                <SearchResultsView
                  result={searchResult}
                  rawQuery={submittedQuery}
                  onSelectVerse={handleSelectVerseFromSearch}
                  onBackToReader={() => {
                    setViewMode('reader');
                    setStudyLayoutOrientation('scripture-first');
                    setStudyDrawerTab('search');
                    setIsStudyDrawerOpen(true);
                  }}
                  previousLocation={{
                    bookName: currentBook?.name || 'Scripture',
                    chapter: currentChapter,
                  }}
                  currentPage={searchPage}
                  onPageChange={(page) => {
                    setSearchPage(page);
                    pendingSearchScrollTopRef.current = 0;
                  }}
                  selectedRootFilter={searchRootFilter}
                  onSelectRootFilter={setSearchRootFilter}
                  strongsLexicon={strongsLexicon}
                  onSelectStrongsRoot={(rootId) => {
                    handleSelectRelatedStrongs(rootId);
                    setIsStudyMode(true);
                    setIsStudyDrawerOpen(true);
                  }}
                  onOpenEgwComment={(comment) => {
                    setActiveEgwBook({
                      bookAbbrev: comment.sourceAbbrev,
                      chapterNumber: comment.chapterNumber || 1,
                      pageRef: comment.pageRef,
                    });
                  }}
                />
              );
            }
            return (
              <ChapterReader
                bookName={currentBook?.name || 'Genesis'}
                chapterNumber={currentChapter}
                totalChapters={currentBook?.chapters.length || 1}
                verses={currentChapterObj?.verses || []}
                highlightRange={highlightRange}
                onPrevChapter={handlePrevChapter}
                onNextChapter={handleNextChapter}
                onSelectChapter={(ch) => {
                  setCurrentChapter(ch);
                  setHighlightRange(undefined);
                }}
                hasPrev={currentBookIndex > 0 || currentChapter > 1}
                hasNext={
                  currentBookIndex < (activeTranslation?.books.length || 0) - 1 ||
                  currentChapter < (currentBook?.chapters.length || 0)
                }
                isStudyMode={isStudyMode}
                onWordClick={handleWordClick}
                onVerseSelect={handleVerseSelect}
                translations={translations}
                activeTranslationId={activeTranslationId}
                onSwitchTranslation={(newId) => void handleSelectTranslation(newId)}
                compareTranslationIds={compareTranslationIds}
                onToggleCompareTranslation={toggleCompareTranslation}
                onClearCompareTranslations={clearCompareTranslations}
                onOpenBookNavigator={() => setIsNavigatorOpen(true)}
              />
            );
          };

          const handleSelectScriptureRef = (refStr: string) => {
            const parsed =
              parseVerseReference(refStr) || parseMultipleReferences(refStr)[0];
            if (!parsed || !activeTranslation) return;
            const bIdx = activeTranslation.books.findIndex(
              (b) => b.name.toLowerCase() === parsed.bookName.toLowerCase()
            );
            if (bIdx === -1) return;
            setCurrentBookIndex(bIdx);
            setCurrentChapter(parsed.chapter);
            setHighlightRange(
              parsed.startVerse !== undefined
                ? { start: parsed.startVerse, end: parsed.endVerse ?? parsed.startVerse }
                : undefined
            );
            setViewMode('reader');
            setPrimaryFocus('bible');
            if (mobileCarouselRef.current) {
              mobileCarouselRef.current.scrollTo({ left: 0, behavior: 'smooth' });
            }
            if (parsed.startVerse !== undefined) {
              scrollToVerseInVisibleBible(parsed.startVerse);
            }
          };

          const renderEgwContent = () =>
            activeEgwBook ? (
              <EgwBookReaderView
                bookAbbrev={activeEgwBook.bookAbbrev}
                initialChapterNumber={activeEgwBook.chapterNumber}
                initialPageRef={activeEgwBook.pageRef}
                highlightQuery={submittedQuery}
                onBackToBible={() => {
                  setActiveEgwBook(null);
                  setViewMode('reader');
                  setPrimaryFocus('bible');
                }}
                onOpenLibrary={() => setIsLibraryOpen(true)}
                onSelectScriptureRef={handleSelectScriptureRef}
              />
            ) : null;

          const renderLexiconContent = () => (
            <StudyDrawer
              entry={selectedStrongsEntry}
              selectedWord={selectedWord}
              onClose={() => setIsStudyDrawerOpen(false)}
              onSelectRelatedStrongs={handleSelectRelatedStrongs}
              isConcordanceView={studyLayoutOrientation === 'concordance-first'}
              onToggleConcordanceView={() =>
                setStudyLayoutOrientation((prev) =>
                  prev === 'concordance-first' ? 'scripture-first' : 'concordance-first'
                )
              }
              concordanceVerses={currentStrongsVerses}
              onSelectVerseFromConcordance={(v) => handleSelectVerseFromSearch(v, false)}
              canGoBack={historyIndex > 0}
              canGoForward={historyIndex < historyStack.length - 1}
              onHistoryBack={handleLexiconHistoryBack}
              onHistoryForward={handleLexiconHistoryForward}
              canGoBackEgw={egwHistoryIndex > 0}
              canGoForwardEgw={egwHistoryIndex < egwHistoryStack.length - 1}
              onEgwHistoryBack={handleEgwHistoryBack}
              onEgwHistoryForward={handleEgwHistoryForward}
              canGoBackSearch={searchHistoryIndex > 0}
              canGoForwardSearch={searchHistoryIndex < searchHistoryStack.length - 1}
              onSearchHistoryBack={() => stepSearchHistory(-1)}
              onSearchHistoryForward={() => stepSearchHistory(1)}
              activeTab={studyDrawerTab}
              onTabChange={setStudyDrawerTab}
              onSelectScriptureRef={handleSelectScriptureRef}
              currentVerseReference={selectedVerseRef}
              currentVerseText={selectedVerseText}
              egwComments={currentEgwComments}
              otherWordEntries={otherWordEntries}
              searchResult={searchResult}
              searchRawQuery={submittedQuery}
              searchPage={searchPage}
              onSearchPageChange={updateSearchPage}
              searchRootFilter={searchRootFilter}
              onSearchRootFilterChange={updateSearchRootFilter}
              strongsLexicon={strongsLexicon}
              onSelectVerseFromSearch={(v) => handleSelectVerseFromSearch(v, true)}
              onOpenFullBookReader={(bookAbbrev, chapterNumber, pageRef) => {
                setPrimaryFocus('egw');
                setActiveEgwBook({
                  bookAbbrev,
                  chapterNumber,
                  pageRef,
                });
              }}
            />
          );

          const hasMobileCarousel = Boolean(activeEgwBook) || compareTranslationIds.length > 0;
          const mobileSlides = activeCards.filter((id) => id !== 'lexicon');
          const egwSlideIdx = mobileSlides.indexOf('egw');

          return (
            <>
              {/* Mobile Horizontal Swipe Carousel when EGW Book or Compare Bibles are open */}
              {hasMobileCarousel && (
                <>
                  <div
                    ref={mobileCarouselRef}
                    onScroll={(e) => {
                      const el = e.currentTarget;
                      if (el.clientWidth <= 0) return;
                      const idx = Math.round(el.scrollLeft / el.clientWidth);
                      const clamped: 0 | 1 = idx > 0 ? 1 : 0;
                      if (clamped !== mobileSlideIndex) setMobileSlideIndex(clamped);
                    }}
                    className={`flex ${activeEgwBook ? 'xl:hidden' : 'md:hidden'} w-full h-full overflow-x-auto snap-x snap-mandatory`}
                  >
                    {mobileSlides.map((slideId) => (
                      <div
                        key={`mobile-${slideId}`}
                        data-scroll-container={slideId === 'bible' || slideId === 'egw' ? slideId : undefined}
                        onScroll={slideId === 'bible' ? handleBiblePaneScroll : undefined}
                        className="w-full flex-shrink-0 snap-center h-full overflow-y-auto pb-16 relative"
                      >
                        {slideId === 'bible'
                          ? renderBibleContent()
                          : slideId === 'egw'
                          ? renderEgwContent()
                          : renderCompareBibleContent(slideId.slice(8))}
                      </div>
                    ))}
                  </div>
                  {egwSlideIdx > 0 && mobileSlideIndex === 0 && (
                    <button
                      onClick={() =>
                        mobileCarouselRef.current?.scrollTo({
                          left: mobileCarouselRef.current.clientWidth * egwSlideIdx,
                          behavior: 'smooth',
                        })
                      }
                      className="xl:hidden fixed right-0 top-1/2 -translate-y-1/2 z-30 py-6 pl-2 pr-1 text-amber-400/90 hover:text-amber-300 transition cursor-pointer"
                      title="Swipe to EGW Book"
                      aria-label="Swipe to EGW Book"
                    >
                      <svg width="10" height="80" viewBox="0 0 10 80" fill="none">
                        <path d="M1 2L8 40L1 78" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </button>
                  )}
                  {egwSlideIdx > 0 && mobileSlideIndex === 1 && (
                    <button
                      onClick={() =>
                        mobileCarouselRef.current?.scrollTo({
                          left: 0,
                          behavior: 'smooth',
                        })
                      }
                      className="xl:hidden fixed left-0 top-1/2 -translate-y-1/2 z-30 py-6 pr-2 pl-1 text-amber-400/90 hover:text-amber-300 transition cursor-pointer"
                      title="Swipe back to Bible"
                      aria-label="Swipe back to Bible"
                    >
                      <svg width="10" height="80" viewBox="0 0 10 80" fill="none">
                        <path d="M9 2L2 40L9 78" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </button>
                  )}
                </>
              )}

              {/* Desktop 1 / 2 / 3 / 4+ Card Split Screen (and Mobile when single Bible) */}
              <div
                className={`${
                  activeEgwBook
                    ? 'hidden xl:flex'
                    : compareTranslationIds.length > 0
                    ? 'hidden md:flex'
                    : 'flex'
                } w-full h-full min-h-0 overflow-x-auto overflow-y-hidden`}
              >
                {activeCards.map((cardId, idx) => {
                  const isCenterSlot =
                    activeCards.length === 1 || (activeCards.length === 3 && idx === 1) || (activeCards.length === 2 && idx === 0);
                  const nextCardId = activeCards[idx + 1];

                  const formatCardLabel = (id: CardId) =>
                    id.startsWith('compare:') ? id.slice(8).toUpperCase() : id.toUpperCase();

                  const cardClassName = (() => {
                    const borderClass =
                      activeCards.length === 1
                        ? ''
                        : idx === 0
                        ? 'border-r border-slate-800'
                        : 'border-l border-slate-800';

                    if (activeCards.length === 1) {
                      return `flex-1 min-w-0 h-full min-h-0 flex flex-col overflow-hidden transition-all duration-300`;
                    }

                    if (activeCards.length === 2) {
                      if (cardId === 'lexicon') {
                        return `hidden md:flex md:w-[380px] lg:w-auto lg:flex-1 lg:min-w-0 h-full min-h-0 ${borderClass} bg-slate-900/40 overflow-hidden flex-col`;
                      }
                      return `flex-1 min-w-0 h-full min-h-0 flex flex-col overflow-hidden ${
                        idx === 1 ? `${borderClass} bg-slate-900/40` : ''
                      }`;
                    }

                    // 3, 4, or more cards side-by-side
                    if (cardId === 'lexicon' && activeCards.length === 3) {
                      return `hidden md:flex md:w-[380px] xl:flex-1 xl:min-w-[340px] max-w-2xl flex-shrink-0 h-full min-h-0 ${borderClass} bg-slate-900/40 overflow-hidden flex-col`;
                    }

                    return `flex-1 min-w-[340px] h-full min-h-0 flex flex-col overflow-hidden ${
                      cardId !== 'bible' ? 'bg-slate-900/40' : ''
                    } ${borderClass}`;
                  })();

                  const cardElement = (
                    <section key={cardId} className={cardClassName}>
                      <div
                        data-scroll-container={cardId}
                        className={`flex-1 min-h-0 overflow-y-auto ${
                          isCenterSlot && cardId !== 'lexicon' ? 'pb-16' : ''
                        }`}
                        onScroll={cardId === 'bible' ? handleBiblePaneScroll : undefined}
                      >
                        {cardId === 'bible'
                          ? renderBibleContent()
                          : cardId === 'egw'
                          ? renderEgwContent()
                          : cardId === 'lexicon'
                          ? renderLexiconContent()
                          : renderCompareBibleContent(cardId.slice(8))}
                      </div>
                    </section>
                  );

                  return (
                    <React.Fragment key={`slot-${cardId}`}>
                      {cardElement}
                      {nextCardId && (
                        <div className="hidden md:flex items-center justify-center relative w-0 z-20 shrink-0">
                          <button
                            onClick={() => swapCards(cardId, nextCardId)}
                            className="w-10 h-10 rounded-full bg-slate-800 hover:bg-amber-500 text-amber-300 hover:text-slate-950 border border-slate-700 hover:border-amber-400 shadow-lg flex items-center justify-center transition-all cursor-pointer"
                            title={`Swap ${formatCardLabel(cardId)} and ${formatCardLabel(nextCardId)}`}
                          >
                            <ArrowRightLeft className="w-5 h-5" />
                          </button>
                        </div>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </>
          );
        })()}
      </div>

      {/* Mobile Swipeable Bottom Sheet: Scripture text stays full-width underneath; inspector slides over lower half */}
      <SwipeableBottomSheet
        isOpen={isStudyDrawerOpen}
        hideAbove={activeEgwBook ? 'xl' : 'md'}
        onClose={() => setIsStudyDrawerOpen(false)}
      >
        <StudyDrawer
          entry={selectedStrongsEntry}
          selectedWord={selectedWord}
          onClose={() => setIsStudyDrawerOpen(false)}
          onSelectRelatedStrongs={handleSelectRelatedStrongs}
          isConcordanceView={studyLayoutOrientation === 'concordance-first'}
          onToggleConcordanceView={() =>
            setStudyLayoutOrientation((prev) =>
              prev === 'concordance-first' ? 'scripture-first' : 'concordance-first'
            )
          }
          concordanceVerses={currentStrongsVerses}
          onSelectVerseFromConcordance={(v) => {
            handleSelectVerseFromSearch(v, false);
            setIsStudyDrawerOpen(false);
          }}
          canGoBack={historyIndex > 0}
          canGoForward={historyIndex < historyStack.length - 1}
          onHistoryBack={handleLexiconHistoryBack}
          onHistoryForward={handleLexiconHistoryForward}
          canGoBackEgw={egwHistoryIndex > 0}
          canGoForwardEgw={egwHistoryIndex < egwHistoryStack.length - 1}
          onEgwHistoryBack={handleEgwHistoryBack}
          onEgwHistoryForward={handleEgwHistoryForward}
          canGoBackSearch={searchHistoryIndex > 0}
          canGoForwardSearch={searchHistoryIndex < searchHistoryStack.length - 1}
          onSearchHistoryBack={() => stepSearchHistory(-1)}
          onSearchHistoryForward={() => stepSearchHistory(1)}
          activeTab={studyDrawerTab}
          onTabChange={setStudyDrawerTab}
          currentVerseReference={selectedVerseRef}
          currentVerseText={selectedVerseText}
          egwComments={currentEgwComments}
          otherWordEntries={otherWordEntries}
          directEgwChapterTarget={directEgwTarget}
          onClearDirectEgwChapterTarget={() => setDirectEgwTarget(null)}
          searchResult={searchResult}
          searchRawQuery={submittedQuery}
          searchPage={searchPage}
          onSearchPageChange={updateSearchPage}
          searchRootFilter={searchRootFilter}
          onSearchRootFilterChange={updateSearchRootFilter}
          strongsLexicon={strongsLexicon}
          onSelectVerseFromSearch={(v) => {
            handleSelectVerseFromSearch(v, false);
            setIsStudyDrawerOpen(false);
          }}
          onOpenFullBookReader={(bookAbbrev, chapterNumber, pageRef) => {
            setPrimaryFocus('egw');
            setActiveEgwBook({
              bookAbbrev,
              chapterNumber,
              pageRef,
            });
            setViewMode('egw-book');
            setIsStudyDrawerOpen(false);
          }}
          onSelectScriptureRef={(refStr) => {
            const parsed =
              parseVerseReference(refStr) || parseMultipleReferences(refStr)[0];
            if (!parsed || !activeTranslation) return;
            const bIdx = activeTranslation.books.findIndex(
              (b) => b.name.toLowerCase() === parsed.bookName.toLowerCase()
            );
            if (bIdx === -1) return;
            setCurrentBookIndex(bIdx);
            setCurrentChapter(parsed.chapter);
            setHighlightRange(
              parsed.startVerse !== undefined
                ? { start: parsed.startVerse, end: parsed.endVerse ?? parsed.startVerse }
                : undefined
            );
            setViewMode('reader');
            setPrimaryFocus('bible');
            setIsStudyDrawerOpen(false);
            if (mobileCarouselRef.current) {
              mobileCarouselRef.current.scrollTo({ left: 0, behavior: 'smooth' });
            }
            if (parsed.startVerse !== undefined) {
              scrollToVerseInVisibleBible(parsed.startVerse);
            }
          }}
        />
      </SwipeableBottomSheet>

      {/* Book & Chapter Modal Navigator */}
      <BookNavigator
        isOpen={isNavigatorOpen}
        onClose={() => setIsNavigatorOpen(false)}
        books={activeTranslation?.books || []}
        selectedBookIndex={currentBookIndex}
        selectedChapter={currentChapter}
        onSelect={(bIdx, chap) => {
          setCurrentBookIndex(bIdx);
          setCurrentChapter(chap);
          setHighlightRange(undefined);
          setViewMode('reader');
        }}
      />

      {/* Library / Reader Mode Modal */}
      <LibraryModal
        isOpen={isLibraryOpen}
        onClose={() => setIsLibraryOpen(false)}
        onSelectEgwBook={(abbrev, chapterNumber = 1) => {
          setPrimaryFocus('egw');
          setActiveEgwBook({
            bookAbbrev: abbrev,
            chapterNumber: chapterNumber,
          });
          setViewMode('egw-book');
        }}
      />

      {/* JSON Absorption Importer Modal */}
      <JsonImporterModal
        isOpen={isImporterOpen}
        onClose={() => setIsImporterOpen(false)}
        onImportSuccess={handleImportSuccess}
      />
    </div>
  );
}

export default App;
