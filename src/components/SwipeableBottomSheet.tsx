import React, { useRef, useState, useEffect } from 'react';

interface SwipeableBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  hideAbove?: 'md' | 'xl';
}

export const SwipeableBottomSheet: React.FC<SwipeableBottomSheetProps> = ({
  isOpen,
  onClose,
  children,
  hideAbove = 'md',
}) => {
  const [touchStartY, setTouchStartY] = useState<number | null>(null);
  const [translateY, setTranslateY] = useState<number>(0);
  const translateYRef = useRef<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTranslateY(0);
      translateYRef.current = 0;
      setIsDragging(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStartY(e.touches[0].clientY);
    translateYRef.current = 0;
    setIsDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartY === null) return;
    const currentY = e.touches[0].clientY;
    const diff = Math.max(0, currentY - touchStartY);
    // Clamp to >= 0 so dragging back upward resets translateY cleanly
    translateYRef.current = diff;
    setTranslateY(diff);
  };

  const handleTouchCancel = () => {
    translateYRef.current = 0;
    setTranslateY(0);
    setTouchStartY(null);
    setIsDragging(false);
  };

  const handleTouchEnd = () => {
    if (translateYRef.current > 100) {
      // Swiped down sufficiently -> dismiss
      onClose();
    } else {
      // Snap back up
      translateYRef.current = 0;
      setTranslateY(0);
    }
    setTouchStartY(null);
    setIsDragging(false);
  };

  return (
    <div className={`${hideAbove === 'xl' ? 'xl:hidden' : 'md:hidden'} fixed inset-0 z-50 pointer-events-none flex flex-col justify-end`}>
      {/* Top Half Backdrop: pointer-events-none so touches pass directly through to scroll the Scripture! */}
      <div className="flex-1 pointer-events-none" />

      {/* Lower Half Swipeable Sheet */}
      <div
        ref={sheetRef}
        style={{
          transform: `translateY(${translateY}px)`,
          transition: isDragging ? 'none' : 'transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1)',
        }}
        className="pointer-events-auto w-full h-[42vh] max-h-[45vh] bg-slate-900 border-t-2 border-amber-500/40 rounded-t-3xl shadow-[0_-12px_40px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden animate-in slide-in-from-bottom duration-250"
      >
        {/* Swipe Handle Header */}
        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchCancel}
          className="w-full flex items-center justify-center py-1.5 cursor-grab active:cursor-grabbing bg-slate-900 select-none border-b border-slate-800/60"
        >
          {/* Pill grab bar */}
          <div className="w-10 h-1 bg-slate-600 hover:bg-amber-400 rounded-full transition" />
        </div>

        {/* Sheet Content Body */}
        <div className="flex-1 overflow-y-auto">
          {children}
        </div>
      </div>
    </div>
  );
};

