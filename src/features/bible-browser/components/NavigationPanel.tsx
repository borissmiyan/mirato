import React, { useMemo, useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db';
import { useBibleStore } from '@/features/bible-browser/store/bibleStore';
import { useShallow } from 'zustand/react/shallow';
import { getBookName, getBookSection, BOOK_ORDER } from '@/core/data/bookData';
import { Book, Verse } from '@/core/types';
import { useTranslation } from 'react-i18next';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { MediaPoolPanel } from '@/features/presenter/components/media/MediaPoolPanel';

// Components
import { NavigationHeader } from './navigation/NavigationHeader';
import { SearchOverlay } from './navigation/SearchOverlay';
import { BookList } from './navigation/BookList';
import { ChapterGrid } from './navigation/ChapterGrid';
import { GraceLibPanel } from './navigation/GraceLibPanel';
import { NavigationFooter } from './navigation/NavigationFooter';
import ModePicker from './navigation/ModePicker';
import ServicePicker from '@/features/presenter/components/library/ServicePicker';
import TranslationPicker from '@/shared/ui/TranslationPicker';
import { HymnsBrowser } from '@/features/hymns/components/HymnsBrowser';
import {
  BookListSkeleton,
  ChapterGridSkeleton,
  SkeletonOverlay,
  isForceSkeletonMode,
} from '@/app/components/ModeScreenSkeletons';
import HymnalPickerModal from '@/features/hymns/components/HymnalPicker';
import { activeHymnalIdAtom, hymnModalReturnStateAtom } from '@/core/store/uiAtoms';
import { useAtom } from 'jotai';

// Hooks
import { useNavigationSearch } from '../hooks/useNavigationSearch';
import { useNavigationState } from '../hooks/useNavigationState';
import { useVerticalResize } from '../hooks/useVerticalResize';

interface NavigationPanelProps {
  onOpenSettings?: () => void;
}

const NavigationPanel: React.FC<NavigationPanelProps> = ({ onOpenSettings = () => {} }) => {
  const { i18n, t } = useTranslation();
  const lang = i18n.language?.substring(0, 2) || 'en';
  const isRu = lang === 'ru';
  
  const { 
    currentBookId, 
    currentChapter, 
    setBook, 
    setChapter, 
    setActiveVerse, 
    currentTranslationId 
  } = useBibleStore(useShallow(s => ({
    currentBookId: s.currentBookId,
    currentChapter: s.currentChapter,
    setBook: s.setBook,
    setChapter: s.setChapter,
    setActiveVerse: s.setActiveVerse,
    currentTranslationId: s.currentTranslationId
  })));

  const {
    activeService,
    activeServiceId,
    graceLibSection,
    setGraceLibSection,
    setActivePresentation
  } = usePresentationStore(useShallow(s => ({
    activeService: s.activeService,
    activeServiceId: s.activeServiceId,
    graceLibSection: s.graceLibSection,
    setGraceLibSection: s.setGraceLibSection,
    setActivePresentation: s.setActivePresentation
  })));

  const [activeHymnalId, setActiveHymnalId] = useAtom(activeHymnalIdAtom);
  const [hymnReturnState, setHymnReturnState] = useAtom(hymnModalReturnStateAtom);

  // 1. Logic Hooks
  const { 
    searchQuery, 
    setSearchQuery, 
    searchResults, 
    isSearching, 
    parseResult 
  } = useNavigationSearch(lang, currentTranslationId);

  const {
    appMode,
    setAppMode,
    isModePickerOpen,
    toggleModePicker,
    closeModePicker,
    isPickerOpen,
    setIsPickerOpen,
    triggerRect,
    handleTranslationBadgeClick
  } = useNavigationState();

  const resizer = useVerticalResize('books-chapters-split', 55, 20, 80);

  // 2. Data Fetching
  const rawBooks = useLiveQuery(
    () => db.books.where('translationId').equals(currentTranslationId).toArray(),
    [currentTranslationId]
  );
  const books = useMemo(() => rawBooks ?? [], [rawBooks]);

  const rawHymnals = useLiveQuery(() => db.hymnals.toArray());
  const hymnals = useMemo(() => (rawHymnals ?? []).filter(h => !h.isDisabled), [rawHymnals]);
  const totalHymnsCount = useMemo(() => hymnals.reduce((sum, h) => sum + (h.itemCount || 0), 0), [hymnals]);
  const currentHymnal = useMemo(
    () => (activeHymnalId === 'ALL' ? null : hymnals.find((h) => h.id === activeHymnalId) ?? null),
    [hymnals, activeHymnalId]
  );

  // Auto-select first enabled hymnal (preserving 'ALL' mode when chosen)
  React.useEffect(() => {
    if (rawHymnals === undefined) return;
    if (hymnals.length === 0) {
      if (activeHymnalId) setActiveHymnalId(null);
      return;
    }
    if (activeHymnalId === 'ALL') return;
    if (!activeHymnalId || !hymnals.some((h) => h.id === activeHymnalId)) {
      setActiveHymnalId(hymnals[0].id);
    }
  }, [rawHymnals, hymnals, activeHymnalId, setActiveHymnalId]);

  const sortedBooks = useMemo(() => {
    const booksMap = new Map();
    books.forEach(b => booksMap.set(b.bookId, b));
    
    const ordered: Book[] = [];
    const usedIds = new Set();

    BOOK_ORDER.forEach((info) => {
      const book = booksMap.get(info.id);
      if (book) {
        ordered.push(book);
        usedIds.add(info.id);
      }
    });

    books.forEach(b => {
      if (!usedIds.has(b.bookId)) ordered.push(b);
    });

    return ordered;
  }, [books]);

  const filteredBooks = useMemo(() => {
    if (!searchQuery.trim() || parseResult.type === 'keyword') return sortedBooks;

    const query = searchQuery.toLowerCase();
    const primaryItem = parseResult.items[0];
    const bookSearchPart = primaryItem?.bookId?.toLowerCase() || parseResult.originalQuery.split(/\d/)[0].trim().toLowerCase();

    return sortedBooks.filter(book => {
      const bName = getBookName(book.bookId, lang).toLowerCase();
      const bId = book.bookId.toLowerCase();
      return bName.includes(bookSearchPart) || bId.includes(bookSearchPart);
    });
  }, [sortedBooks, searchQuery, parseResult, lang]);

  const currentBook = useMemo(() => books.find(b => b.bookId === currentBookId), [books, currentBookId]);

  // 3. Callbacks
  const handleBookSelect = useCallback((bookId: string) => {
    setBook(bookId);
    const primaryItem = parseResult.items[0];
    if (primaryItem?.type === 'reference' && primaryItem.bookId === bookId && primaryItem.chapter) {
      setChapter(primaryItem.chapter);
      if (primaryItem.verse) {
        db.verses.where('[translationId+bookId+chapter]')
          .equals([currentTranslationId, bookId, primaryItem.chapter])
          .and(v => v.verseNumber === primaryItem.verse)
          .first()
          .then(v => v && setActiveVerse(v));
      }
    }
  }, [setBook, parseResult, setChapter, currentTranslationId, setActiveVerse]);

  const handleSearchResultClick = useCallback((res: { verse: Verse }) => {
    setBook(res.verse.bookId);
    setChapter(res.verse.chapter);
    setActiveVerse(res.verse);
    setSearchQuery('');
  }, [setBook, setChapter, setActiveVerse, setSearchQuery]);

  const handleServiceSelect = useCallback((id: string) => {
    usePresentationStore.getState().setActiveService(id);
  }, []);

  const handleTranslationSelect = useCallback((id: string) => {
    useBibleStore.getState().setTranslation(id);
  }, []);

  const handleClosePicker = useCallback(() => {
    setIsPickerOpen(false);
  }, [setIsPickerOpen]);

  return (
    <div ref={resizer.containerRef} className="flex flex-col h-full bg-stone-900 border-r border-white/5 relative z-20 @container">
      <NavigationHeader
        appMode={appMode}
        isModePickerOpen={isModePickerOpen}
        onToggleModePicker={toggleModePicker}
        onCloseModePicker={closeModePicker}
        onSetAppMode={setAppMode}
        onOpenSettings={onOpenSettings}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
      />

      <div className="flex-1 flex flex-col min-h-0 relative">
        {/* Search Results Overlay */}
        {parseResult.type === 'keyword' && parseResult.originalQuery.length >= 2 && (
          <SearchOverlay
            isSearching={isSearching}
            searchResults={searchResults}
            onResultClick={handleSearchResultClick}
            lang={lang}
          />
        )}

        {/* Top Area: Book List or GraceLib Panel */}
        <div 
          style={appMode === 'hymns' ? undefined : { height: `${resizer.percent}%` }} 
          className={appMode === 'hymns' ? 'flex-1 flex flex-col min-h-0 overflow-hidden relative' : 'flex flex-col shrink-0 min-h-0 relative'}
        >
          {appMode === 'scripture' ? (
            <>
              <BookList
                books={filteredBooks}
                currentBookId={currentBookId}
                onBookSelect={handleBookSelect}
                searchQuery={searchQuery}
                lang={lang}
              />
              <SkeletonOverlay show={rawBooks === undefined || isForceSkeletonMode()} className="flex flex-col">
                <BookListSkeleton />
              </SkeletonOverlay>
            </>
          ) : appMode === 'presentation' ? (
            <GraceLibPanel
              graceLibSection={graceLibSection as 'templates' | 'presentations' | 'media'}
              onSetGraceLibSection={setGraceLibSection as (s: 'templates' | 'presentations' | 'media') => void}
            />
          ) : (
            <HymnsBrowser 
                searchQuery={searchQuery} 
                onAddHymn={(hymnPresentationId, themeId) => {
                  usePresentationStore.getState().addHymnToActivePresentation(hymnPresentationId, themeId, undefined, { mode: 'nested-hymn', includeAudio: false });
                }} 
            />
          )}
        </div>

        {/* Vertical Resizer */}
        {appMode !== 'hymns' && (
          <>
            <div
              onMouseDown={resizer.handleMouseDown}
              className="h-1 bg-white/5 hover:bg-accent/40 active:bg-accent transition-all cursor-row-resize shrink-0 flex items-center justify-center relative z-10"
            >
              <div className="absolute inset-0 -top-2 -bottom-2" />
            </div>

            <div className="flex-1 flex flex-col min-h-0 bg-stone-950/20 relative">
              {appMode === 'scripture' ? (
                <>
                  <ChapterGrid
                    currentBook={currentBook || null}
                    currentChapter={currentChapter}
                    onChapterSelect={setChapter}
                  />
                  <SkeletonOverlay show={rawBooks === undefined || isForceSkeletonMode()} className="flex flex-col bg-stone-900">
                    <ChapterGridSkeleton />
                  </SkeletonOverlay>
                </>
              ) : (
                <div className="flex-1 flex flex-col min-h-0 overflow-y-auto no-scrollbar px-3 py-4">
                  <MediaPoolPanel />
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <NavigationFooter
        appMode={appMode}
        currentTranslationId={currentTranslationId}
        currentBookId={currentBookId}
        currentChapter={currentChapter}
        activeService={activeService}
        activeHymnal={currentHymnal}
        isAllHymnals={activeHymnalId === 'ALL'}
        totalHymnsCount={totalHymnsCount}
        onBadgeClick={handleTranslationBadgeClick}
        lang={lang}
        isRu={isRu}
        isPickerOpen={isPickerOpen}
      />

      {isPickerOpen && appMode === 'presentation' && (
        <ServicePicker
          currentServiceId={activeServiceId}
          onSelect={handleServiceSelect}
          onClose={handleClosePicker}
          triggerRect={triggerRect}
        />
      )}

      {isPickerOpen && appMode === 'hymns' && triggerRect && (
        <HymnalPickerModal
          hymnals={hymnals}
          currentHymnalId={activeHymnalId}
          onSelect={setActiveHymnalId}
          onClose={handleClosePicker}
          triggerRect={triggerRect}
          onOpenInfo={(hymnal) => {
            setHymnReturnState({ isOpen: true, activeHymnalId: hymnal.id, view: 'info' });
            handleClosePicker();
          }}
          onOpenThematic={(hymnal) => {
            setHymnReturnState({ isOpen: true, activeHymnalId: hymnal.id, view: 'thematic' });
            handleClosePicker();
          }}
        />
      )}

      {isModePickerOpen && (
        <ModePicker
          appMode={appMode}
          onSetAppMode={setAppMode}
          onClose={closeModePicker}
          triggerRect={triggerRect}
        />
      )}

      {isPickerOpen && appMode === 'scripture' && (
        <TranslationPicker
          currentTranslationId={currentTranslationId}
          onSelect={handleTranslationSelect}
          onClose={handleClosePicker}
          triggerRect={triggerRect}
        />
      )}
    </div>
  );
};

export default NavigationPanel;