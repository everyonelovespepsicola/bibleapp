import React, { useState, useEffect, useRef } from 'react';
import type { FlatVerse, StrongsEntry } from '../types/bible';
import type { EgwComment, EgwChapterData, StudyDrawerTab } from '../types/egw';
import type { SearchResult } from '../utils/searchEngine';
import { getEgwChapter, getEgwChapterAsync } from '../utils/egwService';
import strongsKjvMap from '../utils/strongsKjvMap.json';
import { X, Search, Link as LinkIcon, Compass, ArrowRightLeft, ChevronLeft, ChevronRight, ChevronDown, ChevronUp, BookOpen, Feather, ArrowLeft } from 'lucide-react';
import { LexiconBody } from './LexiconBody';
import { EgwNotesBody } from './EgwNotesBody';
import { EgwChapterReader } from './EgwChapterReader';
import { SearchResultsView } from './SearchResultsView';
import { VersesStreamDrawer } from './VersesStreamDrawer';

interface StudyDrawerProps {
  entry: StrongsEntry | null;
  selectedWord: string;
  onClose: () => void;
  onSelectRelatedStrongs: (strongsId: string) => void;
  isConcordanceView?: boolean;
  onToggleConcordanceView?: () => void;
  concordanceVerses?: FlatVerse[];
  onSelectVerseFromConcordance?: (verse: FlatVerse) => void;
  canGoBack?: boolean;
  canGoForward?: boolean;
  onHistoryBack?: () => void;
  onHistoryForward?: () => void;
  canGoBackEgw?: boolean;
  canGoForwardEgw?: boolean;
  onEgwHistoryBack?: () => void;
  onEgwHistoryForward?: () => void;
  canGoBackSearch?: boolean;
  canGoForwardSearch?: boolean;
  onSearchHistoryBack?: () => void;
  onSearchHistoryForward?: () => void;

  // EGW Notes tab props
  activeTab?: StudyDrawerTab;
  onTabChange?: (tab: StudyDrawerTab) => void;
  currentVerseReference?: string;
  currentVerseText?: string;
  egwComments?: EgwComment[];

  // External chapter reader direct trigger
  directEgwChapterTarget?: { bookAbbrev: string; chapterNumber: number; activePageRef?: string } | null;
  onClearDirectEgwChapterTarget?: () => void;
  onOpenFullBookReader?: (bookAbbrev: string, chapterNumber: number, pageRef?: string) => void;
  onSelectScriptureRef?: (refString: string) => void;
  otherWordEntries?: StrongsEntry[];

  // Docked Search tab props
  searchResult?: SearchResult | null;
  searchRawQuery?: string;
  searchPage?: number;
  onSearchPageChange?: (page: number) => void;
  searchRootFilter?: string | null;
  onSearchRootFilterChange?: (rootId: string | null) => void;
  strongsLexicon?: Record<string, StrongsEntry>;
  onSelectVerseFromSearch?: (verse: FlatVerse) => void;
  translationAbbreviation?: string;
}

export const StudyDrawer: React.FC<StudyDrawerProps> = ({
  entry,
  selectedWord,
  onClose,
  onSelectRelatedStrongs,
  isConcordanceView = false,
  onToggleConcordanceView,
  concordanceVerses = [],
  onSelectVerseFromConcordance,
  canGoBack = false,
  canGoForward = false,
  onHistoryBack,
  onHistoryForward,
  canGoBackEgw = false,
  canGoForwardEgw = false,
  onEgwHistoryBack,
  onEgwHistoryForward,
  canGoBackSearch = false,
  canGoForwardSearch = false,
  onSearchHistoryBack,
  onSearchHistoryForward,
  activeTab = 'strongs',
  onTabChange,
  currentVerseReference = '',
  currentVerseText = '',
  egwComments = [],
  directEgwChapterTarget = null,
  onClearDirectEgwChapterTarget,
  onOpenFullBookReader,
  onSelectScriptureRef,
  otherWordEntries = [],
  searchResult = null,
  searchRawQuery = '',
  searchPage = 1,
  onSearchPageChange,
  searchRootFilter = null,
  onSearchRootFilterChange,
  strongsLexicon,
  onSelectVerseFromSearch,
  translationAbbreviation,
}) => {
  // Reading chapter state for EGW books
  const [showAllOtherEntries, setShowAllOtherEntries] = useState<boolean>(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setShowAllOtherEntries(false);
    if (bodyRef.current) {
      bodyRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [entry?.number, selectedWord]);

  const [readingChapterTarget, setReadingChapterTarget] = useState<{
    bookAbbrev: string;
    chapterNumber: number;
    activePageRef?: string;
  } | null>(null);

  const [activeEgwChapterData, setActiveEgwChapterData] = useState<EgwChapterData | null>(null);

  // When user clicks a new verse in the scripture reader, automatically reset full-chapter reader back to Notes view
  useEffect(() => {
    setReadingChapterTarget(null);
  }, [currentVerseReference]);

  // Handle external direct open from Library modal
  useEffect(() => {
    if (directEgwChapterTarget) {
      setReadingChapterTarget(directEgwChapterTarget);
    }
  }, [directEgwChapterTarget]);

  useEffect(() => {
    if (!readingChapterTarget) {
      setActiveEgwChapterData(null);
      return;
    }
    let cancelled = false;
    // First try synchronous lookup from memory cache
    const cached = getEgwChapter(
      readingChapterTarget.bookAbbrev,
      readingChapterTarget.chapterNumber,
      readingChapterTarget.activePageRef
    );
    if (cached) {
      setActiveEgwChapterData(cached);
    }
    // Then ensure async fetch from IndexedDB / JSON if not found or to ensure full book
    getEgwChapterAsync(
      readingChapterTarget.bookAbbrev,
      readingChapterTarget.chapterNumber,
      readingChapterTarget.activePageRef
    ).then((data) => {
      if (!cancelled && data) {
        setActiveEgwChapterData(data);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [readingChapterTarget]);

  const isHebrew = entry ? entry.number.startsWith('H') : false;
  const langLabel = isHebrew ? 'Ancient Hebrew' : 'Koine Greek';

  // Find linked root numbers in the description like "H7218" or "G3056"
  const rootMatches = entry
    ? Array.from(new Set(entry.description.match(/[HG]\d{1,5}/gi) || [])).filter(
        (m) => m.toUpperCase() !== entry.number.toUpperCase()
      )
    : [];

  const handleOpenChapter = (comment: EgwComment) => {
    if (onOpenFullBookReader) {
      onOpenFullBookReader(
        comment.sourceAbbrev,
        comment.chapterNumber || 1,
        comment.pageRef
      );
      return;
    }
    if (comment.chapterNumber) {
      setReadingChapterTarget({
        bookAbbrev: comment.sourceAbbrev,
        chapterNumber: comment.chapterNumber,
        activePageRef: comment.pageRef,
      });
    }
  };

  const handleNavigateChapter = (chapNum: number) => {
    if (readingChapterTarget) {
      setReadingChapterTarget({
        ...readingChapterTarget,
        chapterNumber: chapNum,
        activePageRef: undefined,
      });
    }
  };

  return (
    <div className="h-full flex flex-col bg-slate-900 border-l border-slate-800 shadow-2xl overflow-hidden">
      {/* Top Bar: Navigation / Close */}
      <div className="shrink-0 z-20 bg-slate-900 sm:bg-slate-900/95 sm:backdrop-blur-md px-4 sm:px-6 py-3 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center space-x-2">
          {(activeTab === 'strongs' || activeTab === 'search' || (activeTab === 'egw' && !readingChapterTarget)) && (() => {
            const navConfig = {
              strongs: {
                backEnabled: canGoBack,
                fwdEnabled: canGoForward,
                onBack: onHistoryBack,
                onFwd: onHistoryForward,
                backTitle: 'Previous Word (Back)',
                fwdTitle: 'Next Word (Forward)',
              },
              egw: {
                backEnabled: canGoBackEgw,
                fwdEnabled: canGoForwardEgw,
                onBack: onEgwHistoryBack,
                onFwd: onEgwHistoryForward,
                backTitle: 'Previous Verse Notes (Back)',
                fwdTitle: 'Next Verse Notes (Forward)',
              },
              search: {
                backEnabled: canGoBackSearch,
                fwdEnabled: canGoForwardSearch,
                onBack: onSearchHistoryBack,
                onFwd: onSearchHistoryForward,
                backTitle: 'Previous Search (Back)',
                fwdTitle: 'Next Search (Forward)',
              },
            }[activeTab];
            const { backEnabled, fwdEnabled, onBack, onFwd, backTitle, fwdTitle } = navConfig;
            return (
              <div className="flex items-center space-x-1 mr-1">
                <button
                  onClick={onBack}
                  disabled={!backEnabled}
                  className={`p-1.5 rounded-lg border transition ${
                    backEnabled
                      ? 'bg-slate-800 hover:bg-slate-700 text-amber-300 border-slate-700 cursor-pointer shadow-xs active:scale-95'
                      : 'bg-slate-900/60 text-slate-600 border-slate-800/80 cursor-not-allowed'
                  }`}
                  title={backTitle}
                  aria-label={backTitle}
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <button
                  onClick={onFwd}
                  disabled={!fwdEnabled}
                  className={`p-1.5 rounded-lg border transition ${
                    fwdEnabled
                      ? 'bg-slate-800 hover:bg-slate-700 text-amber-300 border-slate-700 cursor-pointer shadow-xs active:scale-95'
                      : 'bg-slate-900/60 text-slate-600 border-slate-800/80 cursor-not-allowed'
                  }`}
                  title={fwdTitle}
                  aria-label={fwdTitle}
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            );
          })()}

          {activeTab === 'strongs' ? (
            entry ? (
              <>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border bg-transparent ${
                  isHebrew
                    ? 'text-yellow-400 border-yellow-600/50'
                    : 'text-sky-400 border-sky-600/50'
                }`}>
                  {entry.number}
                </span>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border bg-transparent ${
                  isHebrew
                    ? 'text-yellow-400 border-yellow-600/50'
                    : 'text-sky-400 border-sky-600/50'
                }`}>
                  {langLabel}
                </span>
              </>
            ) : (
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-400 uppercase tracking-wider">
                <BookOpen className="w-3.5 h-3.5" />
                <span>Lexicon</span>
              </div>
            )
          ) : activeTab === 'search' ? (
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-400 uppercase tracking-wider min-w-0">
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {searchRawQuery ? `"${searchRawQuery}"` : 'Search Results'}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs font-bold text-amber-400 uppercase tracking-wider">
              {readingChapterTarget && (
                <button
                  onClick={() => {
                    setReadingChapterTarget(null);
                    onClearDirectEgwChapterTarget?.();
                  }}
                  className="flex items-center space-x-1.5 px-2.5 py-1 text-xs font-semibold text-amber-300 hover:text-amber-200 bg-transparent border border-amber-500/40 hover:border-amber-400 rounded-lg transition cursor-pointer shadow-xs active:scale-95 normal-case"
                  title="Return to verse notes list"
                >
                  <ArrowLeft className="w-3.5 h-3.5 text-amber-400" />
                  <span>Back to Notes</span>
                </button>
              )}
              <div className="flex items-center gap-1.5">
                <Feather className="w-3.5 h-3.5" />
                <span>
                  {readingChapterTarget && activeEgwChapterData
                    ? `${activeEgwChapterData.bookAbbrev} Ch. ${activeEgwChapterData.chapterNumber}`
                    : currentVerseReference || 'Verse Notes'}
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={onClose}
            className="hidden md:inline-flex text-slate-400 hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-800 transition cursor-pointer"
            title="Close panel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Segmented 3-Tab Switcher (Lexicon [split w/ Concordance] | EGW Notes | Search) */}
      <div className="shrink-0 px-3 sm:px-4 pt-1.5 pb-1.5 border-b border-slate-800/80 bg-slate-900/95 z-10">
        <div className="grid grid-cols-3 p-1 bg-slate-950/80 rounded-xl border border-slate-800 gap-0.5">
          <div
            className={`flex items-stretch rounded-lg overflow-hidden transition ${
              activeTab === 'strongs'
                ? 'bg-amber-500 text-slate-950 shadow-md'
                : 'text-slate-400 hover:bg-slate-800/40'
            }`}
          >
            <button
              onClick={() => {
                setReadingChapterTarget(null);
                onClearDirectEgwChapterTarget?.();
                onTabChange?.('strongs');
                if (isConcordanceView) {
                  onToggleConcordanceView?.();
                }
              }}
              className={`flex-1 flex items-center justify-center space-x-1.5 py-1.5 px-2 text-xs transition cursor-pointer min-w-0 ${
                activeTab === 'strongs'
                  ? !isConcordanceView
                    ? 'font-extrabold'
                    : 'font-bold opacity-80 hover:opacity-100'
                  : 'font-bold hover:text-slate-200'
              }`}
              title="Strong's Lexicon definition"
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Lexicon</span>
            </button>
            {onToggleConcordanceView && (
              <>
                <div
                  className={`w-px my-1 ${
                    activeTab === 'strongs' ? 'bg-slate-950/25' : 'bg-slate-700/80'
                  }`}
                />
                <button
                  onClick={() => {
                    setReadingChapterTarget(null);
                    if (activeTab !== 'strongs') {
                      onTabChange?.('strongs');
                      if (!isConcordanceView) onToggleConcordanceView();
                    } else {
                      onToggleConcordanceView();
                    }
                  }}
                  className={`px-2 flex items-center justify-center transition cursor-pointer shrink-0 ${
                    activeTab === 'strongs' && isConcordanceView
                      ? 'bg-amber-300 text-slate-950'
                      : activeTab === 'strongs'
                      ? 'bg-amber-400/50 hover:bg-amber-300 text-slate-950'
                      : 'hover:bg-slate-700/70 hover:text-amber-300'
                  }`}
                  title={
                    isConcordanceView
                      ? 'Switch back to Lexicon definition'
                      : 'Flip to Concordance verses'
                  }
                  aria-label="Toggle Concordance verses"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>

          <button
            onClick={() => onTabChange?.('egw')}
            className={`flex items-center justify-center space-x-1.5 py-1.5 px-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              activeTab === 'egw'
                ? 'bg-amber-500 text-slate-950 shadow-md font-extrabold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
            }`}
          >
            <Feather className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">EGW{egwComments.length > 0 ? ` (${egwComments.length})` : ''}</span>
          </button>

          <button
            onClick={() => onTabChange?.('search')}
            className={`flex items-center justify-center space-x-1.5 py-1.5 px-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              activeTab === 'search'
                ? 'bg-amber-500 text-slate-950 shadow-md font-extrabold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
            }`}
          >
            <Search className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              Search{searchResult && searchResult.count > 0 ? ` (${searchResult.count})` : ''}
            </span>
          </button>
        </div>
      </div>

      {/* Body Content (independently scrollable below static header + tabs) */}
      <div ref={bodyRef} className="p-3 space-y-4 flex-1 min-h-0 overflow-y-auto">
        {activeTab === 'strongs' ? (
          !entry ? (
            <div className="h-full flex flex-col items-center justify-center p-8 text-center bg-slate-900/40 border-l border-slate-800">
              <div className="p-3 bg-amber-500/10 rounded-2xl mb-4 text-amber-400">
                <Compass className="w-8 h-8 animate-pulse" />
              </div>
              <h3 className="text-lg font-serif font-bold text-slate-200">Study & Lexicon Inspector</h3>
              <p className="text-xs text-slate-400 mt-2 max-w-xs leading-relaxed">
                Click on any tagged word in the Scripture to dive into its original Hebrew/Greek root, pronunciation, Strong's definition, and occurrences.
              </p>
            </div>
          ) : isConcordanceView ? (
            <VersesStreamDrawer
              strongsId={entry.number}
              selectedWord={selectedWord}
              verses={concordanceVerses}
              onSelectVerse={(v) => onSelectVerseFromConcordance?.(v)}
              embedded
              translationAbbreviation={translationAbbreviation}
            />
          ) : (
            <>
              {/* Main Lexicon Card with Touch Bible Table Structure */}
              <LexiconBody
                entry={entry}
                selectedWord={selectedWord}
                onSelectStrongsId={onSelectRelatedStrongs}
              />

              {/* Related Root Words / Rabbit Hole */}
              {rootMatches.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center space-x-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
                    <LinkIcon className="w-3.5 h-3.5 text-sky-400" />
                    <span>Related Root & Parent Words</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {rootMatches.map((rootId) => {
                      const upper = rootId.toUpperCase();
                      return (
                        <button
                          key={upper}
                          onClick={() => onSelectRelatedStrongs(upper)}
                          className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 rounded-lg text-xs font-mono font-medium transition cursor-pointer flex items-center space-x-1"
                        >
                          <span>{upper}</span>
                          <span className="text-slate-500">→</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Other Strong's Entries for the same English word */}
              {otherWordEntries.length > 0 && (
                <div className="space-y-2.5 pt-3 border-t border-slate-800/80">
                  <div className="text-xs sm:text-[13px] font-extrabold uppercase tracking-wider text-amber-400">
                    Other Strong's entries for "{selectedWord}" ({otherWordEntries.length})
                  </div>
                  <div className="space-y-2">
                    {(showAllOtherEntries ? otherWordEntries : otherWordEntries.slice(0, 20)).map((other) => {
                      const primaryEnglish = (strongsKjvMap as Record<string, string>)[other.number];
                      return (
                      <button
                        key={other.number}
                        type="button"
                        onClick={() => onSelectRelatedStrongs(other.number)}
                        className="w-full text-left p-3 bg-slate-900/70 hover:bg-slate-800/90 border border-slate-800 hover:border-amber-500/40 rounded-xl transition cursor-pointer space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0 flex-wrap">
                            <span className="px-1.5 py-0.5 text-[11px] font-mono font-bold bg-transparent text-amber-400 border border-amber-500/30 rounded">
                              {other.number}
                            </span>
                            {primaryEnglish && (
                              <span className="text-xs font-bold uppercase tracking-wide text-amber-300 truncate">
                                {primaryEnglish}
                              </span>
                            )}
                            <span className="text-base font-serif text-slate-100 truncate">
                              {other.lemma}
                            </span>
                            {other.pronounce && (
                              <span className="text-xs text-slate-400 italic truncate">
                                ({other.pronounce})
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-slate-500 shrink-0">→</span>
                        </div>
                        {other.description && (
                          <p className="text-xs text-slate-300 leading-relaxed line-clamp-3">
                            {other.description}
                          </p>
                        )}
                      </button>
                      );
                    })}
                  </div>
                  {otherWordEntries.length > 20 && (
                    <button
                      type="button"
                      onClick={() => setShowAllOtherEntries((prev) => !prev)}
                      className="w-full flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-amber-400 hover:text-amber-300 bg-slate-900/60 hover:bg-slate-800 border border-slate-800 rounded-xl transition cursor-pointer"
                    >
                      {showAllOtherEntries ? (
                        <>
                          <ChevronUp className="w-3.5 h-3.5" />
                          <span>Show fewer</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-3.5 h-3.5" />
                          <span>Show all {otherWordEntries.length} entries</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              )}
            </>
          )
        ) : activeTab === 'search' ? (
          searchResult && onSelectVerseFromSearch ? (
            <SearchResultsView
              result={searchResult}
              rawQuery={searchRawQuery}
              onSelectVerse={onSelectVerseFromSearch}
              currentPage={searchPage}
              onPageChange={onSearchPageChange}
              selectedRootFilter={searchRootFilter}
              onSelectRootFilter={onSearchRootFilterChange}
              strongsLexicon={strongsLexicon}
              onSelectStrongsRoot={(rootId) => {
                onSelectRelatedStrongs(rootId);
                onTabChange?.('strongs');
              }}
              onOpenEgwComment={handleOpenChapter}
              compact
              translationAbbreviation={translationAbbreviation}
            />
          ) : (
            <div className="h-full flex flex-col items-center justify-center p-8 text-center bg-slate-900/40">
              <div className="p-3 bg-amber-500/10 rounded-2xl mb-4 text-amber-400">
                <Search className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-serif font-bold text-slate-200">Docked Search Results</h3>
              <p className="text-xs text-slate-400 mt-2 max-w-xs leading-relaxed">
                Search for a word, verse, or Strong's number in the top bar. When you click a verse to read, your search results will stay docked right here beside the Bible.
              </p>
            </div>
          )
        ) : readingChapterTarget && activeEgwChapterData ? (
          /* Ellen G. White Full Chapter View */
          <EgwChapterReader
            chapterData={activeEgwChapterData}
            activePageRef={readingChapterTarget.activePageRef}
            onBackToNotes={() => {
              setReadingChapterTarget(null);
              if (onClearDirectEgwChapterTarget) onClearDirectEgwChapterTarget();
            }}
            onNavigateChapter={handleNavigateChapter}
          />
        ) : (
          /* Ellen G. White Notes List */
          <EgwNotesBody
            reference={currentVerseReference}
            comments={egwComments}
            verseText={currentVerseText}
            onOpenChapter={handleOpenChapter}
            onSelectScriptureRef={onSelectScriptureRef}
          />
        )}
      </div>
    </div>
  );
};
