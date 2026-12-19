import React from 'react';
import type { EgwComment } from '../types/egw';
import { BookOpen, Bookmark, Sparkles, Copy, Check, ChevronRight } from 'lucide-react';
import { renderEgwTextWithScriptures } from '../utils/egwScriptureLinks';
import { extractVerseNumbersForChapter, parseBookAndChapter } from '../utils/egwService';

interface EgwNotesBodyProps {
  reference: string;
  comments: EgwComment[];
  verseText?: string;
  onOpenChapter?: (comment: EgwComment) => void;
  onSelectScriptureRef?: (refString: string) => void;
}

export const EgwNotesBody: React.FC<EgwNotesBodyProps> = ({
  reference,
  comments,
  verseText,
  onOpenChapter,
  onSelectScriptureRef,
}) => {
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [selectedVerseFilter, setSelectedVerseFilter] = React.useState<number | 'all'>('all');

  React.useEffect(() => {
    setSelectedVerseFilter('all');
  }, [reference]);

  const parsedChapter = React.useMemo(() => parseBookAndChapter(reference), [reference]);
  const chapterLabel = React.useMemo(
    () => reference.replace(/:\d+(?:-\d+)?$/, '').trim() || reference,
    [reference]
  );
  const clickedVerseNum = React.useMemo(() => {
    const m = reference.match(/:(\d+)(?:-\d+)?$/);
    return m ? parseInt(m[1], 10) : null;
  }, [reference]);

  const verseGroups = React.useMemo(() => {
    if (!parsedChapter) return [];
    const counts = new Map<number, number>();
    for (const c of comments) {
      const nums = extractVerseNumbersForChapter(
        c.targetVerses,
        parsedChapter.book,
        parsedChapter.chapter
      );
      for (const n of nums) {
        counts.set(n, (counts.get(n) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([verse, count]) => ({ verse, count }));
  }, [comments, parsedChapter]);

  const visibleComments = React.useMemo(() => {
    if (selectedVerseFilter === 'all' || !parsedChapter) return comments;
    return comments.filter((c) =>
      extractVerseNumbersForChapter(
        c.targetVerses,
        parsedChapter.book,
        parsedChapter.chapter
      ).includes(selectedVerseFilter)
    );
  }, [comments, parsedChapter, selectedVerseFilter]);

  const copyParagraph = async (e: React.MouseEvent, c: EgwComment) => {
    e.stopPropagation();
    const citation = `${c.sourceAbbrev} ${c.pageRef} (${c.sourceBook}, p. ${c.pageRef})`;
    const fullText = `"${c.paragraphText}" — ${citation}`;
    await navigator.clipboard.writeText(fullText);
    setCopiedId(c.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  /**
   * Highlights occurrences of the target scripture reference (e.g. "Genesis 1:1" or "In the beginning")
   * directly within Ellen White's paragraph text.
   */
  const renderParagraphContent = (text: string) => {
    return renderEgwTextWithScriptures(text, undefined, onSelectScriptureRef);
  };

  return (
    <div className="space-y-6">
      {/* Passage Header Context */}
      <div className="bg-slate-800/60 rounded-xl p-4 border border-slate-700/60">
        <div className="flex items-center justify-between text-xs text-amber-400 font-semibold mb-1">
          <span className="flex items-center gap-1.5 uppercase tracking-wider">
            <Bookmark className="w-3.5 h-3.5" />
            {chapterLabel ? `${chapterLabel} Chapter Notes` : 'Scripture Reference'}
          </span>
          <span className="text-slate-400 font-mono text-[11px]">{reference}</span>
        </div>
        {verseText && (
          <p className="font-serif text-slate-200 text-sm italic leading-relaxed pt-1 border-t border-slate-700/40 mt-1">
            "{verseText}"
          </p>
        )}
      </div>

      {/* Commentary List */}
      {comments.length === 0 ? (
        <div className="text-center py-10 px-4 bg-slate-900/40 rounded-2xl border border-dashed border-slate-800">
          <div className="w-10 h-10 rounded-full bg-amber-500/10 text-amber-400/70 flex items-center justify-center mx-auto mb-3">
            <BookOpen className="w-5 h-5" />
          </div>
          <h4 className="text-sm font-semibold text-slate-300">No Direct Excerpts Indexed Yet</h4>
          <p className="text-xs text-slate-400 mt-1.5 max-w-xs mx-auto leading-relaxed">
            As additional pre-1929 Ellen G. White public domain volumes are indexed into the local offline library, matching paragraphs referencing <span className="text-amber-400">{chapterLabel || reference}</span> will automatically appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-1.5 text-xs font-bold uppercase tracking-wider text-amber-400">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ellen G. White Paragraphs ({visibleComments.length})</span>
            </div>
            <span className="text-[11px] text-slate-500">
              {selectedVerseFilter === 'all'
                ? `${chapterLabel} (All Verses)`
                : `${chapterLabel}:${selectedVerseFilter}`}
            </span>
          </div>

          {verseGroups.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedVerseFilter('all')}
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                  selectedVerseFilter === 'all'
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-slate-800/70 text-slate-300 border-slate-700 hover:border-amber-500/40'
                }`}
              >
                All {chapterLabel} ({comments.length})
              </button>
              {verseGroups.map(({ verse, count }) => {
                const isActive = selectedVerseFilter === verse;
                const isClickedVerse = clickedVerseNum === verse;
                return (
                  <button
                    key={verse}
                    type="button"
                    onClick={() => setSelectedVerseFilter(isActive ? 'all' : verse)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-mono transition border cursor-pointer ${
                      isActive
                        ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold'
                        : isClickedVerse
                        ? 'bg-amber-500/15 text-amber-300 border-amber-500/50 hover:bg-amber-500/25'
                        : 'bg-slate-800/50 text-slate-400 border-slate-700/80 hover:text-slate-200 hover:border-slate-600'
                    }`}
                  >
                    v.{verse} ({count})
                  </button>
                );
              })}
            </div>
          )}

          {visibleComments.map((c) => {
            const citationCode = `${c.sourceAbbrev} ${c.pageRef}`;
            const chapterVerses = parsedChapter
              ? extractVerseNumbersForChapter(
                  c.targetVerses,
                  parsedChapter.book,
                  parsedChapter.chapter
                )
              : [];

            return (
              <div
                key={c.id}
                className="bg-slate-800/40 border border-slate-800 rounded-xl p-5 transition space-y-3 relative group shadow-sm"
              >
                {/* Book & Chapter Header with standalone 'Read Chapter' Button */}
                <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
                  <div>
                    <span className="text-sm font-bold text-amber-300 font-serif">
                      {c.sourceBook}
                    </span>
                    {c.chapterTitle && (
                      <span className="text-xs text-slate-400 block sm:inline sm:ml-2">
                        • {c.chapterTitle}
                      </span>
                    )}
                  </div>

                  {c.chapterNumber && onOpenChapter && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenChapter(c);
                      }}
                      className="flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-transparent text-yellow-400 hover:text-yellow-300 border border-yellow-600/50 hover:border-yellow-500/70 transition cursor-pointer shadow-xs active:scale-95 flex-shrink-0"
                      title={`Read full chapter (${c.chapterTitle || `Ch. ${c.chapterNumber}`})`}
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Read Chapter</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {chapterVerses.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {chapterVerses.map((vNum) => {
                      const refStr = `${chapterLabel}:${vNum}`;
                      const isClicked = clickedVerseNum === vNum;
                      return (
                        <button
                          key={vNum}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectScriptureRef?.(refStr);
                          }}
                          className={`px-2 py-0.5 rounded text-[11px] font-mono border transition ${
                            onSelectScriptureRef ? 'cursor-pointer hover:border-amber-400' : ''
                          } ${
                            isClicked
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 font-semibold'
                              : 'bg-slate-900/60 text-slate-300 border-slate-700/80'
                          }`}
                          title={`Jump to ${refStr}`}
                        >
                          {refStr}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Full Paragraph Text with Quote and Ending Reference Code */}
                <div className="font-serif text-[1.05rem] leading-[1.8] text-slate-200 border-l-2 border-amber-500/50 pl-3.5 py-0.5">
                  <span>{renderParagraphContent(c.paragraphText)}</span>
                  {/* Inline Ending Reference Code: Book, Page, Paragraph (e.g. Ed 134.2, COL 35.2) */}
                  <span className="ml-2 inline-block font-sans font-bold text-yellow-400 text-xs tracking-wide bg-transparent px-2 py-0.5 rounded border border-yellow-600/50 selection:bg-yellow-400 selection:text-slate-950">
                    — {citationCode}
                  </span>
                </div>

                {/* Footer Metadata & One-click Copy */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-800/60 text-xs text-slate-400">
                  <div className="text-[11px] text-slate-400 font-sans">
                    <span className="text-slate-500">Citation:</span>{' '}
                    <strong className="text-slate-300">{c.sourceBook}</strong>, p.{' '}
                    <span className="font-mono text-amber-400">{c.pageRef}</span>{' '}
                    <span className="text-slate-500">({citationCode})</span>
                  </div>

                  <button
                    onClick={(e) => copyParagraph(e, c)}
                    className="flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-amber-300 text-xs transition border border-slate-700 cursor-pointer"
                    title="Copy paragraph and citation to clipboard"
                  >
                    {copiedId === c.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span className="text-emerald-400 font-semibold">Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
