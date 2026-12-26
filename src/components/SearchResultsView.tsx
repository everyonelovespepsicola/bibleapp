import React, { useState, useEffect, useMemo } from 'react';
import type { SearchResult } from '../utils/searchEngine';
import type { FlatVerse, StrongsEntry } from '../types/bible';
import type { EgwComment } from '../types/egw';
import { searchEgwComments } from '../utils/egwService';
import strongsKjvMap from '../utils/strongsKjvMap.json';
import {
  Copy,
  BookOpen,
  ArrowLeft,
  Layers,
  Feather,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { renderFormattedText, copyRichScripture, copyGroupedScriptures } from '../utils/clipboard';
import { ChapterScrubber } from './ChapterScrubber';

interface RootBreakdownItem {
  strongsId: string;
  count: number;
  entry?: StrongsEntry;
}

interface SearchResultsViewProps {
  result: SearchResult;
  onSelectVerse: (verse: FlatVerse) => void;
  onBackToReader?: () => void;
  rawQuery?: string;
  previousLocation?: {
    bookName: string;
    chapter: number;
  };
  strongsLexicon?: Record<string, StrongsEntry>;
  onSelectStrongsRoot?: (strongsId: string) => void;
  onOpenEgwComment?: (comment: EgwComment) => void;
  currentPage?: number;
  onPageChange?: (page: number) => void;
  selectedRootFilter?: string | null;
  onSelectRootFilter?: (rootId: string | null) => void;
  compact?: boolean;
  translationAbbreviation?: string;
}

const PAGE_SIZE = 250; // Verses per page

export const SearchResultsView: React.FC<SearchResultsViewProps> = ({
  result,
  onSelectVerse,
  onBackToReader,
  rawQuery = '',
  previousLocation,
  strongsLexicon,
  onSelectStrongsRoot,
  onOpenEgwComment,
  currentPage: controlledPage,
  onPageChange,
  selectedRootFilter: controlledRootFilter,
  onSelectRootFilter,
  compact = false,
  translationAbbreviation,
}) => {
  const [internalPage, setInternalPage] = useState(1);
  const [internalRootFilter, setInternalRootFilter] = useState<string | null>(null);
  const isPageControlled = controlledPage !== undefined;
  const isRootFilterControlled = controlledRootFilter !== undefined;
  const rawCurrentPage = isPageControlled ? controlledPage : internalPage;
  const selectedRootFilter = isRootFilterControlled ? controlledRootFilter : internalRootFilter;

  const updatePage = (page: number) => {
    if (onPageChange) {
      onPageChange(page);
    }
    if (!isPageControlled) {
      setInternalPage(page);
    }
  };

  const updateRootFilter = (rootId: string | null) => {
    if (onSelectRootFilter) {
      onSelectRootFilter(rootId);
    }
    if (!isRootFilterControlled) {
      setInternalRootFilter(rootId);
    }
  };
  const [isRootsExpanded, setIsRootsExpanded] = useState(false);
  const [isEgwExpanded, setIsEgwExpanded] = useState(false);

  // Compute EGW matching comments for keyword searches (no cap: returns all matching comments)
  const egwMatches = useMemo(() => {
    if (result.type !== 'keyword' || !rawQuery.trim()) return [];
    return searchEgwComments(rawQuery.trim(), 0);
  }, [result.type, rawQuery]);

  // Compute Strong's Roots Breakdown from all matching verses (with direct map fallback)
  const rootsBreakdown = useMemo(() => {
    if (result.type !== 'keyword' || !rawQuery.trim()) return [];

    // Clean search words e.g. "love", "God"
    const searchTerms = rawQuery
      .toLowerCase()
      .split(/\s+/)
      .map((t) => t.replace(/[^a-z0-9]/g, ''))
      .filter(Boolean);

    if (searchTerms.length === 0) return [];

    const rootCounts: Record<string, number> = {};
    const regex = /([a-zA-Z'’*\-]+)((?:\[[HG]\d{1,5}\])+)/g;
    const tagRegex = /\[([HG]\d{1,5})\]/gi;

    for (const v of result.verses) {
      if (!v.strongsText) continue;
      let m: RegExpExecArray | null;
      regex.lastIndex = 0;
      while ((m = regex.exec(v.strongsText)) !== null) {
        const rawWord = m[1].replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
        if (!rawWord) continue;

        // Check if this tagged word matches any of our search query terms
        const isMatch = searchTerms.some((term) => {
          if (rawWord === term) return true;
          // match common plurals / tenses e.g. "loved", "loves", "gods"
          if (term.length > 3 && (rawWord.startsWith(term) || term.startsWith(rawWord))) return true;
          return false;
        });

        if (isMatch) {
          let tagMatch: RegExpExecArray | null;
          tagRegex.lastIndex = 0;
          while ((tagMatch = tagRegex.exec(m[2])) !== null) {
            const sid = tagMatch[1].toUpperCase();
            rootCounts[sid] = (rootCounts[sid] || 0) + 1;
          }
        }
      }
    }

    // Fallback: If verse text had no embedded [H/G] tags (e.g. from an un-reloaded translation cache),
    // look up all Strong's roots mapped to this search query directly from strongsKjvMap!
    if (Object.keys(rootCounts).length === 0 && strongsKjvMap) {
      const kjvMapRecord = strongsKjvMap as Record<string, string>;
      for (const [sid, englishWord] of Object.entries(kjvMapRecord)) {
        const ewLower = englishWord.toLowerCase();
        const isMatch = searchTerms.some(
          (t) =>
            ewLower === t ||
            (t.length > 3 && (ewLower.startsWith(t) || t.startsWith(ewLower)))
        );
        if (isMatch) {
          rootCounts[sid] = 1;
        }
      }
    }

    return Object.entries(rootCounts)
      .map(([sid, count]): RootBreakdownItem => ({
        strongsId: sid,
        count,
        entry: strongsLexicon ? strongsLexicon[sid] : undefined,
      }))
      .sort((a, b) => b.count - a.count);
  }, [result.verses, result.type, rawQuery, strongsLexicon]);

  // Reset page and root filter whenever query changes (uncontrolled mode only)
  useEffect(() => {
    if (!isPageControlled) {
      setInternalPage(1);
    }
    if (!isRootFilterControlled) {
      setInternalRootFilter(null);
    }
  }, [result.title, result.count, isPageControlled, isRootFilterControlled]);

  // Filtered verses based on selected root filter
  const displayedVerses = useMemo(() => {
    if (!selectedRootFilter) return result.verses;
    const filterTag = `[${selectedRootFilter.toLowerCase()}]`;
    return result.verses.filter((v) =>
      (v.strongsText || '').toLowerCase().includes(filterTag)
    );
  }, [result.verses, selectedRootFilter]);

  const totalVerses = displayedVerses.length;
  const totalPages = Math.max(1, Math.ceil(totalVerses / PAGE_SIZE));
  const currentPage = Math.max(1, Math.min(totalPages, rawCurrentPage));
  const [pageInput, setPageInput] = useState<string>(String(currentPage));

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  const paginatedVerses = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return displayedVerses.slice(start, start + PAGE_SIZE);
  }, [displayedVerses, currentPage]);

  const copyVerse = async (verse: FlatVerse) => {
    await copyRichScripture(
      verse.reference,
      [{ verse: verse.verse, text: verse.text }],
      undefined,
      translationAbbreviation
    );
  };

  const copyAllResults = async () => {
    await copyGroupedScriptures(displayedVerses, translationAbbreviation);
  };

  const copyCurrentPageResults = async () => {
    await copyGroupedScriptures(paginatedVerses, translationAbbreviation);
  };

  const handlePageChange = (page: number) => {
    const target = Math.max(1, Math.min(totalPages, page));
    if (target !== currentPage) {
      updatePage(target);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div className={compact ? 'w-full py-1 px-0' : 'max-w-4xl mx-auto py-6 px-4 sm:px-6'}>
      {/* Return to Scripture Banner Button */}
      {onBackToReader && (
        <div className="mb-4">
          <button
            onClick={onBackToReader}
            className="inline-flex items-center space-x-2 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-amber-400 hover:text-amber-300 rounded-xl text-xs font-semibold transition border border-slate-750 shadow-md cursor-pointer group"
          >
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
            <span>
              Return to {previousLocation ? `${previousLocation.bookName} ${previousLocation.chapter}` : 'Scripture Reader'}
            </span>
          </button>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-800 mb-6 gap-3">
        <div>
          <div className="flex items-center space-x-2">
            <span
              className={`text-xs px-2.5 py-0.5 rounded-full font-medium uppercase tracking-wider bg-transparent ${
                result.type === 'reference'
                  ? 'text-amber-300 border border-amber-500/30'
                  : 'text-sky-300 border border-sky-500/30'
              }`}
            >
              {result.type === 'reference' ? 'Passage / Range Match' : 'Concordance / Keyword Search'}
            </span>
            <span className="text-xs text-slate-400 font-medium">
              {totalVerses.toLocaleString()} {totalVerses === 1 ? 'verse' : 'verses'} found
            </span>
          </div>
          <h2 className={`${compact ? 'text-lg' : 'text-2xl'} font-serif font-bold text-slate-100 mt-1`}>
            {result.title}
          </h2>
          {totalPages > 1 && (
            <p className="text-xs text-slate-500 mt-0.5">
              Showing verses {((currentPage - 1) * PAGE_SIZE + 1).toLocaleString()} -{' '}
              {Math.min(currentPage * PAGE_SIZE, totalVerses).toLocaleString()} of {totalVerses.toLocaleString()}
            </p>
          )}
        </div>

        {totalVerses > 0 && (
          <div className="flex items-center space-x-2 self-start sm:self-auto">
            {totalPages > 1 && (
              <button
                onClick={copyCurrentPageResults}
                className="flex items-center space-x-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-medium transition border border-slate-700"
                title="Copy current page verses"
              >
                <Copy className="w-3.5 h-3.5 text-sky-400" />
                <span>Copy Page</span>
              </button>
            )}
            <button
              onClick={copyAllResults}
              className="flex items-center space-x-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-medium transition border border-slate-700"
              title="Copy all matching verses across all pages for PowerPoint/Word"
            >
              <Copy className="w-3.5 h-3.5 text-amber-400" />
              <span>Copy All ({totalVerses.toLocaleString()})</span>
            </button>
          </div>
        )}
      </div>

      {/* Interactive Strong's Roots Breakdown Table (Collapsed to 7 by default) */}
      {rootsBreakdown.length > 0 && (
        <div className="mb-6 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="bg-slate-800/80 px-5 py-3 border-b border-slate-800 flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center space-x-2 text-xs font-bold uppercase tracking-wider text-amber-400">
              <Layers className="w-4 h-4 text-amber-400" />
              <span>Original Hebrew & Greek Roots Behind "{rawQuery.trim()}"</span>
            </div>
            <span className="text-[11px] text-slate-400">
              {rootsBreakdown.length} distinct {rootsBreakdown.length === 1 ? 'root' : 'roots'} in this translation
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-950/40 text-slate-400 border-b border-slate-800 uppercase font-mono text-[10px] tracking-wider">
                  <th className="py-2.5 px-4">Strong's</th>
                  <th className="py-2.5 px-4">Original Word</th>
                  <th className="py-2.5 px-4">Transliteration</th>
                  <th className="py-2.5 px-4">Language</th>
                  <th className="py-2.5 px-4 text-center">Occurrences</th>
                  <th className="py-2.5 px-4 text-right">Filter Verses</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-sans">
                {(isRootsExpanded ? rootsBreakdown : rootsBreakdown.slice(0, 7)).map((item) => {
                  const isHebrew = item.strongsId.startsWith('H');
                  const isSelected = selectedRootFilter === item.strongsId;
                  return (
                    <tr
                      key={item.strongsId}
                      className={`hover:bg-slate-800/50 transition cursor-pointer ${
                        isSelected ? 'bg-amber-500/10' : ''
                      }`}
                      onClick={() => {
                        if (onSelectStrongsRoot) onSelectStrongsRoot(item.strongsId);
                      }}
                    >
                      <td className="py-3 px-4 font-mono font-bold text-amber-300">
                        <span className="hover:underline">
                          {item.strongsId}
                        </span>
                      </td>
                      <td
                        className={`py-3 px-4 text-base font-serif font-bold text-slate-100 ${
                          isHebrew ? 'text-right' : ''
                        }`}
                        dir={isHebrew ? 'rtl' : 'ltr'}
                      >
                        {item.entry?.lemma || '—'}
                      </td>
                      <td className="py-3 px-4 text-slate-300 italic font-serif">
                        {item.entry?.xlit ? `"${item.entry.xlit}"` : '—'}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-transparent ${
                            isHebrew
                              ? 'text-yellow-400 border border-yellow-600/50'
                              : 'text-sky-400 border border-sky-600/50'
                          }`}
                        >
                          {compact
                            ? isHebrew
                              ? 'Hebrew'
                              : 'Greek'
                            : isHebrew
                            ? 'Ancient Hebrew'
                            : 'Koine Greek'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center font-semibold text-slate-200">
                        {item.count.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateRootFilter(
                              selectedRootFilter === item.strongsId ? null : item.strongsId
                            );
                            updatePage(1);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition border ${
                            isSelected
                              ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-xs'
                              : 'bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border-slate-700'
                          }`}
                          title={isSelected ? 'Clear filter' : `Only show verses with ${item.strongsId}`}
                        >
                          {isSelected ? 'Filtered ✓' : 'Filter'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {rootsBreakdown.length > 7 && (
            <div className="bg-slate-950/60 px-4 py-2.5 border-t border-slate-800 flex justify-center">
              <button
                type="button"
                onClick={() => setIsRootsExpanded(!isRootsExpanded)}
                className="flex items-center space-x-1.5 text-xs font-semibold text-amber-400 hover:text-amber-300 transition py-1 px-3 rounded-lg hover:bg-slate-800 border border-slate-700 cursor-pointer"
              >
                <span>
                  {isRootsExpanded
                    ? 'Collapse to Top 7 Roots'
                    : `View All ${rootsBreakdown.length} Lexicon Roots (+${rootsBreakdown.length - 7} more)`}
                </span>
                {isRootsExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>
          )}

          {selectedRootFilter && (
            <div className="bg-amber-500/10 px-4 py-2 border-t border-amber-500/20 flex items-center justify-between text-xs text-amber-300">
              <span>
                Filtered by Strong's root <strong>{selectedRootFilter}</strong> ({totalVerses} verses)
              </span>
              <button
                type="button"
                onClick={() => {
                  updateRootFilter(null);
                  updatePage(1);
                }}
                className="underline hover:text-white font-semibold cursor-pointer"
              >
                Clear Filter (Show All {result.verses.length})
              </button>
            </div>
          )}
        </div>
      )}

      {/* Spirit of Prophecy / Ellen G. White Commentary Search Box (Collapsed to 7 by default) */}
      {egwMatches.length > 0 && (
        <div className="mb-8 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="bg-slate-800/80 px-5 py-3 border-b border-slate-800 flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center space-x-2 text-xs font-bold uppercase tracking-wider text-amber-400">
              <Feather className="w-4 h-4 text-amber-400" />
              <span>Ellen G. White Commentary on "{rawQuery.trim()}"</span>
            </div>
            <span className="text-[11px] text-slate-400">
              {egwMatches.length} matching {egwMatches.length === 1 ? 'paragraph' : 'paragraphs'} found
            </span>
          </div>

          <div className="divide-y divide-slate-800/60 p-4 space-y-4">
            {(isEgwExpanded ? egwMatches : egwMatches.slice(0, 7)).map((c) => (
              <div
                key={c.id}
                className="pt-3 first:pt-0 space-y-2 group hover:bg-slate-800/30 p-2.5 rounded-xl transition"
              >
                <div className="flex items-center justify-between text-xs flex-wrap gap-2">
                  <div className="flex items-center space-x-2">
                    <span className="font-serif font-bold text-amber-300">
                      {c.sourceBook}
                    </span>
                  </div>
                  {onOpenEgwComment && (
                    <button
                      type="button"
                      onClick={() => onOpenEgwComment(c)}
                      className="flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-transparent text-yellow-400 hover:text-yellow-300 border border-yellow-600/50 hover:border-yellow-500/70 transition cursor-pointer shadow-xs"
                      title="Read full context chapter"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Read Chapter</span>
                    </button>
                  )}
                </div>

                <p className="font-serif text-sm text-slate-200 leading-relaxed border-l-2 border-amber-500/40 pl-3">
                  {renderFormattedText(c.paragraphText, rawQuery)}
                  <span className="ml-2 inline-block font-sans font-bold text-xs tracking-wide bg-transparent text-yellow-400 px-2 py-0.5 rounded border border-yellow-600/50">
                    — {c.sourceAbbrev} {c.pageRef}
                  </span>
                </p>
              </div>
            ))}
          </div>

          {egwMatches.length > 7 && (
            <div className="bg-slate-950/60 px-4 py-2.5 border-t border-slate-800 flex justify-center">
              <button
                type="button"
                onClick={() => setIsEgwExpanded(!isEgwExpanded)}
                className="flex items-center space-x-1.5 text-xs font-semibold text-amber-400 hover:text-amber-300 transition py-1 px-3 rounded-lg hover:bg-slate-800 border border-slate-700 cursor-pointer"
              >
                <span>
                  {isEgwExpanded
                    ? 'Collapse to Top 7 Paragraphs'
                    : `View All ${egwMatches.length} Spirit of Prophecy Paragraphs (+${egwMatches.length - 7} more)`}
                </span>
                {isEgwExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>
          )}
        </div>
      )}

      {totalVerses === 0 ? (
        <div className="text-center py-16 bg-slate-900/50 rounded-2xl border border-slate-800/80">
          <BookOpen className="w-12 h-12 text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-medium text-slate-300">No verses found</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            Try searching with references like "John 3:16", "John 3:4-10", "John 3 4-10", a Strong's number like "H7225", or words like "grace love".
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {paginatedVerses.map((v, idx) => (
            <div
              key={`${v.reference}-${idx}`}
              className="group bg-slate-900/60 hover:bg-slate-800/60 border border-slate-800 hover:border-slate-700 p-4 rounded-xl transition duration-150 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
            >
              <div className="flex-1">
                <div className="flex items-center space-x-2 mb-1.5">
                  <button
                    onClick={() => onSelectVerse(v)}
                    className="text-amber-400 hover:text-amber-300 font-semibold text-sm hover:underline cursor-pointer flex items-center gap-1"
                  >
                    <span>{v.reference}</span>
                  </button>
                </div>
                <p className="font-serif text-slate-200 text-base leading-relaxed">
                  {renderFormattedText(v.text, rawQuery)}
                </p>
              </div>

              <div className="flex items-center space-x-2 self-end sm:self-start flex-shrink-0">
                <button
                  onClick={() => onSelectVerse(v)}
                  className="px-2.5 py-1 text-xs bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-300 rounded-lg transition"
                >
                  View in Chapter
                </button>
                <button
                  onClick={() => copyVerse(v)}
                  className="p-1.5 text-slate-400 hover:text-amber-400 rounded-lg hover:bg-slate-800 transition"
                  title="Copy verse for PowerPoint/Word"
                >
                  <Copy className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}

          {/* Pagination Controls with Blended Fast-Scrub Slider */}
          {totalPages > 1 && (
            <div className="mt-6 p-3.5 bg-slate-950/90 border border-slate-800 rounded-2xl space-y-2">
              <ChapterScrubber
                currentChapter={currentPage}
                totalChapters={totalPages}
                onSelectChapter={handlePageChange}
                onPrevChapter={() => handlePageChange(currentPage - 1)}
                onNextChapter={() => handlePageChange(currentPage + 1)}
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
                          handlePageChange(val);
                        }
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        const val = parseInt(pageInput, 10);
                        if (!isNaN(val)) {
                          const clamped = Math.max(1, Math.min(totalPages, val));
                          handlePageChange(clamped);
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
                        if (clamped !== currentPage) handlePageChange(clamped);
                        setPageInput(String(clamped));
                      } else {
                        setPageInput(String(currentPage));
                      }
                    }}
                    className="w-12 px-1 py-0.5 bg-slate-800 border border-slate-700 rounded text-center text-amber-400 font-bold text-xs"
                  />
                  <span>of <strong className="text-slate-200">{totalPages.toLocaleString()}</strong></span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
