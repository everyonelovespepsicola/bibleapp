import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface ChapterScrubberProps {
  currentChapter: number;
  totalChapters: number;
  onSelectChapter: (chapter: number) => void;
  onPrevChapter?: () => void;
  onNextChapter?: () => void;
  hasPrev?: boolean;
  hasNext?: boolean;
  labelPrefix?: string;
}

export const ChapterScrubber: React.FC<ChapterScrubberProps> = ({
  currentChapter,
  totalChapters,
  onSelectChapter,
  onPrevChapter,
  onNextChapter,
  hasPrev = false,
  hasNext = false,
  labelPrefix = 'Ch.',
}) => {
  const [draftChapter, setDraftChapter] = useState<number>(currentChapter);
  const [isDragging, setIsDragging] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isWheeling, setIsWheeling] = useState(false);
  const draftChapterRef = useRef<number>(currentChapter);
  const latestChapterRef = useRef<number>(currentChapter);
  const trackRef = useRef<HTMLDivElement>(null);
  const wheelAccumRef = useRef<number>(0);
  const wheelResetTimerRef = useRef<number | null>(null);
  const wheelPreviewTimerRef = useRef<number | null>(null);

  useEffect(() => {
    latestChapterRef.current = currentChapter;
    if (!isDragging) {
      setDraftChapter(currentChapter);
      draftChapterRef.current = currentChapter;
    }
  }, [currentChapter, isDragging]);

  // Tight hover-scroll support on the slider track (passive: false to prevent page scroll)
  useEffect(() => {
    const el = trackRef.current;
    if (!el || totalChapters <= 1) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const rawDelta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (rawDelta === 0) return;

      const multiplier = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      wheelAccumRef.current += rawDelta * multiplier;

      if (wheelResetTimerRef.current !== null) {
        window.clearTimeout(wheelResetTimerRef.current);
      }
      wheelResetTimerRef.current = window.setTimeout(() => {
        wheelAccumRef.current = 0;
      }, 150);

      const threshold = 30;
      if (Math.abs(wheelAccumRef.current) < threshold) return;

      const step = wheelAccumRef.current > 0 ? 1 : -1;
      wheelAccumRef.current = 0;

      const next = Math.max(1, Math.min(totalChapters, latestChapterRef.current + step));
      if (next !== latestChapterRef.current) {
        latestChapterRef.current = next;
        setDraftChapter(next);
        draftChapterRef.current = next;
        onSelectChapter(next);
      }

      setIsWheeling(true);
      if (wheelPreviewTimerRef.current !== null) {
        window.clearTimeout(wheelPreviewTimerRef.current);
      }
      wheelPreviewTimerRef.current = window.setTimeout(() => {
        setIsWheeling(false);
      }, 700);
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
      if (wheelResetTimerRef.current !== null) {
        window.clearTimeout(wheelResetTimerRef.current);
      }
      if (wheelPreviewTimerRef.current !== null) {
        window.clearTimeout(wheelPreviewTimerRef.current);
      }
    };
  }, [totalChapters, onSelectChapter]);

  const commitChapter = useCallback(() => {
    setIsDragging(false);
    if (draftChapterRef.current !== currentChapter) {
      onSelectChapter(draftChapterRef.current);
    }
  }, [currentChapter, onSelectChapter]);

  // Ensure pointer/touch release outside the 24px track always commits and resets isDragging
  useEffect(() => {
    if (!isDragging) return;
    const handleGlobalRelease = () => commitChapter();
    window.addEventListener('pointerup', handleGlobalRelease);
    window.addEventListener('pointercancel', handleGlobalRelease);
    window.addEventListener('touchend', handleGlobalRelease);
    window.addEventListener('touchcancel', handleGlobalRelease);
    return () => {
      window.removeEventListener('pointerup', handleGlobalRelease);
      window.removeEventListener('pointercancel', handleGlobalRelease);
      window.removeEventListener('touchend', handleGlobalRelease);
      window.removeEventListener('touchcancel', handleGlobalRelease);
    };
  }, [isDragging, commitChapter]);

  if (totalChapters <= 1 && !hasPrev && !hasNext) {
    return null;
  }

  const displayChapter = isDragging ? draftChapter : currentChapter;
  const percent = totalChapters > 1
    ? ((displayChapter - 1) / (totalChapters - 1)) * 100
    : 0;

  return (
    <div className="flex items-center gap-2 sm:gap-3 w-full select-none">
      {/* Previous Chapter Arrow */}
      <button
        type="button"
        onClick={onPrevChapter}
        disabled={!hasPrev}
        aria-label="Previous chapter"
        title="Previous chapter"
        className="shrink-0 w-7 h-6 flex items-center justify-center rounded-full bg-slate-900/90 border border-slate-700/80 text-amber-400 hover:bg-slate-800 hover:border-amber-500/50 disabled:opacity-30 disabled:pointer-events-none transition cursor-pointer"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>

      {/* Track + Bubble Thumb */}
      <div
        ref={trackRef}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => {
          setIsHovered(false);
          setIsWheeling(false);
          wheelAccumRef.current = 0;
        }}
        className="relative flex-1 h-5 flex items-center"
      >
        {/* Base Track */}
        <div className="w-full h-[2px] bg-slate-800 rounded-full relative">
          {/* Active Fill */}
          <div
            className="absolute left-0 top-0 h-full bg-amber-500/50 rounded-full"
            style={{ width: `${percent}%` }}
          />
        </div>

        {/* Bubble Thumb */}
        {totalChapters > 1 && (
          <div
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 pointer-events-none transition-transform duration-75"
            style={{ left: `${percent}%` }}
          >
            {/* Floating Chapter Preview Pill while dragging or wheel-scrolling */}
            {(isDragging || isWheeling) && (
              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-0.5 rounded-md bg-slate-900 border border-amber-500/50 text-amber-300 text-xs font-semibold whitespace-nowrap shadow-lg">
                {labelPrefix} {displayChapter}
              </div>
            )}
            <div
              className={`w-4 h-4 rounded-full bg-amber-500 shadow-md ring-2 ring-amber-400/30 transition-transform ${
                isDragging
                  ? 'scale-125 ring-amber-400/60'
                  : isHovered
                  ? 'scale-110 ring-amber-400/50'
                  : ''
              }`}
            />
          </div>
        )}

        {/* Native Range Input Overlay for smooth mouse & touch scrubbing */}
        {totalChapters > 1 && (
          <input
            type="range"
            min={1}
            max={totalChapters}
            value={displayChapter}
            aria-label="Chapter scrubber"
            onPointerDown={() => setIsDragging(true)}
            onTouchStart={() => setIsDragging(true)}
            onChange={(e) => {
              const val = Number(e.target.value);
              setDraftChapter(val);
              draftChapterRef.current = val;
              // Keyboard arrows / accessibility changes happen without pointer drag -> commit immediately
              if (!isDragging && val !== currentChapter) {
                onSelectChapter(val);
              }
            }}
            onPointerUp={commitChapter}
            onPointerCancel={commitChapter}
            onTouchEnd={commitChapter}
            onTouchCancel={commitChapter}
            onBlur={() => {
              if (isDragging) commitChapter();
            }}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10 m-0"
          />
        )}
      </div>

      {/* Next Chapter Arrow */}
      <button
        type="button"
        onClick={onNextChapter}
        disabled={!hasNext}
        aria-label="Next chapter"
        title="Next chapter"
        className="shrink-0 w-7 h-6 flex items-center justify-center rounded-full bg-slate-900/90 border border-slate-700/80 text-amber-400 hover:bg-slate-800 hover:border-amber-500/50 disabled:opacity-30 disabled:pointer-events-none transition cursor-pointer"
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
};
