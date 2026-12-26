import React, { useState, useMemo, useEffect } from 'react';
import type { FlatVerse } from '../types/bible';
import { renderFormattedText, copyRichScripture, copyGroupedScriptures } from '../utils/clipboard';
import {
  Copy,
  BookOpen,
  ArrowRightLeft,
  X,
} from 'lucide-react';
import { ChapterScrubber } from './ChapterScrubber';

interface VersesStreamDrawerProps {
  strongsId: string;
  selectedWord: string;
  verses: FlatVerse[];
  onSelectVerse: (verse: FlatVerse) => void;
  onFlipBackToScriptureFirst?: () => void;
  onClose?: () => void;
  embedded?: boolean;
  translationAbbreviation?: string;
}

const PAGE_SIZE = 50; // Snappy side-drawer pagination

export const VersesStreamDrawer: React.FC<VersesStreamDrawerProps> = ({
  strongsId,
  selectedWord,
  verses,
  onSelectVerse,
  onFlipBackToScriptureFirst,
  onClose,
  embedded = false,
  translationAbbreviation,
}) => {
  const [rawCurrentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setCurrentPage(1);
  }, [strongsId, verses]);

  const totalVerses = verses.length;
  const totalPages = Math.max(1, Math.ceil(totalVerses / PAGE_SIZE));
  const currentPage = Math.max(1, Math.min(totalPages, rawCurrentPage));
  const [pageInput, setPageInput] = useState<string>(String(currentPage));

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  const paginatedVerses = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return verses.slice(start, start + PAGE_SIZE);
  }, [verses, currentPage]);

  const copyVerse = async (verse: FlatVerse) => {
    await copyRichScripture(
      verse.reference,
      [{ verse: verse.verse, text: verse.text }],
      undefined,
      translationAbbreviation
    );
  };

  const copyAll = async () => {
    await copyGroupedScriptures(verses, translationAbbreviation);
  };

  return (
    <div className={embedded ? 'flex flex-col space-y-3' : 'h-full flex flex-col bg-slate-900 border-l border-slate-800 shadow-2xl'}>
      {/* Header */}
      <div
        className={
          embedded
            ? 'px-1 pb-2 border-b border-slate-800/80 flex items-center justify-between'
            : 'sticky top-0 z-10 bg-slate-900 sm:bg-slate-900/95 sm:backdrop-blur-md px-5 py-4 border-b border-slate-800 flex items-center justify-between'
        }
      >
        <div>
          <div className="flex items-center space-x-2">
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border bg-transparent ${
              strongsId.startsWith('H')
                ? 'text-yellow-400 border-yellow-600/50'
                : 'text-sky-400 border-sky-600/50'
            }`}>
              {strongsId}
            </span>
            <span className="text-xs text-slate-300 font-medium">
              {totalVerses.toLocaleString()} {totalVerses === 1 ? 'verse' : 'verses'}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Bible occurrences for "{selectedWord || strongsId}"
          </p>
        </div>

        <div className="flex items-center space-x-1.5">
          <button
            onClick={copyAll}
            className="p-1.5 text-slate-400 hover:text-amber-400 rounded-lg hover:bg-slate-800 transition"
            title="Copy all matching verses"
          >
            <Copy className="w-4 h-4" />
          </button>
          {!embedded && onFlipBackToScriptureFirst && (
            <button
              onClick={onFlipBackToScriptureFirst}
              className="flex items-center space-x-1 px-2.5 py-1 text-xs bg-slate-800 hover:bg-slate-700 text-amber-400 hover:text-amber-300 rounded-lg transition border border-slate-700 cursor-pointer"
              title="Flip back to Scripture on Left, Lexicon on Right"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Flip Back</span>
            </button>
          )}
          {!embedded && onClose && (
            <button
              onClick={onClose}
              className="hidden md:inline-flex text-slate-400 hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-800 transition cursor-pointer"
              title="Close panel"
              aria-label="Close panel"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Verses Scroll Stream */}
      <div className={embedded ? 'space-y-3' : 'flex-1 overflow-y-auto p-4 space-y-3'}>
        {totalVerses === 0 ? (
          <div className="text-center py-12 text-slate-500 text-xs">
            <BookOpen className="w-8 h-8 mx-auto mb-2 opacity-50" />
            No verses found for {strongsId}
          </div>
        ) : (
          paginatedVerses.map((v, idx) => (
            <div
              key={`${v.reference}-${idx}`}
              className="bg-slate-950/60 hover:bg-slate-800/60 border border-slate-800/80 hover:border-slate-700 p-3.5 rounded-xl transition duration-150 space-y-2 group"
            >
              <div className="flex items-center justify-between">
                <button
                  onClick={() => onSelectVerse(v)}
                  className="text-amber-400 hover:text-amber-300 font-semibold text-xs hover:underline cursor-pointer flex items-center gap-1"
                >
                  <span>{v.reference}</span>
                  <span className="text-[10px] text-slate-500 group-hover:text-amber-300">→</span>
                </button>

                <div className="flex items-center space-x-1">
                  <button
                    onClick={() => copyVerse(v)}
                    className="p-1 text-slate-500 hover:text-slate-300 rounded hover:bg-slate-800 transition"
                    title="Copy verse"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => onSelectVerse(v)}
                    className="px-2 py-0.5 text-[10px] bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-300 rounded transition"
                  >
                    Read
                  </button>
                </div>
              </div>

              <p className="font-serif text-slate-300 text-xs sm:text-sm leading-relaxed">
                {renderFormattedText(v.text, selectedWord)}
              </p>
            </div>
          ))
        )}
      </div>

      {/* Pagination Controls with Blended Fast-Scrub Slider */}
      {totalPages > 1 && (
        <div
          className={
            embedded
              ? 'p-3.5 bg-slate-950/90 border border-slate-800 rounded-2xl space-y-2'
              : 'p-3.5 bg-slate-950/90 border-t border-slate-800 space-y-2'
          }
        >
          <ChapterScrubber
            currentChapter={currentPage}
            totalChapters={totalPages}
            onSelectChapter={setCurrentPage}
            onPrevChapter={() => setCurrentPage((p) => Math.max(1, p - 1))}
            onNextChapter={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            hasPrev={currentPage > 1}
            hasNext={currentPage < totalPages}
            labelPrefix="p."
          />

          <div className="flex items-center justify-center text-xs text-slate-400">
            <div className="flex items-center space-x-1">
              <span>Page</span>
              <input
                type="text"
                inputMode="numeric"
                aria-label="Jump to page"
                value={pageInput}
                onChange={(e) => {
                  const raw = e.target.value.replace(/[^0-9]/g, '');
                  setPageInput(raw);
                  if (raw) {
                    const val = parseInt(raw, 10);
                    if (!isNaN(val) && val >= 1 && val <= totalPages) {
                      setCurrentPage(val);
                    }
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const val = parseInt(pageInput, 10);
                    if (!isNaN(val)) {
                      const clamped = Math.max(1, Math.min(totalPages, val));
                      setCurrentPage(clamped);
                      setPageInput(String(clamped));
                    } else {
                      setPageInput(String(currentPage));
                    }
                    e.currentTarget.blur();
                  }
                }}
                onBlur={() => {
                  const val = parseInt(pageInput, 10);
                  if (!isNaN(val)) {
                    const clamped = Math.max(1, Math.min(totalPages, val));
                    setCurrentPage(clamped);
                    setPageInput(String(clamped));
                  } else {
                    setPageInput(String(currentPage));
                  }
                }}
                className="w-12 px-1 py-0.5 bg-slate-800 border border-slate-700 rounded text-center text-amber-400 font-bold text-xs"
              />
              <span>of <strong className="text-slate-200">{totalPages}</strong></span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
