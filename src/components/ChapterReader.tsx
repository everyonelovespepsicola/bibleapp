import React from 'react';
import { createPortal } from 'react-dom';
import { Copy, Check, AlignLeft, List, Columns2, ChevronDown, ChevronLeft, ChevronRight, X, BookOpen, Languages } from 'lucide-react';
import type { Verse, BibleTranslation } from '../types/bible';
import { findBookMeta } from '../utils/books';
import { renderFormattedText, copyRichScripture, escapeHtml } from '../utils/clipboard';
import { hasEgwCommentsForVerse } from '../utils/egwService';
import { groupVersesIntoParagraphs } from '../utils/paragraphs';
import { ChapterScrubber } from './ChapterScrubber';

const TRANSLATABLE_BIBLE_IDS = new Set(['wlc', 'tr', 'byz', 'vulgate']);

interface ChapterReaderProps {
  bookName: string;
  chapterNumber: number;
  totalChapters?: number;
  verses: Verse[];
  highlightRange?: { start?: number; end?: number };
  onPrevChapter?: () => void;
  onNextChapter?: () => void;
  onSelectChapter?: (chapter: number) => void;
  hasPrev?: boolean;
  hasNext?: boolean;
  isStudyMode?: boolean;
  onWordClick?: (word: string, strongsId: string, verseContext?: { bookName: string; chapter: number; verse: number; text: string }) => void;
  onVerseSelect?: (verse: { bookName: string; chapter: number; verse: number; text: string }) => void;
  translations?: BibleTranslation[];
  activeTranslationId?: string;
  onSwitchTranslation?: (translationId: string) => void;
  compareTranslationIds?: string[];
  onToggleCompareTranslation?: (id: string) => void;
  onClearCompareTranslations?: () => void;
  isCompareCard?: boolean;
  onCloseCompareCard?: () => void;
  onOpenBookNavigator?: () => void;
  compareTranslationId?: string | null;
  onSelectCompareTranslation?: (id: string | null) => void;
  compareVerses?: Verse[];
  canGoBack?: boolean;
  canGoForward?: boolean;
  onHistoryBack?: () => void;
  onHistoryForward?: () => void;
}

export const ChapterReader: React.FC<ChapterReaderProps> = ({
  bookName,
  chapterNumber,
  totalChapters = 1,
  verses,
  highlightRange,
  onPrevChapter,
  onNextChapter,
  onSelectChapter,
  hasPrev,
  hasNext,
  isStudyMode,
  onWordClick,
  onVerseSelect,
  translations = [],
  activeTranslationId,
  onSwitchTranslation,
  compareTranslationIds = [],
  onToggleCompareTranslation,
  onClearCompareTranslations,
  isCompareCard = false,
  onCloseCompareCard,
  onOpenBookNavigator,
  compareTranslationId,
  onSelectCompareTranslation,
  compareVerses,
  canGoBack = false,
  canGoForward = false,
  onHistoryBack,
  onHistoryForward,
}) => {
  const [copiedVerse, setCopiedVerse] = React.useState<number | null>(null);
  const [layoutMode, setLayoutMode] = React.useState<'paragraph' | 'verse'>('paragraph');
  const [isCompareMenuOpen, setIsCompareMenuOpen] = React.useState<boolean>(false);
  const [isTranslationDropdownOpen, setIsTranslationDropdownOpen] = React.useState<boolean>(false);
  const [isHeaderOutOfView, setIsHeaderOutOfView] = React.useState<boolean>(false);
  const [isLlmTranslated, setIsLlmTranslated] = React.useState<boolean>(false);
  const [llmCache, setLlmCache] = React.useState<Record<string, BibleTranslation>>({});
  const [_isLoadingLlm, setIsLoadingLlm] = React.useState<boolean>(false);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const chapterHeaderRef = React.useRef<HTMLDivElement>(null);

  const canTranslate =
    (activeTranslationId ? TRANSLATABLE_BIBLE_IDS.has(activeTranslationId) : false) ||
    (compareTranslationId ? TRANSLATABLE_BIBLE_IDS.has(compareTranslationId) : false);

  React.useEffect(() => {
    if (!isLlmTranslated || !canTranslate) return;
    const idsToLoad = [activeTranslationId, compareTranslationId].filter(
      (id): id is string => Boolean(id && TRANSLATABLE_BIBLE_IDS.has(id) && !llmCache[id])
    );
    if (idsToLoad.length === 0) return;

    let cancelled = false;
    setIsLoadingLlm(true);
    Promise.all(
      idsToLoad.map(async (id) => {
        const res = await fetch(`${import.meta.env.BASE_URL}${id}_generated_EN.json`);
        if (!res.ok) throw new Error(`Failed to load ${id}_generated_EN.json`);
        const data = await res.json();
        const books = Array.isArray(data) ? data : data.books;
        return [id, { id, name: id.toUpperCase(), abbreviation: id.toUpperCase(), books } as BibleTranslation] as const;
      })
    )
      .then((entries) => {
        if (cancelled) return;
        setLlmCache((prev) => {
          const next = { ...prev };
          for (const [id, tr] of entries) next[id] = tr;
          return next;
        });
      })
      .catch(() => {
        if (!cancelled) setIsLlmTranslated(false);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingLlm(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isLlmTranslated, canTranslate, activeTranslationId, compareTranslationId, llmCache]);

  React.useEffect(() => {
    const el = chapterHeaderRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => setIsHeaderOutOfView(!entry.isIntersecting),
      { threshold: 0 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [bookName, chapterNumber]);

  React.useEffect(() => {
    if (highlightRange?.start !== undefined) return;
    const scrollParent = containerRef.current?.closest('.overflow-y-auto') as HTMLElement | null;
    if (scrollParent && scrollParent.clientHeight > 0) {
      scrollParent.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [bookName, chapterNumber, highlightRange?.start]);

  React.useEffect(() => {
    if (highlightRange?.start === undefined) return;
    const timer = setTimeout(() => {
      const container = containerRef.current;
      const scrollParent = container?.closest('.overflow-y-auto') as HTMLElement | null;
      if (!container || !scrollParent || scrollParent.clientHeight === 0) return;
      const el = container.querySelector<HTMLElement>(`[data-verse-number="${highlightRange.start}"]`);
      if (!el) return;
      const parentRect = scrollParent.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const targetTop =
        scrollParent.scrollTop +
        (elRect.top - parentRect.top) -
        scrollParent.clientHeight / 2 +
        elRect.height / 2;
      scrollParent.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
    }, 60);
    return () => clearTimeout(timer);
  }, [highlightRange?.start, bookName, chapterNumber]);
  const compareMenuRef = React.useRef<HTMLDivElement>(null);
  const translationDropdownRef = React.useRef<HTMLDivElement>(null);
  const translationMenuListRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!isCompareMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (compareMenuRef.current && !compareMenuRef.current.contains(e.target as Node)) {
        setIsCompareMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isCompareMenuOpen]);

  React.useEffect(() => {
    if (!isTranslationDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        translationDropdownRef.current &&
        !translationDropdownRef.current.contains(target) &&
        (!translationMenuListRef.current || !translationMenuListRef.current.contains(target))
      ) {
        setIsTranslationDropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsTranslationDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isTranslationDropdownOpen]);

  const formatTranslationTitle = (t: BibleTranslation) => {
    const fallbackYear: Record<string, string> = {
      kjv: '1611',
      byz: 'Majority',
      web: '2000',
      wycliffe: '2010',
    };
    const yearSuffix = !/\(\d{4}\)$/.test(t.name) && fallbackYear[t.id] ? ` (${fallbackYear[t.id]})` : '';
    return `${t.name}${yearSuffix}`;
  };

  const compareTranslation = compareTranslationId
    ? translations.find((t) => t.id === compareTranslationId)
    : undefined;
  const activeTranslation = activeTranslationId
    ? translations.find((t) => t.id === activeTranslationId)
    : undefined;
  const isComparing = Boolean(compareTranslation && compareVerses);

  const effectiveVerses = React.useMemo(() => {
    if (!isLlmTranslated || !activeTranslationId || !TRANSLATABLE_BIBLE_IDS.has(activeTranslationId)) {
      return verses;
    }
    const llmBook = llmCache[activeTranslationId]?.books.find(
      (b) => b.name.toLowerCase() === bookName.toLowerCase()
    );
    return llmBook?.chapters[chapterNumber - 1]?.verses ?? verses;
  }, [isLlmTranslated, activeTranslationId, llmCache, bookName, chapterNumber, verses]);

  const effectiveCompareVerses = React.useMemo(() => {
    if (!isLlmTranslated || !compareTranslationId || !TRANSLATABLE_BIBLE_IDS.has(compareTranslationId)) {
      return compareVerses;
    }
    const llmBook = llmCache[compareTranslationId]?.books.find(
      (b) => b.name.toLowerCase() === bookName.toLowerCase()
    );
    return llmBook?.chapters[chapterNumber - 1]?.verses ?? compareVerses;
  }, [isLlmTranslated, compareTranslationId, llmCache, bookName, chapterNumber, compareVerses]);

  const primaryHasText = React.useMemo(
    () => effectiveVerses.some((v) => v.text && v.text.trim().length > 0),
    [effectiveVerses]
  );
  const compareHasText = React.useMemo(
    () => Boolean(effectiveCompareVerses?.some((v) => v.text && v.text.trim().length > 0)),
    [effectiveCompareVerses]
  );

  const getMissingTextMessage = (translation?: BibleTranslation) => {
    const label = translation?.abbreviation || 'This Bible version';
    const testament = findBookMeta(bookName)?.testament;
    if (testament === 'OT') {
      const hasAnyOt = translation?.books.some(
        (b) =>
          findBookMeta(b.name)?.testament === 'OT' &&
          b.chapters.some((c) => c.verses.some((v) => v.text && v.text.trim().length > 0))
      );
      return hasAnyOt
        ? `${label} does not include ${bookName}.`
        : `${label} does not have an Old Testament.`;
    }
    if (testament === 'NT') {
      const hasAnyNt = translation?.books.some(
        (b) =>
          findBookMeta(b.name)?.testament === 'NT' &&
          b.chapters.some((c) => c.verses.some((v) => v.text && v.text.trim().length > 0))
      );
      return hasAnyNt
        ? `${label} does not include ${bookName}.`
        : `${label} does not have a New Testament.`;
    }
    return `${label} does not include ${bookName}.`;
  };

  const copySingleVerse = async (verseNum: number, text: string) => {
    await copyRichScripture(
      `${bookName} ${chapterNumber}:${verseNum}`,
      [{ verse: verseNum, text }],
      undefined,
      activeTranslation?.abbreviation
    );
    setCopiedVerse(verseNum);
    setTimeout(() => setCopiedVerse(null), 2000);
  };

  const triggerVerseSelect = (v: Verse) => {
    onVerseSelect?.({
      bookName,
      chapter: chapterNumber,
      verse: v.verse,
      text: v.text,
    });
  };

  const handleLinkedVerseClick = (v: Verse) => {
    if (window.getSelection()?.toString().trim()) return;
    triggerVerseSelect(v);
  };

  const copyWholePassage = async () => {
    await copyRichScripture(
      `${bookName} Chapter ${chapterNumber}`,
      verses.map((v) => ({ verse: v.verse, text: v.text })),
      layoutMode === 'paragraph'
        ? paragraphs.map((p) => p.map((v) => ({ verse: v.verse, text: v.text })))
        : undefined,
      activeTranslation?.abbreviation
    );
  };

  const handleCopySelection = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) return;

    const selectedText = selection.toString().trim();
    if (!selectedText) return;

    const verseEls = e.currentTarget.querySelectorAll<HTMLElement>('[data-verse-number]');
    const selectedVerses: number[] = [];
    verseEls.forEach((el) => {
      if (selection.containsNode(el, true)) {
        const num = Number(el.dataset.verseNumber);
        if (!Number.isNaN(num)) selectedVerses.push(num);
      }
    });

    if (selectedVerses.length === 0) return;

    selectedVerses.sort((a, b) => a - b);
    const first = selectedVerses[0];
    const last = selectedVerses[selectedVerses.length - 1];
    const header =
      first === last
        ? `${bookName} ${chapterNumber}:${first}`
        : `${bookName} ${chapterNumber}:${first}-${last}`;

    const container = document.createElement('div');
    for (let i = 0; i < selection.rangeCount; i++) {
      container.appendChild(selection.getRangeAt(i).cloneContents());
    }
    container.querySelectorAll('[data-strongs-tag]').forEach((el) => el.remove());
    const cleanText = (container.textContent || selectedText).replace(/\s+/g, ' ').trim();

    const serializeCleanHtml = (node: Node): string => {
      if (node.nodeType === Node.TEXT_NODE) {
        return escapeHtml(node.textContent || '');
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return '';
      const el = node as HTMLElement;
      const tag = el.tagName.toLowerCase();
      const inner = Array.from(el.childNodes).map(serializeCleanHtml).join('');
      if (tag === 'i' || tag === 'em') {
        return `<i style="font-style: italic;">${inner}</i>`;
      }
      if (tag === 'sup') {
        return `<sup>${inner}</sup>`;
      }
      return inner;
    };
    const cleanHtml = serializeCleanHtml(container).replace(/\s+/g, ' ').trim();
    const versionSuffix = activeTranslation?.abbreviation
      ? ` ${activeTranslation.abbreviation}`
      : '';

    e.clipboardData.setData('text/plain', `${header} ${cleanText}${versionSuffix}`);
    e.clipboardData.setData(
      'text/html',
      `<span><b>${escapeHtml(header)}</b> ${cleanHtml}${escapeHtml(versionSuffix)}</span>`
    );
    e.preventDefault();
  };

  // Group verses into paragraphs based on isParagraphStart (with KJV fallback template)
  const paragraphs = React.useMemo(
    () => groupVersesIntoParagraphs(verses, bookName, chapterNumber, translations),
    [verses, bookName, chapterNumber, translations]
  );

  // Helper to render interactive words in Study Mode
  const renderVerseContent = (v: Verse) => {
    if (!isStudyMode || !v.strongsText) {
      return renderFormattedText(v.text);
    }

    // Parse tokens like: "beginning[H7225]" or "every[G1722][G3956]"
    const regex = /([a-zA-Z’'*\-]+)?((?:\[[HG]\d+\])+)/g;
    const elements: React.ReactNode[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    const sourceText = v.strongsText;

    while ((match = regex.exec(sourceText)) !== null) {
      const matchIndex = match.index;
      // Preceding regular text (like punctuation, spaces, or words without tags)
      if (matchIndex > lastIndex) {
        const gap = sourceText.slice(lastIndex, matchIndex);
        const normalizedGap = elements.length === 0 ? gap.replace(/^\s+/, '') : gap;
        if (normalizedGap) {
          elements.push(normalizedGap);
        }
      }

      const word = (match[1] || '').replace(/\*/g, '');
      // Skip standalone Strong's tags that have no corresponding English word (e.g., untranslated particles like [G1161])
      if (!word) {
        lastIndex = regex.lastIndex;
        continue;
      }

      const strongsIds = Array.from(match[2].matchAll(/\[([HG]\d+)\]/g), (m) => m[1]);
      const primaryId = strongsIds[0];

      elements.push(
        <button
          key={`${matchIndex}-${strongsIds.join('-')}`}
          onClick={(e) => {
            e.stopPropagation();
            onWordClick?.(word, primaryId, {
              bookName,
              chapter: chapterNumber,
              verse: v.verse,
              text: v.text,
            });
          }}
          className="inline-flex items-baseline mx-0.5 px-1 py-0.5 rounded-md hover:bg-amber-500/20 text-slate-100 hover:text-amber-300 font-serif border-b border-dashed border-amber-500/40 hover:border-amber-400 transition cursor-pointer group"
          title={`Click to inspect Strong's ${strongsIds.join(', ')} (${word})`}
        >
          <span>{word}</span>
          {strongsIds.map((id) => (
            <sup
              key={id}
              data-strongs-tag="true"
              onClick={
                strongsIds.length > 1
                  ? (e) => {
                      e.stopPropagation();
                      onWordClick?.(word, id, {
                        bookName,
                        chapter: chapterNumber,
                        verse: v.verse,
                        text: v.text,
                      });
                    }
                  : undefined
              }
              className="select-none text-[10px] font-sans font-bold text-amber-400/80 hover:text-amber-200 group-hover:text-amber-300 ml-0.5"
            >
              {id}
            </sup>
          ))}
        </button>
      );

      lastIndex = regex.lastIndex;
    }

    if (lastIndex < sourceText.length) {
      elements.push(sourceText.slice(lastIndex));
    }

    return elements;
  };

  return (
    <div
      ref={containerRef}
      onCopy={handleCopySelection}
      className={`${isComparing ? 'max-w-[1600px] px-4 sm:px-8 lg:px-12' : 'max-w-4xl lg:max-w-5xl xl:max-w-6xl px-4 sm:px-6'} mx-auto pb-6`}
    >
      {/* Compact Sticky Book/Chapter Bar on Mobile (appears only when main header scrolls out of view) */}
      {isHeaderOutOfView && (
        <div className="sm:hidden sticky top-0 z-20 bg-slate-950 -mx-4 px-4 pt-2 pb-1.5 border-b border-slate-800/80 flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-serif font-bold text-slate-100">
              {bookName} <span className="text-amber-400 font-normal">{chapterNumber}</span>
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-500/90">
              {activeTranslation?.id === 'kjv'
                ? isStudyMode
                  ? 'KJV - Lexicon'
                  : 'KJV - King James Bible (1611)'
                : isStudyMode
                ? 'Study Mode'
                : activeTranslation?.abbreviation || 'Scripture'}
            </span>
          </div>
          {onSelectChapter && (
            <ChapterScrubber
              currentChapter={chapterNumber}
              totalChapters={totalChapters}
              onSelectChapter={onSelectChapter}
              onPrevChapter={onPrevChapter}
              onNextChapter={onNextChapter}
              hasPrev={hasPrev}
              hasNext={hasNext}
            />
          )}
        </div>
      )}

      {/* Chapter Header & Controls (Sticky on Desktop, Scrolls on Mobile) */}
      <div ref={chapterHeaderRef} className="sm:sticky sm:top-0 sm:z-20 sm:bg-slate-950/90 sm:backdrop-blur-md -mx-4 px-4 sm:-mx-6 sm:px-6 pt-4 pb-2 mb-6">
        <div className="flex items-center justify-between gap-2 mb-1">
          {onSwitchTranslation && translations.length > 0 ? (
            <div className="relative" ref={translationDropdownRef}>
              <button
                type="button"
                onClick={() => setIsTranslationDropdownOpen((prev) => !prev)}
                className="flex items-center gap-1.5 text-left group cursor-pointer"
                title="Switch Bible translation for this card"
                aria-expanded={isTranslationDropdownOpen}
                aria-haspopup="listbox"
              >
                <span className="text-xs font-semibold uppercase tracking-wider text-amber-500 group-hover:text-amber-400 transition">
                  {activeTranslation?.id === 'kjv'
                    ? isStudyMode && !isCompareCard
                      ? 'KJV - Lexicon'
                      : 'KJV - King James Bible (1611)'
                    : activeTranslation
                    ? `${activeTranslation.abbreviation} — ${formatTranslationTitle(activeTranslation)}`
                    : 'Holy Scripture'}
                </span>
                <span className="w-5 h-5 rounded-full bg-slate-800/90 group-hover:bg-slate-700 border border-slate-700/80 flex items-center justify-center text-amber-400 transition shrink-0">
                  <ChevronDown className={`w-3 h-3 transition-transform ${isTranslationDropdownOpen ? 'rotate-180' : ''}`} />
                </span>
              </button>

              {isTranslationDropdownOpen && typeof document !== 'undefined' && (() => {
                const rect = translationDropdownRef.current?.getBoundingClientRect();
                const style: React.CSSProperties = rect
                  ? {
                      position: 'fixed',
                      top: `${rect.bottom + 6}px`,
                      left: `${Math.max(8, Math.min(rect.left, window.innerWidth - 280))}px`,
                      maxHeight: `${Math.max(180, Math.min(380, window.innerHeight - rect.bottom - 16))}px`,
                    }
                  : {};
                return createPortal(
                  <div
                    ref={translationMenuListRef}
                    style={style}
                    role="listbox"
                    aria-label="Available Translations"
                    className="fixed w-68 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl py-2 z-50 overflow-y-auto"
                  >
                    <div className="px-3 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      Available Translations
                    </div>
                    {translations.map((t) => {
                      const isCurrent = activeTranslationId === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          role="option"
                          aria-selected={isCurrent}
                          onClick={() => {
                            setIsTranslationDropdownOpen(false);
                            onSwitchTranslation(t.id);
                          }}
                          className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between cursor-pointer hover:bg-slate-800 transition ${
                            isCurrent ? 'bg-amber-500/15 text-amber-300 font-semibold' : 'text-slate-300'
                          }`}
                        >
                          <div className="truncate pr-2">
                            <span className="font-bold mr-1.5">{t.abbreviation}:</span>
                            <span>{formatTranslationTitle(t)}</span>
                          </div>
                          {isCurrent && <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>,
                  document.body
                );
              })()}
            </div>
          ) : (
            <span className="text-xs font-semibold uppercase tracking-wider text-amber-500">
              {activeTranslation?.id === 'kjv'
                ? isStudyMode
                  ? 'KJV - Lexicon'
                  : 'KJV - King James Bible (1611)'
                : isCompareCard && activeTranslation
                ? `${activeTranslation.abbreviation} — ${activeTranslation.name}`
                : isStudyMode
                ? 'Interlinear Study Mode'
                : activeTranslation
                ? `${activeTranslation.abbreviation} - ${activeTranslation.name}`
                : 'Holy Scripture'}
            </span>
          )}
          {isCompareCard && onCloseCompareCard && (
            <button
              type="button"
              onClick={onCloseCompareCard}
              className="sm:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 border border-slate-800 transition cursor-pointer"
              title={`Close ${activeTranslation?.abbreviation || 'compare'} card`}
              aria-label={`Close ${activeTranslation?.abbreviation || 'compare'} card`}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
        <div className="shrink-0 flex items-center gap-2.5">
          <h1 className="text-3xl sm:text-4xl font-serif font-bold text-slate-100 tracking-tight whitespace-nowrap">
            {bookName} <span className="text-amber-400 font-normal">{chapterNumber}</span>
          </h1>
          {onOpenBookNavigator && (
            <button
              type="button"
              onClick={onOpenBookNavigator}
              className="flex items-center justify-center p-2 rounded-full bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 border border-slate-700/60 transition cursor-pointer shrink-0"
              title="Browse Bible books & chapters"
              aria-label="Browse Bible books & chapters"
            >
              <BookOpen className="w-4 h-4 text-amber-400" />
            </button>
          )}
        </div>

        {/* Controls Row: Single line on mobile, spread on desktop */}
          <div className="flex items-center gap-1.5 sm:contents overflow-x-auto no-scrollbar">
          {/* Bible Tab Back / Forward + Center Compare Button & Dropdown */}
          {((onHistoryBack || onHistoryForward) || (!isCompareCard && translations.length > 1 && (onToggleCompareTranslation || onSelectCompareTranslation))) && (
            <div className="flex items-center gap-1.5 shrink-0">
            {(onHistoryBack || onHistoryForward) && (
              <div className="flex items-center bg-slate-800/80 border border-slate-700/60 rounded-full p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={onHistoryBack}
                  disabled={!canGoBack}
                  className={`p-1.5 rounded-full transition ${
                    canGoBack
                      ? 'text-amber-300 hover:bg-slate-700/80 cursor-pointer active:scale-95'
                      : 'text-slate-600 cursor-not-allowed'
                  }`}
                  title="Previous Bible passage (Back)"
                  aria-label="Previous Bible passage (Back)"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onHistoryForward}
                  disabled={!canGoForward}
                  className={`p-1.5 rounded-full transition ${
                    canGoForward
                      ? 'text-amber-300 hover:bg-slate-700/80 cursor-pointer active:scale-95'
                      : 'text-slate-600 cursor-not-allowed'
                  }`}
                  title="Next Bible passage (Forward)"
                  aria-label="Next Bible passage (Forward)"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {!isCompareCard && translations.length > 1 && (onToggleCompareTranslation || onSelectCompareTranslation) && (
            <div className="relative shrink-0" ref={compareMenuRef}>
              <button
                onClick={() => setIsCompareMenuOpen((prev) => !prev)}
                className={`flex items-center space-x-1 sm:space-x-1.5 px-2.5 sm:px-3 py-1.5 rounded-full border text-[11px] sm:text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                compareTranslationIds.length > 0 || isComparing
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                  : 'bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 border-slate-700/60'
              }`}
              title="Spawn side-by-side Bible comparison cards"
            >
              <Columns2 className="w-3.5 h-3.5 text-amber-400" />
              {(compareTranslationIds.length > 0 || isComparing) && (
                <span>
                  {compareTranslationIds.length > 0
                    ? compareTranslationIds.length
                    : compareTranslation?.abbreviation}
                </span>
              )}
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isCompareMenuOpen ? 'rotate-180' : ''}`} />
            </button>

            {isCompareMenuOpen && (
              <div className="absolute left-1/2 -translate-x-1/2 mt-2 w-72 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl z-50 py-2">
                <div className="px-3 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
                  <span>Compare With</span>
                  {(compareTranslationIds.length > 0 || isComparing) && (
                    <button
                      onClick={() => {
                        if (onClearCompareTranslations) {
                          onClearCompareTranslations();
                        } else if (onSelectCompareTranslation) {
                          onSelectCompareTranslation(null);
                        }
                        setIsCompareMenuOpen(false);
                      }}
                      className="text-amber-400 hover:text-amber-300 flex items-center gap-1 normal-case font-medium cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>
                <div className="max-h-72 overflow-y-auto">
                  {translations
                    .filter((t) => t.id !== activeTranslationId)
                    .map((t) => {
                      const isSelected = onToggleCompareTranslation
                        ? compareTranslationIds.includes(t.id)
                        : compareTranslationId === t.id;
                      return (
                        <button
                          key={t.id}
                          onClick={() => {
                            if (onToggleCompareTranslation) {
                              onToggleCompareTranslation(t.id);
                              setIsCompareMenuOpen(false);
                            } else if (onSelectCompareTranslation) {
                              onSelectCompareTranslation(isSelected ? null : t.id);
                              setIsCompareMenuOpen(false);
                            }
                          }}
                          className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between cursor-pointer hover:bg-slate-800 ${
                            isSelected ? 'bg-amber-500/10 text-amber-300 font-semibold' : 'text-slate-300'
                          }`}
                        >
                          <div className="truncate pr-2">
                            <span className="font-bold mr-1.5">{t.abbreviation}:</span>
                            <span>{formatTranslationTitle(t)}</span>
                          </div>
                          {isSelected && <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                        </button>
                      );
                    })}
                </div>
              </div>
            )}
          </div>
            )}
          {/* {canTranslate && (
            <button
              onClick={() => setIsLlmTranslated((prev) => !prev)}
              disabled={isLoadingLlm}
              className={`flex items-center space-x-1 sm:space-x-1.5 px-2 sm:px-3 py-1.5 rounded-xl border text-[11px] sm:text-xs font-medium transition cursor-pointer whitespace-nowrap shrink-0 ${
                isLlmTranslated
                  ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-sm'
                  : 'bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 border-slate-700/60'
              }`}
              title="Toggle LLM English translation"
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{isLoadingLlm ? 'Loading...' : isLlmTranslated ? 'Original' : 'Translate'}</span>
            </button>
          )} */}
          </div>
        )}

        <div className="flex items-center space-x-1.5 sm:space-x-2 shrink-0">
          {/* Paragraph vs Verse View Toggle */}
          <div className="flex bg-slate-800/90 p-0.5 rounded-full border border-slate-700/80 text-[11px] sm:text-xs">
            <button
              onClick={() => setLayoutMode('paragraph')}
              className={`flex items-center space-x-1 sm:space-x-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full transition font-medium whitespace-nowrap ${
                layoutMode === 'paragraph'
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Paragraph narrative view"
            >
              <AlignLeft className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setLayoutMode('verse')}
              className={`flex items-center space-x-1 sm:space-x-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full transition font-medium whitespace-nowrap ${
                layoutMode === 'verse'
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Verse-by-verse list view"
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            onClick={copyWholePassage}
            className="flex items-center justify-center p-2 bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 rounded-full transition border border-slate-700/60 shrink-0 cursor-pointer"
            title="Copy Chapter for PowerPoint/Word"
          >
            <Copy className="w-3.5 h-3.5 text-amber-400" />
          </button>

          {isCompareCard && onCloseCompareCard && (
            <button
              type="button"
              onClick={onCloseCompareCard}
              className="hidden sm:inline-flex items-center justify-center p-1.5 sm:p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 text-slate-400 hover:text-slate-100 border border-slate-700/60 transition cursor-pointer shrink-0"
              title={`Close ${activeTranslation?.abbreviation || 'compare'} card`}
              aria-label={`Close ${activeTranslation?.abbreviation || 'compare'} card`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        </div>
        </div>
        {isLlmTranslated && canTranslate && (
          <div className="mb-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-transparent border border-amber-500/30 text-[11px] font-medium text-amber-300">
            <Languages className="w-3 h-3" />
            <span>This chapter was transcribed/translated by LLM (Gemini Flash)</span>
          </div>
        )}
        {onSelectChapter ? (
          <ChapterScrubber
            currentChapter={chapterNumber}
            totalChapters={totalChapters}
            onSelectChapter={onSelectChapter}
            onPrevChapter={onPrevChapter}
            onNextChapter={onNextChapter}
            hasPrev={hasPrev}
            hasNext={hasNext}
          />
        ) : (
          <div className="border-b border-slate-800" />
        )}
      </div>

      {/* Render: Side-by-Side Comparison Mode */}
      {isComparing ? (
        <div className="space-y-4 font-serif text-[1.15rem] sm:text-[1.25rem] leading-8 text-slate-100">
          {/* Column Headers (Desktop) */}
          <div className="hidden md:grid md:grid-cols-2 gap-6 px-3 pb-2 border-b border-slate-800/80 text-xs font-sans font-bold uppercase tracking-wider text-amber-400">
            <div>{activeTranslation?.abbreviation || 'Primary'} — {activeTranslation?.name}</div>
            <div>{compareTranslation?.abbreviation} — {compareTranslation?.name}</div>
          </div>

          {!primaryHasText || !compareHasText ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Left Column */}
              <div className="md:border-r md:border-slate-800/80 md:pr-5 space-y-4">
                {primaryHasText ? (
                  verses.map((v) => {
                    const isHighlighted =
                      highlightRange?.start !== undefined &&
                      v.verse >= highlightRange.start &&
                      v.verse <= (highlightRange.end ?? highlightRange.start);
                    const hasEgw = hasEgwCommentsForVerse(`${bookName} ${chapterNumber}:${v.verse}`);
                    return (
                    <div
                      key={v.verse}
                      id={`verse-${v.verse}`}
                      data-verse-number={v.verse}
                      onClick={hasEgw && onVerseSelect ? () => handleLinkedVerseClick(v) : undefined}
                      className={`flex items-baseline gap-3 p-3 rounded-xl transition ${
                        hasEgw ? 'cursor-pointer ' : ''
                      }${
                        isHighlighted
                          ? 'bg-amber-500/15 text-amber-200 ring-1 ring-amber-400/40'
                          : hasEgw
                          ? 'hover:bg-slate-800/40'
                          : ''
                      }`}
                    >
                      <span
                        onClick={
                          hasEgw && onVerseSelect
                            ? (e) => {
                                e.stopPropagation();
                                triggerVerseSelect(v);
                              }
                            : undefined
                        }
                        className={`text-xs sm:text-sm font-sans font-bold w-7 text-right flex-shrink-0 ${
                          hasEgw
                            ? 'text-amber-400/80 hover:text-amber-300 cursor-pointer'
                            : 'text-slate-100'
                        }`}
                        title={
                          hasEgw
                            ? `View Ellen G. White Notes & Comments for ${bookName} ${chapterNumber}:${v.verse}`
                            : undefined
                        }
                      >
                        {v.verse}
                      </span>{' '}
                      <div className="flex-1 selection:bg-amber-400 selection:text-slate-950">
                        {renderVerseContent(v)}
                      </div>
                    </div>
                    );
                  })
                ) : (
                  <div className="flex flex-col items-center justify-center p-10 text-center rounded-2xl bg-slate-900/50 border border-slate-800/80 font-sans">
                    <BookOpen className="w-8 h-8 text-slate-600 mb-3" />
                    <p className="text-slate-300 text-sm font-medium">
                      {getMissingTextMessage(activeTranslation)}
                    </p>
                  </div>
                )}
              </div>

              {/* Right Column */}
              <div className="space-y-4">
                {compareHasText ? (
                  (compareVerses || []).map((cv) => {
                    const hasEgw = hasEgwCommentsForVerse(`${bookName} ${chapterNumber}:${cv.verse}`);
                    return (
                    <div
                      key={cv.verse}
                      className={`flex items-baseline gap-3 p-3 rounded-xl transition ${
                        hasEgw ? 'hover:bg-slate-800/40' : ''
                      }`}
                    >
                      <span
                        className={`text-xs sm:text-sm font-sans font-bold w-7 text-right flex-shrink-0 ${
                          hasEgw ? 'text-amber-400/80' : 'text-slate-100'
                        }`}
                      >
                        {cv.verse}
                      </span>{' '}
                      <div className="flex-1 text-slate-200 selection:bg-amber-400 selection:text-slate-950">
                        {renderFormattedText(cv.text)}
                      </div>
                    </div>
                    );
                  })
                ) : (
                  <div className="flex flex-col items-center justify-center p-10 text-center rounded-2xl bg-slate-900/50 border border-slate-800/80 font-sans">
                    <BookOpen className="w-8 h-8 text-slate-600 mb-3" />
                    <p className="text-slate-300 text-sm font-medium">
                      {getMissingTextMessage(compareTranslation)}
                    </p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            verses.map((v) => {
              const isHighlighted =
                highlightRange?.start !== undefined &&
                v.verse >= highlightRange.start &&
                v.verse <= (highlightRange.end ?? highlightRange.start);
              const hasEgw = hasEgwCommentsForVerse(`${bookName} ${chapterNumber}:${v.verse}`);
              const comparedVerse = compareVerses?.find((cv) => cv.verse === v.verse);

              return (
                <div
                  key={v.verse}
                  id={`verse-${v.verse}`}
                  data-verse-number={v.verse}
                  onClick={hasEgw && onVerseSelect ? () => handleLinkedVerseClick(v) : undefined}
                  className={`group grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 p-3 rounded-xl transition duration-150 relative ${
                    hasEgw ? 'cursor-pointer ' : ''
                  }${
                    isHighlighted
                      ? 'bg-amber-500/15 border-l-4 border-amber-400 shadow-sm'
                      : hasEgw
                      ? 'hover:bg-slate-800/40'
                      : ''
                  }`}
                >
                  {/* Left Column: Active Translation */}
                  <div className="flex items-baseline gap-3 md:border-r md:border-slate-800/80 md:pr-5">
                    <span
                      onClick={
                        hasEgw && onVerseSelect
                          ? (e) => {
                              e.stopPropagation();
                              triggerVerseSelect(v);
                            }
                          : undefined
                      }
                      className={`text-xs sm:text-sm font-sans font-bold w-7 text-right flex-shrink-0 ${
                        hasEgw
                          ? 'text-amber-400/80 hover:text-amber-300 cursor-pointer'
                          : 'text-slate-100'
                      }`}
                      title={
                        hasEgw
                          ? `View Ellen G. White Notes & Comments for ${bookName} ${chapterNumber}:${v.verse}`
                          : undefined
                      }
                    >
                      {v.verse}
                    </span>{' '}
                    <div className="flex-1 selection:bg-amber-400 selection:text-slate-950">
                      {renderVerseContent(v)}
                    </div>
                  </div>

                  {/* Right Column: Compared Translation */}
                  <div className="flex items-baseline gap-3 pt-2 md:pt-0 border-t border-slate-800/60 md:border-t-0">
                    <span className="md:hidden text-[10px] font-sans font-bold uppercase tracking-wider text-amber-400/80 w-10 text-right flex-shrink-0">
                      {compareTranslation?.abbreviation}
                    </span>
                    <div className="flex-1 text-slate-200 selection:bg-amber-400 selection:text-slate-950">
                      {comparedVerse && comparedVerse.text.trim().length > 0 ? renderFormattedText(comparedVerse.text) : (
                        <span className="text-slate-500 italic text-sm">—</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : !primaryHasText ? (
        <div className="flex flex-col items-center justify-center p-12 text-center rounded-2xl bg-slate-900/50 border border-slate-800/80 my-6">
          <BookOpen className="w-9 h-9 text-slate-600 mb-3" />
          <p className="text-slate-300 text-base font-medium">
            {getMissingTextMessage(activeTranslation)}
          </p>
        </div>
      ) : layoutMode === 'paragraph' ? (
        <div className="space-y-7 font-serif text-[1.28rem] sm:text-[1.38rem] leading-[2.3] text-slate-100">
          {paragraphs.map((para, pIdx) => (
            <p key={pIdx} className="indent-6 sm:indent-10 text-justify">
              {para.map((v) => {
                const isHighlighted =
                  highlightRange?.start !== undefined &&
                  v.verse >= highlightRange.start &&
                  v.verse <= (highlightRange.end ?? highlightRange.start);
                const hasEgw = hasEgwCommentsForVerse(`${bookName} ${chapterNumber}:${v.verse}`);

                return (
                  <span
                    key={v.verse}
                    id={`verse-${v.verse}`}
                    data-verse-number={v.verse}
                    onClick={() => {
                      if (hasEgw && onVerseSelect) {
                        handleLinkedVerseClick(v);
                        return;
                      }
                      if (window.getSelection()?.toString().trim()) return;
                      copySingleVerse(v.verse, v.text);
                    }}
                    className={`inline group transition rounded px-1 py-0.5 ${
                      hasEgw ? 'cursor-pointer ' : ''
                    }${
                      isHighlighted
                        ? 'bg-amber-500/20 text-amber-200 font-medium ring-1 ring-amber-400/40'
                        : hasEgw
                        ? 'hover:bg-slate-800/70'
                        : ''
                    }`}
                    title={
                      hasEgw
                        ? `View Ellen G. White Notes & Comments for ${bookName} ${chapterNumber}:${v.verse}`
                        : undefined
                    }
                  >
                    <sup
                      onClick={
                        hasEgw && onVerseSelect
                          ? (e) => {
                              e.stopPropagation();
                              triggerVerseSelect(v);
                            }
                          : undefined
                      }
                      className={`text-xs sm:text-sm font-sans font-bold mr-1 selection:bg-amber-400 selection:text-slate-950 ${
                        hasEgw
                          ? 'px-1 py-0.5 -mx-0.5 rounded text-amber-400/80 hover:text-amber-300 cursor-pointer'
                          : 'text-slate-100'
                      }`}
                      title={
                        hasEgw
                          ? `View Ellen G. White Notes & Comments for ${bookName} ${chapterNumber}:${v.verse}`
                          : undefined
                      }
                    >
                      {v.verse}
                    </sup>{' '}
                    <span>{renderVerseContent(v)} </span>
                  </span>
                );
              })}
            </p>
          ))}
        </div>
      ) : (
        /* Render: Verse-by-Verse Mode */
        <div className="space-y-4 font-serif text-[1.25rem] sm:text-[1.35rem] leading-relaxed text-slate-100">
          {verses.map((v) => {
            const isHighlighted =
              highlightRange?.start !== undefined &&
              v.verse >= highlightRange.start &&
              v.verse <= (highlightRange.end ?? highlightRange.start);
            const hasEgw = hasEgwCommentsForVerse(`${bookName} ${chapterNumber}:${v.verse}`);

            return (
              <div
                key={v.verse}
                id={`verse-${v.verse}`}
                data-verse-number={v.verse}
                onClick={hasEgw && onVerseSelect ? () => handleLinkedVerseClick(v) : undefined}
                className={`group flex items-baseline gap-3 p-3 rounded-xl transition duration-150 relative ${
                  hasEgw ? 'cursor-pointer ' : ''
                }${
                  isHighlighted
                    ? 'bg-amber-500/15 border-l-4 border-amber-400 shadow-sm'
                    : hasEgw
                    ? 'hover:bg-slate-800/40'
                    : ''
                }`}
              >
                <span
                  onClick={
                    hasEgw && onVerseSelect
                      ? (e) => {
                          e.stopPropagation();
                          triggerVerseSelect(v);
                        }
                      : undefined
                  }
                  className={`text-xs sm:text-sm font-sans font-bold w-7 text-right flex-shrink-0 selection:bg-amber-400 selection:text-slate-950 ${
                    hasEgw
                      ? 'text-amber-400/80 hover:text-amber-300 cursor-pointer'
                      : 'text-slate-100'
                  }`}
                  title={
                    hasEgw
                      ? `View Ellen G. White Notes & Comments for ${bookName} ${chapterNumber}:${v.verse}`
                      : undefined
                  }
                >
                  {v.verse}
                </span>{' '}
                <div className="flex-1 text-slate-100 text-[1.25rem] sm:text-[1.35rem] leading-9 font-serif selection:bg-amber-400 selection:text-slate-950">
                  {renderVerseContent(v)}
                </div>

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    copySingleVerse(v.verse, v.text);
                  }}
                  className="opacity-0 group-hover:opacity-100 transition p-1.5 text-slate-400 hover:text-amber-400 rounded-lg hover:bg-slate-800 absolute right-2 top-2"
                  title="Copy verse (PowerPoint/Word rich text)"
                >
                  {copiedVerse === v.verse ? (
                    <Check className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Navigation bottom */}
      <div className="flex items-center justify-between border-t border-slate-800 mt-12 pt-6">
        <button
          disabled={!hasPrev}
          onClick={onPrevChapter}
          className={`px-4 py-2 text-sm rounded-xl border border-slate-800 font-medium transition ${
            hasPrev
              ? 'text-slate-200 hover:bg-slate-800 hover:border-slate-700 cursor-pointer'
              : 'text-slate-600 opacity-40 cursor-not-allowed'
          }`}
        >
          ← Previous Chapter
        </button>

        <span className="text-xs text-slate-500 font-sans">
          {bookName} {chapterNumber} • {paragraphs.length} paragraphs • {verses.length} verses
        </span>

        <button
          disabled={!hasNext}
          onClick={onNextChapter}
          className={`px-4 py-2 text-sm rounded-xl border border-slate-800 font-medium transition ${
            hasNext
              ? 'text-slate-200 hover:bg-slate-800 hover:border-slate-700 cursor-pointer'
              : 'text-slate-600 opacity-40 cursor-not-allowed'
          }`}
        >
          Next Chapter →
        </button>
      </div>
    </div>
  );
};
