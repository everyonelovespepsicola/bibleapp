import React from 'react';
import { renderFormattedText } from './clipboard';

const SCRIPTURE_REF_REGEX = /\b((?:[1-3]\s+)?(?:Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|Samuel|Kings|Chronicles|Ezra|Nehemiah|Esther|Job|Psalms?|Proverbs|Ecclesiastes|Song of Solomon|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Matthew|Mark|Luke|John|Acts|Romans|Corinthians|Galatians|Ephesians|Philippians|Colossians|Thessalonians|Timothy|Titus|Philemon|Hebrews|James|Peter|Jude|Revelation)\s+\d+(?::\d+(?:[-–]\d+)?(?:\s*,\s*\d+(?:[-–]\d+)?)*)?)/gi;

/**
 * Renders EGW paragraph text with inline clickable scripture reference links.
 */
export function renderEgwTextWithScriptures(
  text: string,
  highlightQuery?: string,
  onSelectScriptureRef?: (refString: string) => void
): React.ReactNode {
  const normalizedText = text.replace(/\.{3}([A-Za-z])/g, '... $1');
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  SCRIPTURE_REF_REGEX.lastIndex = 0;

  while ((match = SCRIPTURE_REF_REGEX.exec(normalizedText)) !== null) {
    if (match.index > lastIndex) {
      parts.push(
        <React.Fragment key={`t-${lastIndex}`}>
          {renderFormattedText(normalizedText.slice(lastIndex, match.index), highlightQuery)}
        </React.Fragment>
      );
    }
    const refText = match[0];
    parts.push(
      onSelectScriptureRef ? (
        <button
          key={`s-${match.index}`}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelectScriptureRef(refText);
          }}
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

  if (lastIndex < normalizedText.length) {
    parts.push(
      <React.Fragment key={`t-${lastIndex}`}>
        {renderFormattedText(normalizedText.slice(lastIndex), highlightQuery)}
      </React.Fragment>
    );
  }

  return parts;
}
