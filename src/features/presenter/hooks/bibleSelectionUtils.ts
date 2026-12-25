import { BOOK_ORDER } from '@/core/data/bookData';
import { Verse, ICanvasSlide, ISlide, IPresentationFile, Translation, Book } from '@/core/types';

export interface UseBibleSelectionReturn {
  selectedTranslationId: string;
  setSelectedTranslationId: React.Dispatch<React.SetStateAction<string>>;
  secondTranslationId: string | null;
  setSecondTranslationId: React.Dispatch<React.SetStateAction<string | null>>;
  selectedBookId: string;
  setSelectedBookId: React.Dispatch<React.SetStateAction<string>>;
  selectedChapter: number;
  setSelectedChapter: React.Dispatch<React.SetStateAction<number>>;
  selectedVerseNumbers: number[];
  setSelectedVerseNumbers: React.Dispatch<React.SetStateAction<number[]>>;
  lastClickedVerseNumber: number | null;
  setLastClickedVerseNumber: React.Dispatch<React.SetStateAction<number | null>>;
  insertMode: 'single' | 'multiple';
  setInsertMode: React.Dispatch<React.SetStateAction<'single' | 'multiple'>>;
  showSecondTranslation: boolean;
  setShowSecondTranslation: React.Dispatch<React.SetStateAction<boolean>>;
  carouselIndex: number;
  setCarouselIndex: React.Dispatch<React.SetStateAction<number>>;
  translations: Translation[];
  sortedBooks: Book[];
  versesInChapter: Verse[];
  chaptersCount: number;
  selectedVerses: Verse[];
  secondTranslationVerse: Verse | null;
  secondTranslationVerses: Verse[];
}

export function sortBibleBooks(books: Book[]): Book[] {
  return [...books].sort((a, b) => {
    const orderA = BOOK_ORDER.find(o => o.id === a.bookId)?.order || 99;
    const orderB = BOOK_ORDER.find(o => o.id === b.bookId)?.order || 99;
    return orderA - orderB;
  });
}

export interface ParsedSlideBibleSelection {
  translationId?: string;
  bookId?: string;
  chapter?: number;
  secondTranslationId?: string;
  verseNumbers?: number[];
}

export function parseSlideBibleSelection(
  presentation: IPresentationFile | null | undefined,
  slideId?: string
): ParsedSlideBibleSelection | null {
  if (!slideId || !presentation?.slides) return null;
  const slide = presentation.slides.find((s: ISlide) => s.id === slideId);
  if (!slide || slide.type !== 'normal') return null;

  const vars = (slide as ICanvasSlide).content.variables;
  const result: ParsedSlideBibleSelection = {};

  if (vars.translationId) result.translationId = String(vars.translationId);
  if (vars.bookId) result.bookId = String(vars.bookId);
  if (vars.chapter) result.chapter = Number(vars.chapter);
  if (vars.secondTranslationId) result.secondTranslationId = String(vars.secondTranslationId);

  if (vars.verseStart) {
    const start = Number(vars.verseStart);
    const end = vars.verseEnd ? Number(vars.verseEnd) : start;
    const range: number[] = [];
    for (let i = start; i <= end; i++) range.push(i);
    result.verseNumbers = range;
  } else if (vars.verses) {
    try {
      result.verseNumbers = JSON.parse(String(vars.verses));
    } catch {
      result.verseNumbers = [];
    }
  }

  return result;
}
