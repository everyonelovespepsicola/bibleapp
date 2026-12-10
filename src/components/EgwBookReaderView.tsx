import React, { useState, useEffect, useRef } from 'react';
import type { EgwChapterData } from '../types/egw';
import { getEgwChapter, getEgwChapterAsync, loadEgwBook } from '../utils/egwService';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  BookOpen,
  Bookmark,
  Library,
  Search,
  X,
} from 'lucide-react';
import egwBookMetaRaw from '../utils/egwBookMeta.json';

import { renderFormattedText } from '../utils/clipboard';

interface EgwBookReaderViewProps {
  bookAbbrev: string;
  initialChapterNumber?: number;
  initialPageRef?: string;
  highlightQuery?: string;
  onBackToBible: () => void;
  onOpenLibrary: () => void;
}

export const EgwBookReaderView: React.FC<EgwBookReaderViewProps> = ({
  bookAbbrev,
  initialChapterNumber = 1,
  initialPageRef,
  highlightQuery,
  onBackToBible: _onBackToBible,
  onOpenLibrary,
}) => {
  const [currentChapterNum, setCurrentChapterNum] = useState<number>(initialChapterNumber);
  const [activePageRef, setActivePageRef] = useState<string | undefined>(initialPageRef);
  const [chapterData, setChapterData] = useState<EgwChapterData | null>(null);
  const [chapters, setChapters] = useState<Array<{ number: number; title: string }>>([]);
  const [isChapterPickerOpen, setIsChapterPickerOpen] = useState<boolean>(false);
  const [chapterSearch, setChapterSearch] = useState<string>('');
  const pickerRef = useRef<HTMLDivElement>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [scrollTarget, setScrollTarget] = useState<'top' | 'bottom' | null>(null);

  const meta = (egwBookMetaRaw as any)[bookAbbrev.toLowerCase()];
  const displayTitle = meta?.title || bookAbbrev.toUpperCase();

  // Load full chapter list for quick chapter lookup
  useEffect(() => {
    let active = true;
    loadEgwBook(bookAbbrev).then((book) => {
      if (active && book && Array.isArray(book.chapters)) {
        setChapters(
          book.chapters.map((c: { chapterNumber?: number; number?: number; chapterTitle?: string; title?: string }, idx: number) => ({
            number: c.chapterNumber ?? c.number ?? idx + 1,
            title: c.chapterTitle ?? c.title ?? `Chapter ${idx + 1}`,
          }))
        );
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

  // Load chapter data whenever currentChapterNum changes
  useEffect(() => {
    setIsLoading(true);
    let mounted = true;

    // 1. Immediate sync lookup
    const syncData = getEgwChapter(bookAbbrev, currentChapterNum, activePageRef);
    if (syncData) {
      setChapterData(syncData);
      setIsLoading(false);
    }

    // 2. Full async fetch
    getEgwChapterAsync(bookAbbrev, currentChapterNum, activePageRef).then((data) => {
      if (!mounted) return;
      if (data) {
        setChapterData(data);
      }
      setIsLoading(false);
    });

    return () => {
      mounted = false;
    };
  }, [bookAbbrev, currentChapterNum]);

  // Handle scroll position after content renders
  useEffect(() => {
    if (isLoading || !chapterData) return;

    if (activePageRef) {
      // Smooth scroll to quoted paragraph if specifically referenced
      const timer = setTimeout(() => {
        const el = document.getElementById(`egw-reader-p-${activePageRef}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 100);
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
  }, [currentChapterNum, isLoading, scrollTarget, activePageRef]);

  const [isHeaderOutOfView, setIsHeaderOutOfView] = useState<boolean>(false);
  const egwHeaderRef = useRef<HTMLDivElement>(null);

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
    <div className="max-w-4xl lg:max-w-5xl xl:max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Compact Sticky Strip (appears on both mobile & desktop when main header scrolls out) */}
      {isHeaderOutOfView && (
        <div className="sticky top-0 z-20 bg-slate-950/95 backdrop-blur-md -mx-4 sm:-mx-6 px-4 sm:px-6 py-2 border-b border-slate-800/80 flex items-center justify-between gap-2">
          <span className="text-sm font-serif font-bold text-slate-100 truncate">
            {bookAbbrev.toUpperCase()}
          </span>
          <span className="text-xs font-semibold text-amber-400 shrink-0">
            Ch. {currentChapterNum}
          </span>
        </div>
      )}

      {/* Top Header Navigation Strip */}
      <div ref={egwHeaderRef} className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div className="flex items-center space-x-2">
          <button
            onClick={onOpenLibrary}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700/80 text-xs font-medium transition cursor-pointer"
            title="Browse other books in Library"
          >
            <Library className="w-3.5 h-3.5 text-amber-400" />
            <span>Library</span>
          </button>
        </div>

        {/* Book & Chapter Lookup */}
        <div className="relative" ref={pickerRef}>
          <button
            onClick={() => {
              setIsChapterPickerOpen((prev) => !prev);
              setChapterSearch('');
            }}
            className="flex items-center space-x-1.5 text-xs font-mono font-bold text-yellow-400 bg-amber-950/40 hover:bg-amber-950/70 px-3 py-1 rounded-full border border-yellow-600/50 transition cursor-pointer"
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

      {/* Main Chapter Content Card */}
      {isLoading && !chapterData ? (
        <div className="py-20 text-center space-y-3">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-amber-400" />
          <p className="text-sm text-slate-400">Loading {displayTitle}...</p>
        </div>
      ) : chapterData ? (
        <article className="space-y-6">
          {/* Chapter Title Banner */}
          <div className="bg-gradient-to-r from-amber-950/40 via-slate-900 to-amber-900/30 border border-amber-500/30 rounded-2xl p-6 sm:p-8 shadow-xl">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-bold uppercase tracking-wider text-amber-400 mb-2">
              <BookOpen className="w-4 h-4" />
              <span>{chapterData.bookTitle}</span>
              {meta?.year && <span className="text-slate-400">• {meta.year}</span>}
              <span className="text-slate-400">• Chapter {chapterData.chapterNumber}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-serif font-bold text-slate-100 tracking-tight leading-tight">
              {chapterData.chapterTitle}
            </h1>
          </div>

          {/* Paragraphs Stream */}
          <div className="space-y-6 font-serif text-[1.14rem] sm:text-[1.22rem] leading-[2.2] text-slate-200">
            {chapterData.paragraphs.map((p, idx) => {
              const isQuotedParagraph = activePageRef && p.pageRef === activePageRef;

              return (
                <div
                  key={idx}
                  id={`egw-reader-p-${p.pageRef}`}
                  className={`p-4 sm:p-5 rounded-2xl transition relative group ${
                    isQuotedParagraph
                      ? 'bg-amber-500/15 border-l-4 border-amber-400 shadow-lg text-amber-50'
                      : 'hover:bg-slate-900/60'
                  }`}
                >
                  <p className="indent-6 sm:indent-10 text-justify">
                    {renderFormattedText(p.text, highlightQuery)}
                    <span className="ml-2.5 inline-block indent-0 font-sans font-bold text-xs tracking-wide bg-amber-950/40 text-yellow-400 px-2.5 py-0.5 rounded-full border border-yellow-600/50">
                      {chapterData.bookAbbrev} {p.pageRef}
                    </span>
                  </p>

                  {isQuotedParagraph && (
                    <div className="flex items-center gap-1.5 mt-2.5 text-xs font-sans font-bold text-amber-400 uppercase tracking-wider select-none">
                      <Bookmark className="w-3.5 h-3.5" />
                      <span>Referenced Passage</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Bottom Chapter Pagination Controls */}
          <div className="flex items-center justify-between border-t border-slate-800 pt-8 mt-10">
            <button
              disabled={!chapterData.prevChapter}
              onClick={() => {
                if (chapterData.prevChapter) {
                  setScrollTarget('top');
                  setCurrentChapterNum(chapterData.prevChapter.number);
                  setActivePageRef(undefined);
                }
              }}
              className={`flex items-center space-x-2 px-4 py-2.5 rounded-xl border border-slate-800 text-xs sm:text-sm font-medium transition ${
                chapterData.prevChapter
                  ? 'text-slate-200 hover:bg-slate-800 hover:border-slate-700 cursor-pointer'
                  : 'text-slate-600 opacity-40 cursor-not-allowed'
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden sm:inline">
                {chapterData.prevChapter ? chapterData.prevChapter.title : 'First Chapter'}
              </span>
              <span className="sm:hidden">Prev Chapter</span>
            </button>

            <span className="text-xs text-slate-500 font-sans">
              Ch. {chapterData.chapterNumber} • {chapterData.paragraphs.length} paragraphs
            </span>

            <button
              disabled={!chapterData.nextChapter}
              onClick={() => {
                if (chapterData.nextChapter) {
                  setScrollTarget('top');
                  setCurrentChapterNum(chapterData.nextChapter.number);
                  setActivePageRef(undefined);
                }
              }}
              className={`flex items-center space-x-2 px-4 py-2.5 rounded-xl border border-slate-800 text-xs sm:text-sm font-medium transition ${
                chapterData.nextChapter
                  ? 'text-slate-200 hover:bg-slate-800 hover:border-slate-700 cursor-pointer'
                  : 'text-slate-600 opacity-40 cursor-not-allowed'
              }`}
            >
              <span className="hidden sm:inline">
                {chapterData.nextChapter ? chapterData.nextChapter.title : 'End of Book'}
              </span>
              <span className="sm:hidden">Next Chapter</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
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
