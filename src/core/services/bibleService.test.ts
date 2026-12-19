import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { BibleData, Verse } from '@/core/types';

const mockDb = vi.hoisted(() => ({
    transaction: vi.fn(async (_mode: string, _tables: unknown[], cb: () => Promise<void>) => cb()),
    translations: {
        toArray: vi.fn(),
        put: vi.fn(),
        delete: vi.fn(),
        where: vi.fn(),
    },
    books: {
        bulkPut: vi.fn(),
        where: vi.fn(),
    },
    verses: {
        bulkPut: vi.fn(),
        where: vi.fn(),
        update: vi.fn(),
    },
}));

vi.mock('@/core/db', () => ({ db: mockDb }));

import { bibleService } from './bibleService';

describe('bibleService (atomic Bible CRUD & verse navigation)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('saveBibleData persists translation, books, and verses inside a single rw transaction', async () => {
        const dataset: BibleData = {
            translation: { id: 'RST', name: 'Синодальный', language: 'ru' },
            books: [{ bookId: 'GEN', translationId: 'RST', name: 'Бытие', chapters: [31] }],
            verses: [{ id: 1, translationId: 'RST', bookId: 'GEN', chapter: 1, verseNumber: 1, text: 'В начале...' }],
        };

        await bibleService.saveBibleData(dataset);

        expect(mockDb.transaction).toHaveBeenCalledTimes(1);
        expect(mockDb.translations.put).toHaveBeenCalledWith(dataset.translation);
        expect(mockDb.books.bulkPut).toHaveBeenCalledWith(dataset.books);
        expect(mockDb.verses.bulkPut).toHaveBeenCalledWith(dataset.verses);
    });

    it('deleteTranslation cascades deletion across translations, books, and verses', async () => {
        const delBooks = vi.fn();
        const delVerses = vi.fn();
        mockDb.books.where.mockReturnValue({ equals: () => ({ delete: delBooks }) });
        mockDb.verses.where.mockReturnValue({ equals: () => ({ delete: delVerses }) });

        await bibleService.deleteTranslation('RST');

        expect(mockDb.translations.delete).toHaveBeenCalledWith('RST');
        expect(delBooks).toHaveBeenCalledTimes(1);
        expect(delVerses).toHaveBeenCalledTimes(1);
    });

    it('hasTranslation, getNextVerse, and updateVerseText query IndexedDB accurately', async () => {
        mockDb.translations.where.mockReturnValue({ equals: () => ({ count: async () => 1 }) });
        expect(await bibleService.hasTranslation('RST')).toBe(true);

        const nextVerse: Verse = { id: 2, translationId: 'RST', bookId: 'GEN', chapter: 1, verseNumber: 2, text: 'Земля же...' };
        mockDb.verses.where.mockReturnValue({
            equals: () => ({
                and: (pred: (v: Verse) => boolean) => ({
                    first: async () => (pred(nextVerse) ? nextVerse : undefined),
                }),
            }),
        });

        const anchor: Verse = { id: 1, translationId: 'RST', bookId: 'GEN', chapter: 1, verseNumber: 1, text: 'В начале...' };
        expect(await bibleService.getNextVerse(anchor)).toEqual(nextVerse);

        await bibleService.updateVerseText(1, 'Обновлённый текст');
        expect(mockDb.verses.update).toHaveBeenCalledWith(1, { text: 'Обновлённый текст' });
    });
});
