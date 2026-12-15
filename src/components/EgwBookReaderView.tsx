import React, { useState, useEffect, useRef } from 'react';
import type { EgwChapterData } from '../types/egw';
import { getEgwChapter, getEgwChapterAsync, loadEgwBook } from '../utils/egwService';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Bookmark,
  Library,
  Search,
  Copy,
  Check,
  X,
} from 'lucide-react';
import egwBookMetaRaw from '../utils/egwBookMeta.json';
import { ChapterScrubber } from './ChapterScrubber';

import { renderFormattedText, escapeHtml } from '../utils/clipboard';

const SCRIPTURE_REF_REGEX = /\b((?:[1-3]\s+)?(?:Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|Samuel|Kings|Chronicles|Ezra|Nehemiah|Esther|Job|Psalms?|Proverbs|Ecclesiastes|Song of Solomon|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Matthew|Mark|Luke|John|Acts|Romans|Corinthians|Galatians|Ephesians|Philippians|Colossians|Thessalonians|Timothy|Titus|Philemon|Hebrews|James|Peter|Jude|Revelation)\s+\d+(?::\d+(?:[-–]\d+)?(?:\s*,\s*\d+(?:[-–]\d+)?)*)?)/gi;

function renderEgwTextWithScriptures(
  text: string,
  highlightQuery?: string,
  onSelectScriptureRef?: (refString: string) => void
): React.ReactNode {
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  SCRIPTURE_REF_REGEX.lastIndex = 0;

  while ((match = SCRIPTURE_REF_REGEX.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(
        <React.Fragment key={`t-${lastIndex}`}>
          {renderFormattedText(text.slice(lastIndex, match.index), highlightQuery)}
        </React.Fragment>
      );
    }
    const refText = match[0];
    parts.push(
      onSelectScriptureRef ? (
        <button
          key={`s-${match.index}`}
          type="button"
          onClick={() => onSelectScriptureRef(refText)}
          className="text-yellow-400 hover:text-amber-300 underline decoration-yellow-500/40 hover:decoration-amber-300 underline-offset-2 cursor-pointer transition font-medium"
          title={`Open ${refText} in Bible`}
        >
          {refText}
        </button>
      ) : (
        <span key={`s-${match.index}`} className="text-yellow-400">
          {refText}
        </span>
      )
    );
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    parts.push(
      <React.Fragment key={`t-${lastIndex}`}>
        {renderFormattedText(text.slice(lastIndex), highlightQuery)}
      </React.Fragment>
    );
  }

  return parts.length > 0 ? parts : renderFormattedText(text, highlightQuery);
}

interface EgwBookReaderViewProps {
  bookAbbrev: string;
  initialChapterNumber?: number;
  initialPageRef?: string;
  highlightQuery?: string;
  onBackToBible: () => void;
  onOpenLibrary: () => void;
  onSelectScriptureRef?: (refString: string) => void;
}

export const EgwBookReaderView: React.FC<EgwBookReaderViewProps> = ({
  bookAbbrev,
  initialChapterNumber = 1,
  initialPageRef,
  highlightQuery,
  onBackToBible,
  onOpenLibrary,
  onSelectScriptureRef,
}) => {
  const [currentChapterNum, setCurrentChapterNum] = useState<number>(initialChapterNumber);
  const [activePageRef, setActivePageRef] = useState<string | undefined>(initialPageRef);
  const [chapterData, setChapterData] = useState<EgwChapterData | null>(null);
  const [chapters, setChapters] = useState<Array<{ number: number; title: string }>>([]);
  const [isChapterPickerOpen, setIsChapterPickerOpen] = useState<boolean>(false);
  const [chapterSearch, setChapterSearch] = useState<string>('');
  const pickerRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [scrollTarget, setScrollTarget] = useState<'top' | 'bottom' | null>(null);

  const meta = (egwBookMetaRaw as any)[bookAbbrev.toLowerCase()];
  const displayTitle = meta?.title || bookAbbrev.toUpperCase();

  // Sync internal chapter & pageRef whenever incoming props change (e.g., opening a new book or comment)
  useEffect(() => {
    setCurrentChapterNum(initialChapterNumber);
    setActivePageRef(initialPageRef);
    setScrollTarget(null);
    setIsChapterPickerOpen(false);
    setChapterSearch('');
  }, [bookAbbrev, initialChapterNumber, initialPageRef]);

  // Load full chapter list for quick chapter lookup
  useEffect(() => {
    let active = true;
    setChapters([]);
    loadEgwBook(bookAbbrev).then((book) => {
      if (active && book && Array.isArray(book.chapters)) {
        const mapped: Array<{ number: number; title: string; hasParas: boolean }> = book.chapters
          .filter((c: { paragraphs?: unknown[] }) => !Array.isArray(c.paragraphs) || c.paragraphs.length > 0)
          .map((c: { chapterNumber?: number; number?: number; chapterTitle?: string; title?: string; paragraphs?: unknown[] }, idx: number) => ({
            number: c.chapterNumber ?? c.number ?? idx + 1,
            title: c.chapterTitle ?? c.title ?? `Chapter ${idx + 1}`,
            hasParas: Array.isArray(c.paragraphs) ? c.paragraphs.length > 0 : true,
          }));
        setChapters(mapped.map(({ number, title }) => ({ number, title })));

        if (!initialPageRef && initialChapterNumber === 1) {
          const ch1 =
            mapped.find((c) => /^chapter\s+1\b/i.test(c.title)) ||
            mapped.find((c) => c.hasParas && !/^(preface|foreword|introduction)/i.test(c.title));
          if (ch1 && ch1.number !== 1) {
            setCurrentChapterNum(ch1.number);
          }
        }
      }
    });
    return () => {
      active = false;
    };
  }, [bookAbbrev]);

  // Close chapter picker when clicking outside
  useEffect(() => {
    if (!isChapterPickerOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setIsChapterPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isChapterPickerOpen]);

  // Load chapter data whenever bookAbbrev, currentChapterNum, or activePageRef changes
  useEffect(() => {
    setIsLoading(true);
    let mounted = true;

    // 1. Immediate sync lookup
    const syncData = getEgwChapter(bookAbbrev, currentChapterNum, activePageRef);
    if (syncData) {
      setChapterData(syncData);
      setIsLoading(false);
    } else {
      setChapterData(null);
    }

    // 2. Full async fetch
    getEgwChapterAsync(bookAbbrev, currentChapterNum, activePageRef).then((data) => {
      if (!mounted) return;
      setChapterData(data || null);
      setIsLoading(false);
    });

    return () => {
      mounted = false;
    };
  }, [bookAbbrev, currentChapterNum, activePageRef]);

  // Handle scroll position after content renders
  useEffect(() => {
    if (isLoading || !chapterData) return;

    if (activePageRef) {
      // Smooth scroll to quoted paragraph within THIS visible EgwBookReaderView instance
      const timer = setTimeout(() => {
        const escaped = activePageRef.replace(/"/g, '\\"');
        const el = containerRef.current?.querySelector<HTMLElement>(
          `[data-egw-page-ref="${escaped}"]`
        );
        if (el && el.offsetParent !== null) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 120);
      return () => clearTimeout(timer);
    }

    const scrollParent =
      (egwHeaderRef.current?.closest('.overflow-y-auto') as HTMLElement | null) ||
      document.querySelector('main');
    if (scrollTarget === 'bottom') {
      const timer = setTimeout(() => {
        if (scrollParent) {
          scrollParent.scrollTo({ top: scrollParent.scrollHeight, behavior: 'smooth' });
        } else {
          window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
        }
        setScrollTarget(null);
      }, 50);
      return () => clearTimeout(timer);
    } else if (scrollTarget === 'top') {
      const timer = setTimeout(() => {
        if (scrollParent) {
          scrollParent.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        setScrollTarget(null);
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [currentChapterNum, isLoading, scrollTarget, activePageRef, chapterData]);

  const [isHeaderOutOfView, setIsHeaderOutOfView] = useState<boolean>(false);
  const [copiedAll, setCopiedAll] = useState<boolean>(false);
  const egwHeaderRef = useRef<HTMLDivElement>(null);

  const handleCopyAll = async () => {
    if (!chapterData) return;
    const headerLine = `${chapterData.bookTitle} — ${chapterData.chapterTitle}`;
    const plainParagraphs = chapterData.paragraphs
      .map((p) => {
        const clean = p.text.replace(/\*([^*]+)\*/g, '$1');
        return p.pageRef ? `${clean} {${p.pageRef}}` : clean;
      })
      .join('\n\n');
    const plain = `${headerLine}\n\n${plainParagraphs}`;

    const htmlParagraphs = chapterData.paragraphs
      .map((p) => {
        const bodyHtml = escapeHtml(p.text).replace(/\*([^*]+)\*/g, '<i>$1</i>');
        const refHtml = p.pageRef
          ? ` <span style="font-size: 10pt; color: #b45309; font-weight: bold;">{${escapeHtml(p.pageRef)}}</span>`
          : '';
        return `<p style="margin-bottom: 10pt;">${bodyHtml}${refHtml}</p>`;
      })
      .join('');
    const html = `<div style="font-family: Georgia, 'Times New Roman', serif; font-size: 16pt; color: #1e293b; line-height: 1.6;"><p style="margin-bottom: 10pt;"><b style="color: #b45309;">${escapeHtml(headerLine)}</b></p>${htmlParagraphs}</div>`;

    try {
      if (navigator.clipboard && window.ClipboardItem) {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': new Blob([html], { type: 'text/html' }),
            'text/plain': new Blob([plain], { type: 'text/plain' }),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(plain);
      }
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 1800);
    } catch {
      await navigator.clipboard.writeText(plain);
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 1800);
    }
  };

  useEffect(() => {
    const el = egwHeaderRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => setIsHeaderOutOfView(!entry.isIntersecting),
      { threshold: 0 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [bookAbbrev, currentChapterNum]);

  return (
    <div ref={containerRef} className="max-w-4xl lg:max-w-5xl xl:max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Compact Sticky Strip (appears on both mobile & desktop when main header scrolls out) */}
      {isHeaderOutOfView && (() => {
        const idx = chapters.findIndex((c) => c.number === currentChapterNum);
        const currentPos = idx >= 0 ? idx + 1 : 1;
        const prevCh = idx > 0 ? chapters[idx - 1] : undefined;
        const nextCh = idx >= 0 && idx < chapters.length - 1 ? chapters[idx + 1] : undefined;
        return (
          <div className="sticky top-0 z-20 bg-slate-950 sm:bg-slate-950/95 sm:backdrop-blur-md -mx-4 sm:-mx-6 px-4 sm:px-6 pt-2 pb-1.5 border-b border-slate-800/80 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-serif font-bold text-slate-100 truncate">
                {bookAbbrev.toUpperCase()}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-semibold text-amber-400">
                  Ch. {currentChapterNum}
                </span>
                <button
                  onClick={onBackToBible}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition cursor-pointer"
                  title="Close EGW book"
                  aria-label="Close EGW book"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            {chapters.length > 1 && (
              <ChapterScrubber
                currentChapter={currentPos}
                totalChapters={chapters.length}
                onSelectChapter={(pos) => {
                  const target = chapters[pos - 1];
                  if (target) {
                    setScrollTarget('top');
                    setCurrentChapterNum(target.number);
                    setActivePageRef(undefined);
                    setIsChapterPickerOpen(false);
                  }
                }}
                onPrevChapter={() => {
                  if (prevCh) {
                    setScrollTarget('top');
                    setCurrentChapterNum(prevCh.number);
                    setActivePageRef(undefined);
                    setIsChapterPickerOpen(false);
                  }
                }}
                onNextChapter={() => {
                  if (nextCh) {
                    setScrollTarget('top');
                    setCurrentChapterNum(nextCh.number);
                    setActivePageRef(undefined);
                    setIsChapterPickerOpen(false);
                  }
                }}
                hasPrev={!!prevCh}
                hasNext={!!nextCh}
              />
            )}
          </div>
        );
      })()}

      {/* Chapter Header & Controls */}
      <div ref={egwHeaderRef} className="sm:sticky sm:top-0 sm:z-20 sm:bg-slate-950/90 sm:backdrop-blur-md -mx-4 px-4 sm:-mx-6 sm:px-6 pt-1 pb-2">
        <div className="flex flex-col gap-2.5 pb-3">
          <h1 className="text-2xl sm:text-3xl font-serif font-bold text-slate-100 tracking-tight leading-tight">
            {chapterData?.chapterTitle || displayTitle}{' '}
            {(!chapterData?.chapterTitle || chapterData.chapterTitle === displayTitle) && (
              <span className="text-amber-400 font-normal">Ch. {currentChapterNum}</span>
            )}
          </h1>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-500">
                Ellen G. White{meta?.year ? ` • ${meta.year}` : ''}
              </span>
              <button
                onClick={onOpenLibrary}
                className="flex items-center space-x-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 border border-slate-700/60 text-xs font-medium transition cursor-pointer whitespace-nowrap"
                title="Browse other books in Library"
              >
                <Library className="w-3.5 h-3.5 text-amber-400" />
                <span>Library</span>
              </button>
            </div>

            {/* Book & Chapter Lookup */}
            <div className="flex items-center gap-1.5" ref={pickerRef}>
              <div className="relative">
                <button
                  onClick={() => {
                    setIsChapterPickerOpen((prev) => !prev);
                    setChapterSearch('');
                  }}
                  className="flex items-center space-x-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 text-amber-300 border border-slate-700/60 text-xs font-semibold transition cursor-pointer whitespace-nowrap"
                  title="Jump to chapter"
                >
                  <span>
                    {bookAbbrev.toUpperCase()} • Ch. {currentChapterNum}
                  </span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isChapterPickerOpen ? 'rotate-180' : ''}`} />
                </button>

          {isChapterPickerOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl z-50 overflow-hidden">
              <div className="p-3 border-b border-slate-800 flex items-center gap-2">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={chapterSearch}
                  onChange={(e) => setChapterSearch(e.target.value)}
                  placeholder="Filter chapters by number or title..."
                  className="w-full bg-transparent text-sm text-slate-100 placeholder-slate-500 focus:outline-none"
                />
                {chapterSearch && (
                  <button
                    onClick={() => setChapterSearch('')}
                    className="text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto p-2 space-y-1">
                {chapters
                  .filter((c) => {
                    const q = chapterSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      String(c.number).includes(q) ||
                      c.title.toLowerCase().includes(q)
                    );
                  })
                  .map((c) => {
                    const isCurrent = c.number === currentChapterNum;
                    return (
                      <button
                        key={c.number}
                        onClick={() => {
                          setScrollTarget('top');
                          setCurrentChapterNum(c.number);
                          setActivePageRef(undefined);
                          setIsChapterPickerOpen(false);
                        }}
                        className={`w-full text-left px-3 py-2 rounded-xl text-xs sm:text-sm flex items-center gap-3 transition cursor-pointer ${
                          isCurrent
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 font-semibold'
                            : 'text-slate-300 hover:bg-slate-800 hover:text-slate-100'
                        }`}
                      >
                        <span className="font-mono text-xs text-amber-400 w-8 shrink-0">
                          {c.number}.
                        </span>
                        <span className="truncate">{c.title}</span>
                      </button>
                    );
                  })}
              </div>
            </div>
          )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={handleCopyAll}
                disabled={!chapterData}
                className="flex items-center space-x-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 disabled:opacity-40 text-slate-300 border border-slate-700/60 text-xs font-medium transition cursor-pointer whitespace-nowrap"
                title="Copy chapter for PowerPoint/Word"
              >
                {copiedAll ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-400">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-amber-400" />
                    <span>Copy All</span>
                  </>
                )}
              </button>

              <button
                onClick={onBackToBible}
                className="flex items-center space-x-1 px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 hover:text-amber-300 border border-slate-700/60 text-xs font-medium transition cursor-pointer whitespace-nowrap"
                title="Close EGW book and return to Bible"
              >
                <X className="w-3.5 h-3.5" />
                <span>Close</span>
              </button>
            </div>
          </div>
        </div>

        {/* Integrated Chapter Scrubber */}
        {(() => {
          const idx = chapters.findIndex((c) => c.number === currentChapterNum);
          const currentPos = idx >= 0 ? idx + 1 : 1;
          const prevCh = idx > 0 ? chapters[idx - 1] : undefined;
          const nextCh = idx >= 0 && idx < chapters.length - 1 ? chapters[idx + 1] : undefined;
          return chapters.length > 1 ? (
            <ChapterScrubber
              currentChapter={currentPos}
              totalChapters={chapters.length}
              onSelectChapter={(pos) => {
                const target = chapters[pos - 1];
                if (target) {
                  setScrollTarget('top');
                  setCurrentChapterNum(target.number);
                  setActivePageRef(undefined);
                  setIsChapterPickerOpen(false);
                }
              }}
              onPrevChapter={() => {
                if (prevCh) {
                  setScrollTarget('top');
                  setCurrentChapterNum(prevCh.number);
                  setActivePageRef(undefined);
                  setIsChapterPickerOpen(false);
                }
              }}
              onNextChapter={() => {
                if (nextCh) {
                  setScrollTarget('top');
                  setCurrentChapterNum(nextCh.number);
                  setActivePageRef(undefined);
                  setIsChapterPickerOpen(false);
                }
              }}
              hasPrev={!!prevCh}
              hasNext={!!nextCh}
            />
          ) : (
            <div className="border-b border-slate-800" />
          );
        })()}
      </div>

      {/* Main Chapter Content Card */}
      {isLoading && !chapterData ? (
        <div className="py-20 text-center space-y-3">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-amber-400" />
          <p className="text-sm text-slate-400">Loading {displayTitle}...</p>
        </div>
      ) : chapterData ? (
        <article className="space-y-6">
          {chapterData.basedOn && (
            <p className="text-sm italic text-amber-200/80 font-serif border-l-2 border-amber-500/40 pl-3">
              {renderEgwTextWithScriptures(chapterData.basedOn, undefined, onSelectScriptureRef)}
            </p>
          )}

          {/* Paragraphs Stream */}
          <div className="space-y-6 font-serif text-[1.14rem] sm:text-[1.22rem] leading-[2.2] text-slate-200">
            {chapterData.paragraphs.map((p, idx) => {
              const isQuotedParagraph = activePageRef && p.pageRef === activePageRef;

              return (
                <div key={idx}>
                  {p.subHeading && (
                    <h2 className="text-lg sm:text-xl font-serif font-semibold text-amber-300/90 mt-8 mb-3 pt-4 border-t border-slate-800/80 tracking-tight">
                      {p.subHeading}
                    </h2>
                  )}
                  <div
                    id={`egw-reader-p-${p.pageRef}`}
                    data-egw-page-ref={p.pageRef || undefined}
                    className={`rounded-2xl transition relative group ${
                      !p.pageRef
                        ? 'px-4 sm:px-5 py-0.5 !mt-1 text-slate-300 italic'
                        : isQuotedParagraph
                        ? 'p-4 sm:p-5 bg-amber-500/15 border-l-4 border-amber-400 shadow-lg text-amber-50'
                        : 'p-4 sm:p-5 hover:bg-slate-900/60'
                    }`}
                  >
                    <p className={`${p.pageRef ? 'indent-6 sm:indent-10 text-justify' : 'indent-0'} whitespace-pre-line`}>
                      {renderEgwTextWithScriptures(p.text, highlightQuery, onSelectScriptureRef)}
                      {p.pageRef && (
                        <>
                          {'\u00A0'}
                          <span className="ml-1.5 inline-block indent-0 font-sans font-bold text-xs tracking-wide bg-amber-950/40 text-yellow-400 px-2.5 py-0.5 rounded-full border border-yellow-600/50">
                            {chapterData.bookAbbrev} {p.pageRef}
                          </span>
                        </>
                      )}
                    </p>

                    {isQuotedParagraph && (
                      <div className="flex items-center gap-1.5 mt-2.5 text-xs font-sans font-bold text-amber-400 uppercase tracking-wider select-none">
                        <Bookmark className="w-3.5 h-3.5" />
                        <span>Referenced Passage</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom Chapter Pagination Controls */}
          {(() => {
            const idx = chapters.findIndex((c) => c.number === chapterData.chapterNumber);
            const resolvedPrev = idx > 0 ? chapters[idx - 1] : chapterData.prevChapter;
            const resolvedNext = idx >= 0 && idx < chapters.length - 1 ? chapters[idx + 1] : chapterData.nextChapter;
            return (
          <div className="flex items-center justify-between border-t border-slate-800 pt-8 mt-10">
            <button
              disabled={!resolvedPrev}
              onClick={() => {
                if (resolvedPrev) {
                  setScrollTarget('top');
                  setCurrentChapterNum(resolvedPrev.number);
                  setActivePageRef(undefined);
                }
              }}
              className={`flex items-center space-x-2 px-4 py-2.5 rounded-xl border border-slate-800 text-xs sm:text-sm font-medium transition ${
                resolvedPrev
                  ? 'text-slate-200 hover:bg-slate-800 hover:border-slate-700 cursor-pointer'
                  : 'text-slate-600 opacity-40 cursor-not-allowed'
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden sm:inline">
                {resolvedPrev ? resolvedPrev.title : 'First Chapter'}
              </span>
              <span className="sm:hidden">Prev Chapter</span>
            </button>

            <span className="text-xs text-slate-500 font-sans">
              Ch. {chapterData.chapterNumber} • {chapterData.paragraphs.length} paragraphs
            </span>

            <button
              disabled={!resolvedNext}
              onClick={() => {
                if (resolvedNext) {
                  setScrollTarget('top');
                  setCurrentChapterNum(resolvedNext.number);
                  setActivePageRef(undefined);
                }
              }}
              className={`flex items-center space-x-2 px-4 py-2.5 rounded-xl border border-slate-800 text-xs sm:text-sm font-medium transition ${
                resolvedNext
                  ? 'text-slate-200 hover:bg-slate-800 hover:border-slate-700 cursor-pointer'
                  : 'text-slate-600 opacity-40 cursor-not-allowed'
              }`}
            >
              <span className="hidden sm:inline">
                {resolvedNext ? resolvedNext.title : 'End of Book'}
              </span>
              <span className="sm:hidden">Next Chapter</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
            );
          })()}
        </article>
      ) : (
        <div className="py-20 text-center space-y-4">
          <p className="text-slate-400">Chapter {currentChapterNum} not found in this book.</p>
          <button
            onClick={() => setCurrentChapterNum(1)}
            className="px-4 py-2 bg-slate-800 text-amber-400 rounded-xl text-xs font-semibold"
          >
            Go to Chapter 1
          </button>
        </div>
      )}
    </div>
  );
};
