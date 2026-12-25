import React from 'react';
import { Verse } from '@/core/types';
import { cn } from '@/core/utils/cn';
import { processVerseText } from '@/core/utils/markdownUtils';

const INLINE_MD_RE = /(\*\*[^*]+\*\*|\*[^*]+\*|_[^_]+_)/g;

/** Fast inline verse renderer (**bold**, *italic*, [n] notes) without full remark/rehype AST parsing per row. */
function renderInlineVerse(text: string, isActive: boolean): React.ReactNode {
  if (!text) return null;
  if (!text.includes('*') && !text.includes('_')) {
    return processVerseText(text);
  }
  const parts = text.split(INLINE_MD_RE);
  if (parts.length === 1) return processVerseText(text);

  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <span key={idx} className={cn('font-bold', isActive ? 'text-accent' : 'text-stone-100')}>
          {processVerseText(part.slice(2, -2))}
        </span>
      );
    }
    if (((part.startsWith('*') && part.endsWith('*')) || (part.startsWith('_') && part.endsWith('_'))) && part.length > 2) {
      return (
        <em key={idx} className="italic opacity-90">
          {processVerseText(part.slice(1, -1))}
        </em>
      );
    }
    return <React.Fragment key={idx}>{processVerseText(part)}</React.Fragment>;
  });
}

export interface VerseItemProps {
  verse: Verse;
  isActive: boolean;
  isSelected: boolean;
  onSelect: (verse: Verse, event: React.MouseEvent) => void;
  onMouseDown: (e: React.MouseEvent, verse: Verse) => void;
  onMouseEnter: (verse: Verse) => void;
  onContextMenu: (e: React.MouseEvent, verseId: number) => void;
}

export const VerseItem = React.memo(({
  verse, isActive, isSelected,
  onSelect, onMouseDown, onMouseEnter, onContextMenu,
}: VerseItemProps) => {
  const isHighlighted = isActive || isSelected;

  return (
    <button
      type="button"
      onMouseDown={(e) => {
        if (e.button === 0) e.preventDefault();
        onMouseDown(e, verse);
      }}
      onClick={(e) => {
        // Ignore keyboard-triggered clicks (Enter/Space) since global shortcuts handle Enter
        if (e.detail === 0) return;
        onSelect(verse, e);
      }}
      onMouseEnter={() => onMouseEnter(verse)}
      onContextMenu={(e) => { if (verse.id) onContextMenu(e, verse.id); }}
      className={cn(
        'group w-full text-left px-3.5 py-3 rounded-xl border transition-colors duration-150 relative focus:outline-none select-none cursor-pointer',
        isActive
          ? 'bg-stone-800 border-stone-600'
          : isSelected
            ? 'bg-[var(--surface-card-hover)] border-stone-700'
            : 'bg-[var(--surface-card)] border-stone-800/90 hover:bg-[var(--surface-card-hover)] hover:border-stone-700 [.is-dragging_&]:hover:bg-[var(--surface-card)] [.is-dragging_&]:hover:border-stone-800/90',
      )}
    >
      <div className="flex items-start gap-3 pointer-events-none">
        <span
          className={cn(
            'min-w-[28px] h-6 px-1.5 rounded-lg flex items-center justify-center shrink-0 font-mono font-bold text-[11px] border tabular-nums transition-colors mt-0.5',
            isActive
              ? 'bg-accent text-stone-950 border-accent'
              : isSelected
                ? 'bg-stone-700 text-accent border-stone-600'
                : 'bg-stone-950 text-stone-400 border-stone-800 group-hover:text-stone-200',
          )}
        >
          {verse.verseNumber}
        </span>
        <div
          className={cn(
            'flex-1 font-serif text-lg leading-relaxed transition-colors duration-150 min-w-0',
            isHighlighted ? 'text-stone-100' : 'text-stone-300 group-hover:text-stone-100',
          )}
        >
          <span>{renderInlineVerse(verse.text, isActive)}</span>
        </div>
      </div>
    </button>
  );
}, (prev, next) =>
  prev.verse.id === next.verse.id &&
  prev.verse.text === next.verse.text &&
  prev.isActive === next.isActive &&
  prev.isSelected === next.isSelected
);

VerseItem.displayName = 'VerseItem';

