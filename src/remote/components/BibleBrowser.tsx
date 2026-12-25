import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Translation, Book, Verse } from '@/core/types/bible';
import { RemoteBibleSearchResults } from './RemoteBibleSearch';
import { BibleBrowserHeader, BibleBrowserStage } from './BibleBrowserHeader';
import { BibleBrowserStageList } from './BibleBrowserStageList';
import { BibleVerseList } from './BibleVerseList';

interface IBibleBrowserProps {
  onSelect: (verse: Verse | Verse[]) => void;
  onQuery: (type: string, payload: Record<string, unknown>) => Promise<unknown[]>;
  onCommand?: (command: string, payload?: Record<string, unknown>) => void;
  activeOverride?: 'blackout' | 'whiteout' | 'logo' | null;
  activeLogoUrl?: string;
  onOverrideToggle?: (type: 'blackout' | 'whiteout' | 'logo') => void;
}

export const BibleBrowser: React.FC<IBibleBrowserProps> = ({
  onSelect,
  onQuery,
  onCommand,
  activeOverride,
  activeLogoUrl,
  onOverrideToggle,
}) => {
  const [translations, setTranslations] = useState<Translation[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [chapters, setChapters] = useState<number[]>([]);
  const [verses, setVerses] = useState<Verse[]>([]);
  const [parallelVerses, setParallelVerses] = useState<Record<number, Verse>>({});

  const [selectedTranslation, setSelectedTranslation] = useState<Translation | null>(null);
  const [secondTranslation, setSecondTranslation] = useState<Translation | null>(null);
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [selectedChapter, setSelectedChapter] = useState<number | null>(null);

  const [loading, setLoading] = useState(false);
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selectedVerseItems, setSelectedVerseItems] = useState<Verse[]>([]);
  const [isParallelMode, setIsParallelMode] = useState(false);
  const [isSelectingParallel, setIsSelectingParallel] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [books, chapters, verses, translations]);

  const loadTranslations = useCallback(async () => {
    setLoading(true);
    try {
      const results = await onQuery('GET_TRANSLATIONS', {});
      setTranslations(results as Translation[]);
    } catch (err) {
      console.error('Failed to load translations:', err);
    } finally {
      setLoading(false);
    }
  }, [onQuery]);

  useEffect(() => {
    loadTranslations();
  }, [loadTranslations]);

  const handleSelectChapter = async (chap: number, overridenParallel?: Translation) => {
    if (!selectedTranslation || !selectedBook) return;
    setLoading(true);
    setSelectedChapter(chap);

    try {
      const results = await onQuery('GET_VERSES', {
        translationId: selectedTranslation.id,
        bookId: selectedBook.bookId,
        chapter: chap,
      });
      setVerses(results as Verse[]);

      const parallelTarget = overridenParallel || secondTranslation;
      if ((isParallelMode || overridenParallel) && parallelTarget) {
        const pResults = await onQuery('GET_VERSES', {
          translationId: parallelTarget.id,
          bookId: selectedBook.bookId,
          chapter: chap,
        });
        const pMap: Record<number, Verse> = {};
        (pResults as Verse[]).forEach(v => { pMap[v.verseNumber] = v; });
        setParallelVerses(pMap);
      }
    } catch (err) {
      console.error('Failed to load chapter verses:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectTranslation = async (trans: Translation) => {
    if (isSelectingParallel) {
      setSecondTranslation(trans);
      setIsSelectingParallel(false);
      setIsParallelMode(true);
      onCommand?.('BIBLE_PARALLEL_SELECT', { translationId: trans.id });
      if (selectedChapter) handleSelectChapter(selectedChapter, trans);
      return;
    }

    setLoading(true);
    try {
      setSelectedTranslation(trans);
      onCommand?.('BIBLE_TRANSLATION_SELECT', { translationId: trans.id });
      const results = await onQuery('GET_BOOKS', { translationId: trans.id });
      setBooks(results as Book[]);
    } catch (err) {
      console.error('Failed to load books:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectBook = (book: Book) => {
    setSelectedBook(book);
    const rawCount = 'chaptersCount' in book && typeof (book as { chaptersCount?: unknown }).chaptersCount === 'number'
      ? (book as { chaptersCount: number }).chaptersCount
      : undefined;
    const chapCount = book.chapters?.length || rawCount || 50;
    setChapters(Array.from({ length: chapCount }, (_, i) => i + 1));
  };

  const toggleVerse = (verse: Verse) => {
    if (!isSelectMode) {
      onSelect(verse);
      return;
    }
    setSelectedVerseItems(prev => {
      const exists = prev.find(v => v.id === verse.id);
      if (exists) return prev.filter(v => v.id !== verse.id);
      return [...prev, verse].sort((a, b) => a.verseNumber - b.verseNumber);
    });
  };

  const handleProjectSelected = () => {
    if (selectedVerseItems.length > 0) {
      onSelect(selectedVerseItems);
    }
  };

  const currentStage: BibleBrowserStage = useMemo(() => {
    if (isSelectingParallel) return 'SELECT_PARALLEL';
    if (!selectedTranslation) return 'TRANSLATION';
    if (!selectedBook) return 'BOOK';
    if (selectedChapter === null) return 'CHAPTER';
    return 'VERSE';
  }, [selectedTranslation, selectedBook, selectedChapter, isSelectingParallel]);

  return (
    <div className="flex-1 min-h-0 flex flex-col w-full pt-2 relative">
      <BibleBrowserHeader
        currentStage={currentStage}
        isSelectingParallel={isSelectingParallel}
        selectedTranslation={selectedTranslation}
        secondTranslation={secondTranslation}
        selectedBook={selectedBook}
        selectedChapter={selectedChapter}
        isSelectMode={isSelectMode}
        isParallelMode={isParallelMode}
        searchQuery={searchQuery}
        activeOverride={activeOverride}
        activeLogoUrl={activeLogoUrl}
        onOverrideToggle={onOverrideToggle}
        onSearchQueryChange={setSearchQuery}
        onResetToTranslation={() => {
          setSelectedTranslation(null);
          setSelectedBook(null);
          setSelectedChapter(null);
          setVerses([]);
          setIsSelectingParallel(false);
        }}
        onResetToBook={() => {
          setSelectedBook(null);
          setSelectedChapter(null);
          setVerses([]);
        }}
        onResetToChapter={() => {
          setSelectedChapter(null);
          setVerses([]);
        }}
        onToggleSelectMode={() => setIsSelectMode(prev => !prev)}
        onToggleParallelMode={() => {
          if (!secondTranslation) {
            setIsSelectingParallel(true);
          } else {
            const nextVal = !isParallelMode;
            setIsParallelMode(nextVal);
            if (nextVal && selectedChapter) handleSelectChapter(selectedChapter);
          }
        }}
      />

      {searchQuery.trim().length > 0 ? (
        <RemoteBibleSearchResults
          query={searchQuery}
          onQueryChange={setSearchQuery}
          translationId={selectedTranslation?.id}
          currentBookId={selectedBook?.bookId}
          onQuery={onQuery}
          onSelectVerses={onSelect}
        />
      ) : currentStage === 'VERSE' ? (
        <BibleVerseList
          scrollRef={scrollRef}
          loading={loading}
          verses={verses}
          parallelVerses={parallelVerses}
          selectedVerseItems={selectedVerseItems}
          isSelectMode={isSelectMode}
          isParallelMode={isParallelMode}
          secondTranslation={secondTranslation}
          onToggleVerse={toggleVerse}
          onClearParallel={() => {
            setIsParallelMode(false);
            setSecondTranslation(null);
            onCommand?.('BIBLE_PARALLEL_SELECT', { translationId: null });
          }}
          onProjectSelected={handleProjectSelected}
        />
      ) : (
        <BibleBrowserStageList
          stage={currentStage}
          scrollRef={scrollRef}
          loading={loading}
          isSelectingParallel={isSelectingParallel}
          selectedTranslation={selectedTranslation}
          translations={translations}
          books={books}
          chapters={chapters}
          onSelectTranslation={handleSelectTranslation}
          onSelectBook={handleSelectBook}
          onSelectChapter={handleSelectChapter}
        />
      )}
    </div>
  );
};
