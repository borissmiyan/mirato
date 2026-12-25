import { useState, useMemo, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db';
import { IPresentationFile } from '@/core/types';
import {
  UseBibleSelectionReturn,
  sortBibleBooks,
  parseSlideBibleSelection,
} from './bibleSelectionUtils';

export type { UseBibleSelectionReturn };

/**
 * Hook to manage the state and data for Bible selection in modals.
 */
export function useBibleSelection(presentation: IPresentationFile | null | undefined, slideId?: string): UseBibleSelectionReturn {
  // 1. Selection State
  const [selectedTranslationId, setSelectedTranslationId] = useState<string>('');
  const [secondTranslationId, setSecondTranslationId] = useState<string | null>(null);
  const [selectedBookId, setSelectedBookId] = useState<string>('');
  const [selectedChapter, setSelectedChapter] = useState<number>(1);
  const [selectedVerseNumbers, setSelectedVerseNumbers] = useState<number[]>([]);
  const [lastClickedVerseNumber, setLastClickedVerseNumber] = useState<number | null>(null);
  const [insertMode, setInsertMode] = useState<'single' | 'multiple'>('single');
  const [showSecondTranslation, setShowSecondTranslation] = useState(false);
  const [carouselIndex, setCarouselIndex] = useState(0);

  // 2. Data Queries
  const liveTranslations = useLiveQuery(() => db.translations.toArray());
  const translations = useMemo(() => liveTranslations || [], [liveTranslations]);

  const liveBooks = useLiveQuery(
    () => db.books.where('translationId').equals(selectedTranslationId || '').toArray(),
    [selectedTranslationId]
  );
  const sortedBooks = useMemo(() => sortBibleBooks(liveBooks || []), [liveBooks]);

  const liveVersesInChapter = useLiveQuery(async () => {
    if (!selectedTranslationId || !selectedBookId) return [];
    return await db.verses
      .where('[translationId+bookId+chapter]')
      .equals([selectedTranslationId, selectedBookId, selectedChapter])
      .toArray();
  }, [selectedTranslationId, selectedBookId, selectedChapter]);
  const versesInChapter = useMemo(() => liveVersesInChapter || [], [liveVersesInChapter]);

  const chaptersCount = useMemo(() => {
    const book = sortedBooks.find(b => b.bookId === selectedBookId);
    return book?.chapters?.length || 150;
  }, [sortedBooks, selectedBookId]);

  const selectedVerses = useMemo(() => {
    return versesInChapter
      .filter(v => selectedVerseNumbers.includes(v.verseNumber))
      .sort((a, b) => a.verseNumber - b.verseNumber);
  }, [versesInChapter, selectedVerseNumbers]);

  const selectedVersesKey = selectedVerses.map(v => `${v.bookId}:${v.chapter}:${v.verseNumber}`).join(',');

  const secondTranslationVerse = useLiveQuery(async () => {
    if (!secondTranslationId || selectedVerses.length !== 1) return null;
    const primaryVerse = selectedVerses[0];
    if (!primaryVerse) return null;
    return await db.verses
      .where('[translationId+bookId+chapter]')
      .equals([secondTranslationId, primaryVerse.bookId, primaryVerse.chapter])
      .and(v => v.verseNumber === primaryVerse.verseNumber)
      .first();
  }, [secondTranslationId, selectedVersesKey]) || null;

  const secondTranslationVerses = useLiveQuery(async () => {
    if (!secondTranslationId || selectedVerses.length <= 1) return [];
    const firstVerse = selectedVerses[0];
    if (!firstVerse) return [];
    const allSecondVerses = await db.verses
      .where('[translationId+bookId+chapter]')
      .equals([secondTranslationId, firstVerse.bookId, firstVerse.chapter])
      .filter(v => selectedVerseNumbers.includes(v.verseNumber))
      .toArray();
    return allSecondVerses.sort((a, b) => a.verseNumber - b.verseNumber);
  }, [secondTranslationId, selectedVersesKey]) || [];

  // 3. Lifecycle / Sync
  useEffect(() => {
    if (translations.length > 0 && !selectedTranslationId) {
      setSelectedTranslationId(translations[0].id);
    }
  }, [translations, selectedTranslationId]);

  useEffect(() => {
    if (sortedBooks.length > 0 && !selectedBookId) {
      setSelectedBookId(sortedBooks[0].bookId);
    }
  }, [sortedBooks, selectedBookId]);

  useEffect(() => {
    const parsed = parseSlideBibleSelection(presentation, slideId);
    if (!parsed) return;
    if (parsed.translationId) setSelectedTranslationId(parsed.translationId);
    if (parsed.bookId) setSelectedBookId(parsed.bookId);
    if (parsed.chapter !== undefined) setSelectedChapter(parsed.chapter);
    if (parsed.secondTranslationId) {
      setSecondTranslationId(parsed.secondTranslationId);
      setShowSecondTranslation(true);
    }
    if (parsed.verseNumbers) setSelectedVerseNumbers(parsed.verseNumbers);
  }, [slideId, presentation]);

  useEffect(() => {
    setCarouselIndex(0);
  }, [selectedVerseNumbers.length, insertMode]);

  return {
    selectedTranslationId, setSelectedTranslationId,
    secondTranslationId, setSecondTranslationId,
    selectedBookId, setSelectedBookId,
    selectedChapter, setSelectedChapter,
    selectedVerseNumbers, setSelectedVerseNumbers,
    lastClickedVerseNumber, setLastClickedVerseNumber,
    insertMode, setInsertMode,
    showSecondTranslation, setShowSecondTranslation,
    carouselIndex, setCarouselIndex,
    translations,
    sortedBooks,
    versesInChapter,
    chaptersCount,
    selectedVerses,
    secondTranslationVerse,
    secondTranslationVerses
  };
}
