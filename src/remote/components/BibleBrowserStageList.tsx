import React from 'react';
import { ChevronRight, Loader2, Languages, LibraryBig } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Translation, Book } from '@/core/types/bible';

interface BibleBrowserStageListProps {
  stage: 'TRANSLATION' | 'SELECT_PARALLEL' | 'BOOK' | 'CHAPTER';
  scrollRef: React.RefObject<HTMLDivElement | null>;
  loading: boolean;
  isSelectingParallel: boolean;
  selectedTranslation: Translation | null;
  translations: Translation[];
  books: Book[];
  chapters: number[];
  onSelectTranslation: (trans: Translation) => void;
  onSelectBook: (book: Book) => void;
  onSelectChapter: (chap: number) => void;
}

export const BibleBrowserStageList: React.FC<BibleBrowserStageListProps> = ({
  stage,
  scrollRef,
  loading,
  isSelectingParallel,
  selectedTranslation,
  translations,
  books,
  chapters,
  onSelectTranslation,
  onSelectBook,
  onSelectChapter,
}) => {
  const { t } = useTranslation();

  if (stage === 'TRANSLATION' || stage === 'SELECT_PARALLEL') {
    const title = isSelectingParallel ? t('remote.select_parallel') : t('remote.select_translation');
    return (
      <>
        <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-accent/60 mb-3 px-1">{title}</h2>
        {loading ? (
          <div className="flex-1 flex items-center justify-center p-20"><Loader2 className="animate-spin text-accent w-10 h-10" /></div>
        ) : (
          <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 gap-2.5 pb-20">
            {translations
              .filter(tr => !isSelectingParallel || tr.id !== selectedTranslation?.id)
              .map((tr, idx) => (
                <button
                  type="button"
                  key={tr.id}
                  onClick={() => onSelectTranslation(tr)}
                  className="w-full p-4 bg-stone-900 border border-white/5 rounded-2xl flex items-center justify-between apple-press transition-all cursor-pointer animate-in fade-in slide-in-from-bottom-2"
                  style={{ animationDelay: `${idx * 40}ms`, animationFillMode: 'both' }}
                >
                  <div className="flex items-center gap-4">
                    <div className="w-11 h-11 bg-stone-950/60 rounded-xl flex items-center justify-center border border-white/5">
                      <Languages size={20} className="text-accent" />
                    </div>
                    <div className="text-left">
                      <p className="text-[10px] font-black uppercase tracking-[0.2em] text-accent/70 mb-0.5">{tr.id.toUpperCase()}</p>
                      <span className="font-bold text-base text-stone-100">{tr.name}</span>
                    </div>
                  </div>
                  <ChevronRight size={18} className="text-stone-600" />
                </button>
              ))}
          </div>
        )}
      </>
    );
  }

  if (stage === 'BOOK') {
    return (
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 gap-2.5 pb-20 align-top content-start">
        {books.map((b, idx) => (
          <button
            type="button"
            key={b.id}
            onClick={() => onSelectBook(b)}
            className="w-full p-4 bg-stone-900 border border-white/5 rounded-2xl flex items-center justify-between apple-press transition-all cursor-pointer animate-in fade-in slide-in-from-bottom-2 group"
            style={{ animationDelay: `${(idx % 20) * 15}ms`, animationFillMode: 'both' }}
          >
            <div className="flex items-center gap-4">
              <div className="w-11 h-11 bg-stone-950/60 rounded-xl flex items-center justify-center border border-white/5">
                <LibraryBig size={20} className="text-stone-400 group-active:text-accent transition-colors" />
              </div>
              <div className="text-left">
                <span className="font-bold text-base text-stone-100 uppercase tracking-tight">{b.name}</span>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-stone-500 mt-0.5">
                  {t('remote.chapters_count', {
                    count: b.chapters?.length || ('chaptersCount' in b && typeof (b as { chaptersCount?: unknown }).chaptersCount === 'number' ? (b as { chaptersCount: number }).chaptersCount : 0),
                    defaultValue: '{{count}} Chapters',
                  })}
                </p>
              </div>
            </div>
            <ChevronRight size={18} className="text-stone-600" />
          </button>
        ))}
      </div>
    );
  }

  return (
    <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto grid grid-cols-4 gap-2.5 pb-20 content-start">
      {chapters.map((c, idx) => (
        <button
          type="button"
          key={c}
          onClick={() => onSelectChapter(c)}
          className="aspect-square bg-stone-900 border border-white/5 rounded-2xl flex items-center justify-center font-bold text-xl active:bg-accent active:text-accent-foreground apple-press transition-all text-stone-300 animate-in fade-in zoom-in-95 cursor-pointer"
          style={{ animationDelay: `${(idx % 20) * 15}ms`, animationFillMode: 'both' }}
        >
          {c}
        </button>
      ))}
    </div>
  );
};
