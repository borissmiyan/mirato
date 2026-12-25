import React from 'react';
import { ChevronRight, Layers, Languages, LibraryBig, Hash, CheckCircle2 } from 'lucide-react';
import { cn } from '@/core/utils/cn';
import { useTranslation } from 'react-i18next';
import { Translation, Book } from '@/core/types/bible';
import { RemoteOverrides } from './RemoteOverrides';
import { RemoteBibleSearchBar } from './RemoteBibleSearch';

export type BibleBrowserStage = 'TRANSLATION' | 'SELECT_PARALLEL' | 'BOOK' | 'CHAPTER' | 'VERSE';

interface BibleBrowserHeaderProps {
  currentStage: BibleBrowserStage;
  isSelectingParallel: boolean;
  selectedTranslation: Translation | null;
  secondTranslation: Translation | null;
  selectedBook: Book | null;
  selectedChapter: number | null;
  isSelectMode: boolean;
  isParallelMode: boolean;
  searchQuery: string;
  activeOverride?: 'blackout' | 'whiteout' | 'logo' | null;
  activeLogoUrl?: string;
  onOverrideToggle?: (type: 'blackout' | 'whiteout' | 'logo') => void;
  onSearchQueryChange: (q: string) => void;
  onResetToTranslation: () => void;
  onResetToBook: () => void;
  onResetToChapter: () => void;
  onToggleSelectMode: () => void;
  onToggleParallelMode: () => void;
}

export const BibleBrowserHeader: React.FC<BibleBrowserHeaderProps> = ({
  currentStage,
  isSelectingParallel,
  selectedTranslation,
  secondTranslation,
  selectedBook,
  selectedChapter,
  isSelectMode,
  isParallelMode,
  searchQuery,
  activeOverride,
  activeLogoUrl,
  onOverrideToggle,
  onSearchQueryChange,
  onResetToTranslation,
  onResetToBook,
  onResetToChapter,
  onToggleSelectMode,
  onToggleParallelMode,
}) => {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col gap-3 mb-4 shrink-0">
      {onOverrideToggle && (
        <RemoteOverrides
          activeOverride={activeOverride}
          activeLogoUrl={activeLogoUrl}
          onOverrideToggle={onOverrideToggle}
          className="mb-1"
        />
      )}
      <RemoteBibleSearchBar query={searchQuery} onQueryChange={onSearchQueryChange} loading={false} />
      {searchQuery.trim().length === 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={onResetToTranslation}
            className={cn(
              'flex items-center gap-2 px-3.5 py-2 rounded-xl border transition-all shrink-0 apple-press cursor-pointer',
              currentStage === 'TRANSLATION' || isSelectingParallel
                ? 'bg-accent/15 border-accent/40 text-accent font-bold'
                : 'bg-stone-900/60 border-white/5 text-stone-400 font-medium'
            )}
          >
            <Languages size={14} />
            <span className="text-[10px] uppercase tracking-widest">{selectedTranslation?.id || t('remote.bible')}</span>
          </button>

          {selectedTranslation && !isSelectingParallel && (
            <>
              <ChevronRight size={12} className="text-stone-700 shrink-0" />
              <button
                type="button"
                onClick={onResetToBook}
                className={cn(
                  'flex items-center gap-2 px-3.5 py-2 rounded-xl border transition-all shrink-0 apple-press cursor-pointer',
                  currentStage === 'BOOK'
                    ? 'bg-accent/15 border-accent/40 text-accent font-bold'
                    : 'bg-stone-900/60 border-white/5 text-stone-400 font-medium'
                )}
              >
                <LibraryBig size={14} />
                <span className="text-[10px] uppercase tracking-widest truncate max-w-[90px]">{selectedBook?.name || t('remote.books')}</span>
              </button>
            </>
          )}

          {selectedBook && !isSelectingParallel && (
            <>
              <ChevronRight size={12} className="text-stone-700 shrink-0" />
              <button
                type="button"
                onClick={onResetToChapter}
                className={cn(
                  'flex items-center gap-2 px-3.5 py-2 rounded-xl border transition-all shrink-0 apple-press cursor-pointer',
                  currentStage === 'CHAPTER'
                    ? 'bg-accent/15 border-accent/40 text-accent font-bold'
                    : 'bg-stone-900/60 border-white/5 text-stone-400 font-medium'
                )}
              >
                <Hash size={14} />
                <span className="text-[10px] uppercase tracking-widest">{selectedChapter || t('remote.chapters_short')}</span>
              </button>
            </>
          )}
        </div>
      )}

      {searchQuery.trim().length === 0 && currentStage === 'VERSE' && (
        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onToggleSelectMode}
              className={cn(
                'flex items-center gap-2 px-3.5 py-2 rounded-xl border transition-all apple-press cursor-pointer',
                isSelectMode
                  ? 'bg-accent text-accent-foreground border-accent font-bold shadow-md'
                  : 'bg-stone-900/60 border-white/5 text-stone-400 font-medium'
              )}
            >
              <CheckCircle2 size={15} />
              <span className="text-[10px] uppercase tracking-widest">{t('remote.select')}</span>
            </button>
            <button
              type="button"
              onClick={onToggleParallelMode}
              className={cn(
                'flex items-center gap-2 px-3.5 py-2 rounded-xl border transition-all apple-press cursor-pointer',
                isParallelMode
                  ? 'bg-accent/20 border-accent/40 text-accent font-bold'
                  : 'bg-stone-900/60 border-white/5 text-stone-400 font-medium'
              )}
            >
              <Layers size={15} />
              <span className="text-[10px] uppercase tracking-widest overflow-hidden whitespace-nowrap">
                {secondTranslation && isParallelMode ? secondTranslation.id : t('remote.parallel')}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
