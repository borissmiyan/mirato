import { describe, it, expect } from 'vitest';
import { parseSearchQuery } from './searchParser';
import { extractWords, findBookIdFuzzy } from './bibleSearchUtils';

describe('Smart Bible Search (Universal Input Recognition)', () => {
    it('recognizes dots, commas, and em/en dashes from mobile keyboards', () => {
        expect(parseSearchQuery('Ин. 3:16', 'ru').items[0]).toMatchObject({
            type: 'reference', bookId: 'JHN', chapter: 3, verse: 16,
        });
        expect(parseSearchQuery('Ин 3.16', 'ru').items[0]).toMatchObject({
            type: 'reference', bookId: 'JHN', chapter: 3, verse: 16,
        });
        expect(parseSearchQuery('Joh 3,16', 'de').items[0]).toMatchObject({
            type: 'reference', bookId: 'JHN', chapter: 3, verse: 16,
        });
        expect(parseSearchQuery('Рим 8:28–39', 'ru').items[0]).toMatchObject({
            type: 'reference', bookId: 'ROM', chapter: 8, verse: 28, verseEnd: 39,
        });
        expect(parseSearchQuery('1-е Кор 13.4—7', 'ru').items[0]).toMatchObject({
            type: 'reference', bookId: '1CO', chapter: 13, verse: 4, verseEnd: 7,
        });
    });

    it('recognizes Roman numerals and numbered compact shorthand', () => {
        expect(parseSearchQuery('I Кор 13:4', 'ru').items[0]).toMatchObject({
            type: 'reference', bookId: '1CO', chapter: 13, verse: 4,
        });
        expect(parseSearchQuery('II Тим 3:16', 'ru').items[0]).toMatchObject({
            type: 'reference', bookId: '2TI', chapter: 3, verse: 16,
        });
        expect(parseSearchQuery('1кор1304', 'ru').items[0]).toMatchObject({
            type: 'reference', bookId: '1CO', chapter: 13, verse: 4,
        });
        expect(parseSearchQuery('1ин316', 'ru').items[0]).toMatchObject({
            type: 'reference', bookId: '1JN', chapter: 3, verse: 16,
        });
        expect(parseSearchQuery('1ин31', 'ru').items[0]).toMatchObject({
            type: 'reference', bookId: '1JN', chapter: 3, verse: 1,
        });
    });

    it('recognizes voice dictation and natural language book/chapter/verse phrasing', () => {
        expect(parseSearchQuery('Евангелие от Иоанна 3 глава 16 стих', 'ru').items[0]).toMatchObject({
            type: 'reference', bookId: 'JHN', chapter: 3, verse: 16,
        });
        expect(parseSearchQuery('Первое послание к Коринфянам 13 глава 4 стих', 'ru').items[0]).toMatchObject({
            type: 'reference', bookId: '1CO', chapter: 13, verse: 4,
        });
        expect(parseSearchQuery('Псалом 22 стих 1', 'ru').items[0]).toMatchObject({
            type: 'reference', bookId: 'PSA', chapter: 22, verse: 1,
        });
        expect(parseSearchQuery('Откровение Иоанна 21:4', 'ru').items[0]).toMatchObject({
            type: 'reference', bookId: 'REV', chapter: 21, verse: 4,
        });
        expect(parseSearchQuery('Римлянам 8 с 28 по 39', 'ru').items[0]).toMatchObject({
            type: 'reference', bookId: 'ROM', chapter: 8, verse: 28, verseEnd: 39,
        });
    });

    it('auto-converts wrong keyboard layout (QWERTY <-> ЙЦУКЕН)', () => {
        expect(parseSearchQuery('By 3 16', 'ru').items[0]).toMatchObject({
            type: 'reference', bookId: 'JHN', chapter: 3, verse: 16,
        });
        expect(parseSearchQuery('Hbv 8:28', 'ru').items[0]).toMatchObject({
            type: 'reference', bookId: 'ROM', chapter: 8, verse: 28,
        });
        expect(parseSearchQuery('Gc 22 1', 'ru').items[0]).toMatchObject({
            type: 'reference', bookId: 'PSA', chapter: 22, verse: 1,
        });
        expect(parseSearchQuery('Jnrh 21 4', 'ru').items[0]).toMatchObject({
            type: 'reference', bookId: 'REV', chapter: 21, verse: 4,
        });
    });

    it('supports semicolon batch queries alongside comma batch queries', () => {
        const res = parseSearchQuery('Ин 3:16; Рим 8:28', 'ru');
        expect(res.items).toHaveLength(2);
        expect(res.items[0]).toMatchObject({ bookId: 'JHN', chapter: 3, verse: 16 });
        expect(res.items[1]).toMatchObject({ bookId: 'ROM', chapter: 8, verse: 28 });
    });

    it('normalizes Russian ё/е in word extraction and book lookup', () => {
        expect(extractWords('живёт Господь всё')).toEqual(['живет', 'господь', 'все']);
        expect(findBookIdFuzzy('псалтирь', 'ru')?.id).toBe('PSA');
        expect(findBookIdFuzzy('апокалипсис', 'ru')?.id).toBe('REV');
    });
});
