import { db } from '@/core/db';
import { Verse } from '@/core/types';
import { getBookName } from '@/core/data/bookData';
import { sanitizeHtml } from '@/core/utils/sanitizeHtml';
import { parseSearchQuery, ParsedItem } from '../utils/searchParser';
import { searchVerses } from './globalSearchService';

export interface RemoteBibleSearchItem {
    kind: 'reference' | 'topic' | 'keyword';
    id: string;
    label: string;
    sublabel?: string;
    previewHtml: string;
    verses: Verse[];
    isDiscovery?: boolean;
    sourceTranslationId?: string;
}

async function resolveReferenceVerses(
    item: ParsedItem,
    translationId: string,
    fallbackBookId?: string
): Promise<Verse[]> {
    const bookId = item.bookId || fallbackBookId;
    if (!bookId || !item.chapter) return [];

    const chapterVerses = await db.verses
        .where('[translationId+bookId+chapter]')
        .equals([translationId, bookId, item.chapter])
        .sortBy('verseNumber');

    if (chapterVerses.length === 0) return [];

    if (item.verse != null) {
        const start = item.verse;
        const end = item.verseEnd && item.verseEnd >= start ? item.verseEnd : start;
        return chapterVerses.filter(v => v.verseNumber >= start && v.verseNumber <= end);
    }

    // Chapter-only reference (e.g., "Пс 22") -> return first verse as entry preview
    return [chapterVerses[0]];
}

function formatReferenceLabel(
    bookId: string,
    chapter: number,
    verses: Verse[],
    lang: string
): string {
    const bookName = getBookName(bookId, lang);
    if (verses.length === 0) return `${bookName} ${chapter}`;
    const first = verses[0].verseNumber;
    const last = verses[verses.length - 1].verseNumber;
    return first === last
        ? `${bookName} ${chapter}:${first}`
        : `${bookName} ${chapter}:${first}–${last}`;
}

/**
 * Executes a full desktop-grade smart Bible search on the host PC for the mobile remote:
 * supports shorthand, ranges, batch queries, voice phrasing, keyboard layout correction,
 * topics, and full-text keyword search with cross-translation discovery.
 */
export async function executeRemoteSmartBibleSearch(params: {
    query: string;
    translationId?: string;
    currentBookId?: string;
    lang?: string;
    limit?: number;
}): Promise<RemoteBibleSearchItem[]> {
    const rawQuery = (params.query || '').trim();
    if (!rawQuery) return [];

    const lang = (params.lang || 'ru').slice(0, 2).toLowerCase();
    let translationId = params.translationId;
    if (!translationId) {
        const firstTrans = await db.translations.toCollection().first();
        translationId = firstTrans?.id;
    }
    if (!translationId) return [];

    const parsed = parseSearchQuery(rawQuery, lang);
    const items: RemoteBibleSearchItem[] = [];
    const seenIds = new Set<string>();

    const pushUnique = (entry: RemoteBibleSearchItem) => {
        if (seenIds.has(entry.id)) return;
        seenIds.add(entry.id);
        items.push(entry);
    };

    // 1. Direct References & Ranges (including batch queries like "Пс 23, Пс 90")
    for (const part of parsed.items) {
        if (part.type === 'reference') {
            const verses = await resolveReferenceVerses(part, translationId, params.currentBookId);
            if (verses.length > 0) {
                const bookId = verses[0].bookId;
                const chapter = verses[0].chapter;
                const label = formatReferenceLabel(bookId, chapter, verses, lang);
                const previewText = verses.map(v => v.text).join(' ');
                pushUnique({
                    kind: 'reference',
                    id: `ref:${translationId}:${bookId}:${chapter}:${verses[0].verseNumber}-${verses[verses.length - 1].verseNumber}`,
                    label,
                    sublabel: translationId,
                    previewHtml: sanitizeHtml(previewText),
                    verses,
                });
            }
        } else if (part.type === 'topic' && part.refs && part.refs.length > 0) {
            for (const refStr of part.refs.slice(0, 8)) {
                const subParsed = parseSearchQuery(refStr, lang);
                const subRef = subParsed.items.find(i => i.type === 'reference');
                if (!subRef) continue;
                const verses = await resolveReferenceVerses(subRef, translationId);
                if (verses.length > 0) {
                    const label = formatReferenceLabel(verses[0].bookId, verses[0].chapter, verses, lang);
                    pushUnique({
                        kind: 'topic',
                        id: `topic:${translationId}:${verses[0].bookId}:${verses[0].chapter}:${verses[0].verseNumber}`,
                        label,
                        sublabel: part.query,
                        previewHtml: sanitizeHtml(verses.map(v => v.text).join(' ')),
                        verses,
                    });
                }
            }
        }
    }

    // 2. Full-text Keyword Search (with ё/е normalization, stemming, and cross-translation discovery)
    const keywordParts = parsed.items.filter(i => i.type === 'keyword');
    if (keywordParts.length > 0) {
        const keywordQuery = keywordParts.map(i => i.query).join(' ');
        const keywordMatches = await searchVerses(keywordQuery, translationId, params.limit ?? 30);
        for (const match of keywordMatches) {
            const v = match.verse;
            pushUnique({
                kind: 'keyword',
                id: `kw:${v.translationId}:${v.bookId}:${v.chapter}:${v.verseNumber}`,
                label: `${getBookName(v.bookId, lang)} ${v.chapter}:${v.verseNumber}`,
                sublabel: match.isDiscovery && match.sourceTranslationId
                    ? `${v.translationId} ← ${match.sourceTranslationId}`
                    : v.translationId,
                previewHtml: match.highlightedText,
                verses: [v],
                isDiscovery: match.isDiscovery,
                sourceTranslationId: match.sourceTranslationId,
            });
        }
    }

    return items;
}
