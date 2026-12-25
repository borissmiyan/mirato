import React, { useMemo, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpen } from 'lucide-react';
import { db } from '@/core/db';
import { useModalStore, ModalType, ModalState } from '@/core/store/modalStore';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { usePresenterStore } from '@/features/presenter/store/presenterStore';
import { getBookName } from '@/core/data/bookData';
import { Verse } from '@/core/types';
import { formatMultiVerseReference } from '@/features/bible-browser/utils/bibleUtils';
import { PickerModalShell, SearchInput } from '@/shared/ui';
import { useBibleSelection } from '../../hooks/useBibleSelection';
import { useNavigationSearch } from '@/features/bible-browser/hooks/useNavigationSearch';
import { SearchResult } from '@/features/search/services/globalSearchService';
import { BibleSelectionNavigator } from './BibleSelectionNavigator';
import { BibleSelectionPreview, BibleSelectionCarouselTray } from './BibleSelectionPreview';
import {
    BibleSelectionBadge,
    BibleSelectionFooterLeft,
    BibleSelectionFooterRight,
} from './BibleSelectionControls';
import {
    buildUpdatedBibleSlides,
    computeNextVerseSelection,
    filterBibleBooksByQuery,
} from './bibleSelectionUtils';

interface BibleSelectionModalContentProps {
    modalData: ModalState;
}

const BibleSelectionModalContent: React.FC<BibleSelectionModalContentProps> = ({ modalData }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language?.substring(0, 2) || 'en';
    const closeModal = useModalStore(s => s.closeModal);

    const slideId = modalData?.props?.slideId as string | undefined;
    const modalPresentationId = modalData?.props?.presentationId as string | undefined;
    const [hasNestedPopoverOpen, setHasNestedPopoverOpen] = useState(false);

    const {
        activePresentationId,
        selectedPresentationId,
        activePresentation,
        selectedPresentation,
        updatePresentationSlides,
        previewSlideId
    } = usePresentationStore(
        useShallow(s => ({
            activePresentationId: s.activePresentationId,
            selectedPresentationId: s.selectedPresentationId,
            activePresentation: s.activePresentation,
            selectedPresentation: s.selectedPresentation,
            updatePresentationSlides: s.updatePresentationSlides,
            previewSlideId: s.previewSlideId
        }))
    );
    const settings = usePresenterStore(s => s.settings);

    const targetPresentationId = modalPresentationId || selectedPresentationId || activePresentationId;

    const dbPresentation = useLiveQuery(
        () => targetPresentationId ? db.presentationFiles.get(targetPresentationId) : undefined,
        [targetPresentationId]
    );

    const presentation = useMemo(() => {
        if (modalPresentationId) {
            if (selectedPresentation?.id === modalPresentationId) return selectedPresentation;
            if (activePresentation?.id === modalPresentationId) return activePresentation;
        }
        if (selectedPresentation?.id === selectedPresentationId) return selectedPresentation;
        if (activePresentation?.id === activePresentationId) return activePresentation;
        return dbPresentation;
    }, [modalPresentationId, selectedPresentation, selectedPresentationId, activePresentation, activePresentationId, dbPresentation]);

    const bible = useBibleSelection(presentation, slideId);
    const {
        lastClickedVerseNumber,
        setSelectedVerseNumbers,
        setLastClickedVerseNumber,
        selectedVerses,
        selectedVerseNumbers,
        selectedBookId,
        selectedChapter,
        selectedTranslationId,
        secondTranslationId,
        secondTranslationVerse,
        secondTranslationVerses,
        insertMode,
    } = bible;

    const {
        searchQuery,
        setSearchQuery,
        searchResults,
        isSearching,
        parseResult,
    } = useNavigationSearch(lang, selectedTranslationId);

    const filteredBooks = useMemo(
        () => filterBibleBooksByQuery(bible.sortedBooks, searchQuery, parseResult, lang),
        [bible.sortedBooks, searchQuery, parseResult, lang]
    );

    const currentBook = useMemo(
        () => bible.sortedBooks.find(b => b.bookId === selectedBookId) ?? null,
        [bible.sortedBooks, selectedBookId]
    );

    const handleBookSelect = useCallback((bookId: string) => {
        bible.setSelectedBookId(bookId);
        const primaryItem = parseResult.items[0];
        if (primaryItem?.type === 'reference' && primaryItem.bookId === bookId && primaryItem.chapter) {
            bible.setSelectedChapter(primaryItem.chapter);
            bible.setSelectedVerseNumbers(primaryItem.verse ? [primaryItem.verse] : []);
            return;
        }
        bible.setSelectedChapter(1);
        bible.setSelectedVerseNumbers([]);
    }, [bible, parseResult]);

    const handleSearchResultClick = useCallback((res: SearchResult) => {
        bible.setSelectedBookId(res.verse.bookId);
        bible.setSelectedChapter(res.verse.chapter);
        bible.setSelectedVerseNumbers([res.verse.verseNumber]);
        setSearchQuery('');
    }, [bible, setSearchQuery]);

    const handleChapterSelect = useCallback((chapter: number) => {
        bible.setSelectedChapter(chapter);
        bible.setSelectedVerseNumbers([]);
    }, [bible]);

    const handleSelectPrimaryTranslation = useCallback((trId: string) => {
        bible.setSelectedTranslationId(trId);
        bible.setSelectedBookId('');
        bible.setSelectedChapter(1);
        bible.setSelectedVerseNumbers([]);
    }, [bible]);

    const handleSelectSecondTranslation = useCallback((trId: string | null) => {
        bible.setSecondTranslationId(trId);
        bible.setShowSecondTranslation(Boolean(trId));
    }, [bible]);

    const handleVerseClick = useCallback((v: Verse, e: React.MouseEvent) => {
        setSelectedVerseNumbers(prev =>
            computeNextVerseSelection(prev, v.verseNumber, lastClickedVerseNumber, e.shiftKey, e.metaKey || e.ctrlKey)
        );
        setLastClickedVerseNumber(v.verseNumber);
    }, [lastClickedVerseNumber, setSelectedVerseNumbers, setLastClickedVerseNumber]);

    const handleApply = useCallback(async () => {
        if (!targetPresentationId || !presentation || selectedVerses.length === 0) return;

        const newSlides = buildUpdatedBibleSlides({
            existingSlides: presentation.slides || [],
            slideId,
            previewSlideId,
            insertBefore: modalData?.props?.insertBefore as boolean | undefined,
            insertMode,
            selectedVerses,
            selectedVerseNumbers,
            selectedBookId,
            selectedTranslationId,
            selectedChapter,
            lang,
            secondTranslationId,
            secondTranslationVerse,
            secondTranslationVerses,
        });

        await updatePresentationSlides(targetPresentationId, newSlides);
        closeModal(ModalType.BIBLE_SELECTION);
    }, [
        presentation, targetPresentationId, selectedVerses,
        selectedVerseNumbers, selectedBookId, selectedChapter,
        selectedTranslationId, secondTranslationId, secondTranslationVerse,
        secondTranslationVerses, slideId, insertMode, lang,
        previewSlideId, modalData?.props?.insertBefore,
        updatePresentationSlides, closeModal
    ]);

    const handleClose = useCallback(() => {
        closeModal(ModalType.BIBLE_SELECTION);
    }, [closeModal]);

    const handleModalKeyDown = useCallback((e: KeyboardEvent) => {
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && selectedVerses.length > 0) {
            e.preventDefault();
            handleApply();
        }
    }, [handleApply, selectedVerses.length]);

    const referenceText = useMemo(() => {
        if (bible.selectedVerses.length === 0) return '';
        const bookName = getBookName(bible.selectedBookId, lang);
        return formatMultiVerseReference(bible.selectedVerses, bookName, lang);
    }, [bible.selectedVerses, bible.selectedBookId, lang]);

    const showCarousel = bible.insertMode === 'multiple' && bible.selectedVerses.length > 1;
    const totalSlidesCount = showCarousel ? bible.selectedVerses.length : (bible.selectedVerses.length > 0 ? 1 : 0);
    const clampedCarouselIndex = Math.min(bible.carouselIndex, Math.max(0, bible.selectedVerses.length - 1));
    const secondTranslationName = secondTranslationId
        ? bible.translations.find(tr => tr.id === secondTranslationId)?.name
        : null;

    return (
        <PickerModalShell
            isOpen={true}
            onClose={handleClose}
            onKeyDown={handleModalKeyDown}
            disableEscapeClose={hasNestedPopoverOpen}
            sidebarWidthClassName="w-[500px]"
            sidebarIcon={<BookOpen className="w-4 h-4" />}
            sidebarTitle={slideId ? t('edit_verse', 'Редактировать стих') : t('add_bible_verse', 'Вставить стих')}
            sidebarHeaderExtra={
                <SearchInput
                    size="xs"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onClear={() => setSearchQuery('')}
                    placeholder={t('search.placeholder', 'Поиск книги, главы или текста...')}
                />
            }
            sidebarBody={
                <BibleSelectionNavigator
                    filteredBooks={filteredBooks}
                    currentBook={currentBook}
                    selectedBookId={selectedBookId}
                    selectedChapter={selectedChapter}
                    bookSearchQuery={searchQuery}
                    lang={lang}
                    versesInChapter={bible.versesInChapter}
                    selectedVerseNumbers={bible.selectedVerseNumbers}
                    selectedTranslationId={selectedTranslationId}
                    secondTranslationId={secondTranslationId}
                    showSearchOverlay={parseResult.type === 'keyword' && parseResult.originalQuery.length >= 2}
                    isSearching={isSearching}
                    searchResults={searchResults}
                    onSearchResultClick={handleSearchResultClick}
                    onBookSelect={handleBookSelect}
                    onChapterSelect={handleChapterSelect}
                    onVerseClick={handleVerseClick}
                    onSelectPrimaryTranslation={handleSelectPrimaryTranslation}
                    onSelectSecondTranslation={handleSelectSecondTranslation}
                    onPopoverOpenChange={setHasNestedPopoverOpen}
                />
            }
            contentTitle={referenceText || t('select_verse_preview', 'Выберите стихи для просмотра')}
            contentBadge={
                <BibleSelectionBadge
                    totalSlidesCount={totalSlidesCount}
                    secondTranslationName={secondTranslationName}
                />
            }
            preview={
                <BibleSelectionPreview
                    selectedVerses={bible.selectedVerses}
                    secondTranslationId={bible.secondTranslationId}
                    secondTranslationVerse={bible.secondTranslationVerse}
                    secondTranslationVerses={bible.secondTranslationVerses}
                    insertMode={bible.insertMode}
                    carouselIndex={clampedCarouselIndex}
                    settings={settings}
                />
            }
            tray={
                showCarousel ? (
                    <BibleSelectionCarouselTray
                        selectedVerses={bible.selectedVerses}
                        selectedChapter={bible.selectedChapter}
                        clampedCarouselIndex={clampedCarouselIndex}
                        setCarouselIndex={bible.setCarouselIndex}
                    />
                ) : undefined
            }
            footerLeft={
                <BibleSelectionFooterLeft
                    slideId={slideId}
                    insertMode={bible.insertMode}
                    referenceText={referenceText}
                    onChangeInsertMode={bible.setInsertMode}
                />
            }
            footerRight={
                <BibleSelectionFooterRight
                    slideId={slideId}
                    insertMode={bible.insertMode}
                    selectedVersesCount={bible.selectedVerses.length}
                    onApply={handleApply}
                />
            }
        />
    );
};

const BibleSelectionModal: React.FC = () => {
    const modalData = useModalStore(
        useShallow(s => [...s.stack].reverse().find(m => m.id === ModalType.BIBLE_SELECTION))
    );
    if (!modalData) return null;
    return <BibleSelectionModalContent modalData={modalData} />;
};

export default BibleSelectionModal;
