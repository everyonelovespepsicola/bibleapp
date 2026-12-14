import React, { useEffect, useMemo, useState } from 'react';
import type { Book as BookType } from '../types/bible';
import { CANONICAL_BOOKS, findBookMeta } from '../utils/books';
import { BookOpen, ChevronRight, X } from 'lucide-react';

interface BookNavigatorProps {
  books: BookType[];
  selectedBookIndex: number;
  selectedChapter: number;
  onSelect: (bookIndex: number, chapter: number) => void;
  isOpen: boolean;
  onClose: () => void;
}

export const BookNavigator: React.FC<BookNavigatorProps> = ({
  books,
  selectedBookIndex,
  selectedChapter,
  onSelect,
  isOpen,
  onClose,
}) => {
  // Split books into OT / NT, hiding books & chapters with no verse text
  const { otBooks, ntBooks } = useMemo(() => {
    const ot: { book: BookType; originalIndex: number; availableChapters: number[] }[] = [];
    const nt: { book: BookType; originalIndex: number; availableChapters: number[] }[] = [];

    books.forEach((b, idx) => {
      const availableChapters = b.chapters
        .map((c, cIdx) => ({
          num: c.chapter ?? cIdx + 1,
          hasText: c.verses.some((v) => v.text && v.text.trim().length > 0),
        }))
        .filter((c) => c.hasText)
        .map((c) => c.num);

      if (availableChapters.length === 0) return;

      const meta = findBookMeta(b.name) || CANONICAL_BOOKS[idx];
      if (meta?.testament === 'NT') {
        nt.push({ book: b, originalIndex: idx, availableChapters });
      } else {
        ot.push({ book: b, originalIndex: idx, availableChapters });
      }
    });

    return { otBooks: ot, ntBooks: nt };
  }, [books]);

  const [activeTab, setActiveTab] = useState<'OT' | 'NT'>('OT');
  const [activeBookIdx, setActiveBookIdx] = useState<number>(selectedBookIndex);

  // Sync active tab and book when opening or switching Bible translations
  useEffect(() => {
    if (!isOpen) return;
    const isSelectedInNt = ntBooks.some((item) => item.originalIndex === selectedBookIndex);
    const isSelectedInOt = otBooks.some((item) => item.originalIndex === selectedBookIndex);

    if (isSelectedInNt) {
      setActiveTab('NT');
      setActiveBookIdx(selectedBookIndex);
    } else if (isSelectedInOt) {
      setActiveTab('OT');
      setActiveBookIdx(selectedBookIndex);
    } else if (otBooks.length > 0) {
      setActiveTab('OT');
      setActiveBookIdx(otBooks[0].originalIndex);
    } else if (ntBooks.length > 0) {
      setActiveTab('NT');
      setActiveBookIdx(ntBooks[0].originalIndex);
    }
  }, [isOpen, selectedBookIndex, otBooks, ntBooks]);

  if (!isOpen) return null;

  const displayedList = activeTab === 'OT' ? otBooks : ntBooks;
  const activeEntry =
    displayedList.find((item) => item.originalIndex === activeBookIdx) ?? displayedList[0];
  const currentBook = activeEntry?.book;
  const effectiveBookIdx = activeEntry?.originalIndex ?? -1;
  const currentAvailableChapters = activeEntry?.availableChapters ?? [];

  const handleTabChange = (tab: 'OT' | 'NT') => {
    setActiveTab(tab);
    const targetList = tab === 'OT' ? otBooks : ntBooks;
    if (targetList.length > 0) {
      const alreadyInTab = targetList.some((item) => item.originalIndex === activeBookIdx);
      if (!alreadyInTab) {
        setActiveBookIdx(targetList[0].originalIndex);
      }
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-slate-900 border border-slate-700 w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <BookOpen className="w-5 h-5 text-amber-400" />
            <h2 className="text-lg font-semibold text-slate-100">Browse Books & Chapters</h2>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switcher */}
        <div className="flex border-b border-slate-800 px-6 pt-3 space-x-4 bg-slate-950/40">
          <button
            onClick={() => handleTabChange('OT')}
            className={`pb-3 text-sm font-medium border-b-2 transition ${
              activeTab === 'OT'
                ? 'border-amber-400 text-amber-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Old Testament ({otBooks.length})
          </button>
          <button
            onClick={() => handleTabChange('NT')}
            className={`pb-3 text-sm font-medium border-b-2 transition ${
              activeTab === 'NT'
                ? 'border-amber-400 text-amber-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            New Testament ({ntBooks.length})
          </button>
        </div>

        {/* 2-Column selector or empty testament message */}
        {displayedList.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-10 text-center min-h-[240px]">
            <BookOpen className="w-8 h-8 text-slate-600 mb-3" />
            <p className="text-slate-300 text-sm font-medium">
              {activeTab === 'OT'
                ? 'This Bible version does not have an Old Testament.'
                : 'This Bible version does not have a New Testament.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 flex-1 overflow-hidden">
            {/* Books List */}
            <div className="overflow-y-auto p-4 border-r border-slate-800 max-h-[50vh] md:max-h-[60vh] space-y-1">
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 px-2">
                Select Book
              </div>
              {displayedList.map(({ book, originalIndex, availableChapters }) => {
                const isSelected = effectiveBookIdx === originalIndex;
                return (
                  <button
                    key={book.name}
                    onClick={() => setActiveBookIdx(originalIndex)}
                    className={`w-full text-left px-3 py-2 rounded-xl text-sm font-medium flex items-center justify-between transition ${
                      isSelected
                        ? 'bg-amber-500/20 text-amber-300 font-semibold'
                        : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <span>{book.name}</span>
                    <div className="flex items-center space-x-1.5 text-xs text-slate-500">
                      <span>{availableChapters.length} ch</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Chapters Grid */}
            <div className="overflow-y-auto p-4 max-h-[50vh] md:max-h-[60vh] bg-slate-950/20">
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3 px-1">
                Select Chapter in {currentBook?.name}
              </div>
              <div className="grid grid-cols-5 sm:grid-cols-6 gap-2">
                {currentAvailableChapters.map((ch) => {
                  const isCurrent =
                    effectiveBookIdx === selectedBookIndex && ch === selectedChapter;
                  return (
                    <button
                      key={ch}
                      onClick={() => {
                        onSelect(effectiveBookIdx, ch);
                        onClose();
                      }}
                      className={`h-11 rounded-xl text-sm font-medium flex items-center justify-center transition border ${
                        isCurrent
                          ? 'bg-amber-500 text-slate-950 font-bold border-amber-400 shadow-md shadow-amber-500/20'
                          : 'bg-slate-800/80 border-slate-700/60 text-slate-200 hover:bg-slate-700 hover:border-slate-600'
                      }`}
                    >
                      {ch}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
