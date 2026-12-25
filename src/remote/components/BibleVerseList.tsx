import React from 'react';
import { Loader2, X, CheckCircle2 } from 'lucide-react';
import { cn } from '@/core/utils/cn';
import { useTranslation } from 'react-i18next';
import { Translation, Verse } from '@/core/types/bible';
import { Button } from '@/shared/ui/Button';

interface BibleVerseListProps {
  scrollRef: React.RefObject<HTMLDivElement | null>;
  loading: boolean;
  verses: Verse[];
  parallelVerses: Record<number, Verse>;
  selectedVerseItems: Verse[];
  isSelectMode: boolean;
  isParallelMode: boolean;
  secondTranslation: Translation | null;
  onToggleVerse: (verse: Verse) => void;
  onClearParallel: () => void;
  onProjectSelected: () => void;
}

export const BibleVerseList: React.FC<BibleVerseListProps> = ({
  scrollRef,
  loading,
  verses,
  parallelVerses,
  selectedVerseItems,
  isSelectMode,
  isParallelMode,
  secondTranslation,
  onToggleVerse,
  onClearParallel,
  onProjectSelected,
}) => {
  const { t } = useTranslation();

  return (
    <>
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pb-24 pr-1">
        {loading ? (
          <div className="flex justify-center py-20"><Loader2 className="animate-spin text-accent w-10 h-10" /></div>
        ) : (
          verses.map((v, idx) => {
            const isSelected = selectedVerseItems.some(item => item.id === v.id);
            const parallelVerse = parallelVerses[v.verseNumber];

            return (
              <div
                role="button"
                tabIndex={0}
                key={v.id}
                onClick={() => onToggleVerse(v)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onToggleVerse(v);
                  }
                }}
                className={cn(
                  'w-full p-4 border transition-all flex flex-col gap-2.5 text-left apple-press rounded-2xl group relative overflow-hidden cursor-pointer',
                  isSelected
                    ? 'bg-accent/15 border-accent/40 shadow-sm shadow-accent/10'
                    : 'bg-stone-900/50 border-white/5 hover:border-white/10'
                )}
                style={{ animationDelay: `${(idx % 12) * 25}ms`, animationFillMode: 'both' }}
              >
                <div className="flex items-start gap-3.5">
                  <span className={cn(
                    'font-black text-xs shrink-0 pt-0.5 transition-colors',
                    isSelected ? 'text-accent' : 'text-stone-500'
                  )}>
                    {v.verseNumber}
                  </span>
                  <div className="flex flex-col gap-3 w-full">
                    <span className={cn(
                      'leading-relaxed font-medium transition-colors text-sm',
                      isSelected ? 'text-white font-bold' : 'text-stone-200'
                    )}>
                      {v.text}
                    </span>

                    {isParallelMode && parallelVerse && (
                      <div className="pt-2.5 border-t border-white/5 flex flex-col gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onClearParallel();
                          }}
                          className="px-2.5 py-1 rounded-xl bg-red-500/10 text-red-400 hover:bg-red-500/20 flex items-center gap-1 transition-colors self-start mb-0.5"
                        >
                          <X size={10} />
                          <span className="text-[9px] font-black uppercase tracking-widest">{secondTranslation?.id?.toUpperCase()}</span>
                        </button>
                        <span className="text-stone-400 font-medium italic leading-relaxed text-xs">
                          {parallelVerse.text}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
                {isSelectMode && isSelected && (
                  <div className="absolute top-3.5 right-3.5 text-accent animate-in zoom-in-50 duration-200">
                    <CheckCircle2 size={16} fill="currentColor" className="text-accent-foreground" />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {isSelectMode && selectedVerseItems.length > 0 && (
        <div className="absolute bottom-4 left-0 right-0 z-50 px-4 animate-in slide-in-from-bottom-6 duration-300">
          <Button
            variant="primary"
            size="lg"
            className="w-full h-14 justify-center uppercase tracking-[0.2em] text-xs font-black shadow-2xl"
            onClick={onProjectSelected}
          >
            {selectedVerseItems.length === 1
              ? t('remote.project_verse')
              : t('remote.project_verses', { count: selectedVerseItems.length })}
          </Button>
        </div>
      )}
    </>
  );
};
