import { getBookName } from '@/core/data/bookData';
import { Verse, ISlide, ICanvasSlide, Book } from '@/core/types';
import { formatMultiVerseReference } from '@/features/bible-browser/utils/bibleUtils';

export interface BibleSlideVariablesParams {
    verses: Verse[];
    verseNums: number[];
    selectedBookId: string;
    selectedTranslationId: string;
    selectedChapter: number;
    lang: string;
    secondTranslationId: string | null;
    secondVerse?: Verse | null;
}

export function buildBibleSlideVariables({
    verses,
    verseNums,
    selectedBookId,
    selectedTranslationId,
    selectedChapter,
    lang,
    secondTranslationId,
    secondVerse,
}: BibleSlideVariablesParams): Record<string, string | number> {
    const verseText = verses.map(v => v.text).join(' ');
    const reference = verses.length === 0
        ? ''
        : formatMultiVerseReference(verses, getBookName(selectedBookId, lang), lang);

    const base: Record<string, string | number> = {
        title: reference,
        content: verseText,
        text: verseText,
        reference,
        translationId: selectedTranslationId,
        bookId: selectedBookId,
        chapter: selectedChapter,
        verses: JSON.stringify(verseNums),
        verseStart: verseNums[0],
        verseEnd: verseNums[verseNums.length - 1],
    };

    if (secondTranslationId && secondVerse) {
        base.secondTranslationId = secondTranslationId;
        base.secondVerseText = secondVerse.text;
    }

    return base;
}

export interface BuildUpdatedBibleSlidesParams {
    existingSlides: ISlide[];
    slideId?: string;
    previewSlideId: string | null;
    insertBefore?: boolean;
    insertMode: 'single' | 'multiple';
    selectedVerses: Verse[];
    selectedVerseNumbers: number[];
    selectedBookId: string;
    selectedTranslationId: string;
    selectedChapter: number;
    lang: string;
    secondTranslationId: string | null;
    secondTranslationVerse: Verse | null;
    secondTranslationVerses: Verse[];
}

export function buildUpdatedBibleSlides({
    existingSlides,
    slideId,
    previewSlideId,
    insertBefore,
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
}: BuildUpdatedBibleSlidesParams): ISlide[] {
    const sortedSelected = [...selectedVerseNumbers].sort((a, b) => a - b);

    if (slideId) {
        const variables = buildBibleSlideVariables({
            verses: selectedVerses,
            verseNums: sortedSelected,
            selectedBookId,
            selectedTranslationId,
            selectedChapter,
            lang,
            secondTranslationId,
            secondVerse: secondTranslationVerse,
        });
        return existingSlides.map(s => {
            if (s.id === slideId && s.type === 'normal') {
                const canvasSlide = s as ICanvasSlide;
                return { ...canvasSlide, content: { ...canvasSlide.content, variables } };
            }
            return s;
        });
    }

    const selectedIdx = previewSlideId
        ? existingSlides.findIndex(s => s.id === previewSlideId)
        : -1;
    const insertionIndex = selectedIdx !== -1
        ? (insertBefore ? selectedIdx : selectedIdx + 1)
        : existingSlides.length;

    const slidesToInsert: ISlide[] = [];

    if (insertMode === 'single') {
        slidesToInsert.push({
            id: crypto.randomUUID(),
            type: 'normal',
            order: 0,
            blockId: 'bible',
            templateId: 'bible-default',
            content: {
                variables: buildBibleSlideVariables({
                    verses: selectedVerses,
                    verseNums: sortedSelected,
                    selectedBookId,
                    selectedTranslationId,
                    selectedChapter,
                    lang,
                    secondTranslationId,
                    secondVerse: secondTranslationVerse,
                })
            }
        } as ICanvasSlide);
    } else {
        selectedVerses.forEach((verse) => {
            const matchingSecondVerse = secondTranslationVerses.find(
                sv => sv.verseNumber === verse.verseNumber
            );
            slidesToInsert.push({
                id: crypto.randomUUID(),
                type: 'normal',
                order: 0,
                blockId: 'bible',
                templateId: 'bible-default',
                content: {
                    variables: buildBibleSlideVariables({
                        verses: [verse],
                        verseNums: [verse.verseNumber],
                        selectedBookId,
                        selectedTranslationId,
                        selectedChapter,
                        lang,
                        secondTranslationId,
                        secondVerse: matchingSecondVerse,
                    })
                }
            } as ICanvasSlide);
        });
    }

    return [
        ...existingSlides.slice(0, insertionIndex),
        ...slidesToInsert,
        ...existingSlides.slice(insertionIndex),
    ].map((s, i) => ({ ...s, order: i }));
}

export function computeNextVerseSelection(
    prev: number[],
    verseNumber: number,
    lastClickedVerseNumber: number | null,
    isShift: boolean,
    isCmdCtrl: boolean
): number[] {
    if (isShift && lastClickedVerseNumber !== null) {
        const start = Math.min(lastClickedVerseNumber, verseNumber);
        const end = Math.max(lastClickedVerseNumber, verseNumber);
        const range: number[] = [];
        for (let i = start; i <= end; i++) range.push(i);
        const others = prev.filter(n => n < start || n > end);
        return [...new Set([...others, ...range])];
    }
    if (isCmdCtrl) {
        return prev.includes(verseNumber)
            ? prev.filter(n => n !== verseNumber)
            : [...prev, verseNumber];
    }
    return [verseNumber];
}

export function filterBibleBooksByQuery(
    sortedBooks: Book[],
    searchQuery: string,
    parseResult: { type: string; items: Array<{ bookId?: string }>; originalQuery: string },
    lang: string
): Book[] {
    if (!searchQuery.trim() || parseResult.type === 'keyword') return sortedBooks;
    const primaryItem = parseResult.items[0];
    const bookSearchPart = primaryItem?.bookId?.toLowerCase()
        || parseResult.originalQuery.split(/\d/)[0].trim().toLowerCase();

    return sortedBooks.filter((book) => {
        const name = getBookName(book.bookId, lang).toLowerCase();
        return name.includes(bookSearchPart) || book.bookId.toLowerCase().includes(bookSearchPart);
    });
}
