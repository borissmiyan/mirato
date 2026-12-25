import React, { useMemo, useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db';
import { useBibleStore } from '@/features/bible-browser/store/bibleStore';
import { useShallow } from 'zustand/react/shallow';
import { Verse } from '@/core/types';
import { IHymnal } from '@/core/types/hymn';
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
import { NavigationPickers } from './NavigationPickers';
import { HymnsBrowser } from '@/features/hymns/components/HymnsBrowser';
import {
  BookListSkeleton,
  ChapterGridSkeleton,
  SkeletonOverlay,
  isForceSkeletonMode,
} from '@/app/components/ModeScreenSkeletons';
import { activeHymnalIdAtom, hymnModalReturnStateAtom } from '@/core/store/uiAtoms';
import { useAtom } from 'jotai';

// Hooks & Helpers
import { useNavigationSearch } from '../hooks/useNavigationSearch';
import { useNavigationState } from '../hooks/useNavigationState';
import { useVerticalResize } from '../hooks/useVerticalResize';
import { filterBooksByQuery, sortBooksByCanonicalOrder } from './navigationPanelHelpers';

interface NavigationPanelProps {
  onOpenSettings?: () => void;
}

const NavigationPanel: React.FC<NavigationPanelProps> = ({ onOpenSettings = () => {} }) => {
  const { i18n } = useTranslation();
  const lang = i18n.language?.substring(0, 2) || 'en';
  const isRu = lang === 'ru';

  const {
    currentBookId,
    currentChapter,
    setBook,
    setChapter,
    setActiveVerse,
    currentTranslationId,
  } = useBibleStore(useShallow(s => ({
    currentBookId: s.currentBookId,
    currentChapter: s.currentChapter,
    setBook: s.setBook,
    setChapter: s.setChapter,
    setActiveVerse: s.setActiveVerse,
    currentTranslationId: s.currentTranslationId,
  })));

  const {
    activeService,
    activeServiceId,
    graceLibSection,
    setGraceLibSection,
  } = usePresentationStore(useShallow(s => ({
    activeService: s.activeService,
    activeServiceId: s.activeServiceId,
    graceLibSection: s.graceLibSection,
    setGraceLibSection: s.setGraceLibSection,
  })));

  const [activeHymnalId, setActiveHymnalId] = useAtom(activeHymnalIdAtom);
  const [, setHymnReturnState] = useAtom(hymnModalReturnStateAtom);

  // 1. Logic Hooks
  const {
    searchQuery,
    setSearchQuery,
    searchResults,
    isSearching,
    parseResult,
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
    handleTranslationBadgeClick,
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

  const sortedBooks = useMemo(() => sortBooksByCanonicalOrder(books), [books]);
  const filteredBooks = useMemo(
    () => filterBooksByQuery(sortedBooks, searchQuery, parseResult, lang),
    [sortedBooks, searchQuery, parseResult, lang]
  );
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

  const handleOpenHymnalInfo = useCallback((hymnal: IHymnal) => {
    setHymnReturnState({ isOpen: true, activeHymnalId: hymnal.id, view: 'info' });
    handleClosePicker();
  }, [setHymnReturnState, handleClosePicker]);

  const handleOpenHymnalThematic = useCallback((hymnal: IHymnal) => {
    setHymnReturnState({ isOpen: true, activeHymnalId: hymnal.id, view: 'thematic' });
    handleClosePicker();
  }, [setHymnReturnState, handleClosePicker]);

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
        {parseResult.type === 'keyword' && parseResult.originalQuery.length >= 2 && (
          <SearchOverlay
            isSearching={isSearching}
            searchResults={searchResults}
            onResultClick={handleSearchResultClick}
            lang={lang}
          />
        )}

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

      <NavigationPickers
        appMode={appMode}
        isPickerOpen={isPickerOpen}
        isModePickerOpen={isModePickerOpen}
        triggerRect={triggerRect}
        activeServiceId={activeServiceId}
        currentTranslationId={currentTranslationId}
        activeHymnalId={activeHymnalId}
        hymnals={hymnals}
        onSetAppMode={setAppMode}
        onCloseModePicker={closeModePicker}
        onClosePicker={handleClosePicker}
        onSelectService={handleServiceSelect}
        onSelectTranslation={handleTranslationSelect}
        onSelectHymnal={setActiveHymnalId}
        onOpenHymnalInfo={handleOpenHymnalInfo}
        onOpenHymnalThematic={handleOpenHymnalThematic}
      />
    </div>
  );
};

export default NavigationPanel;
