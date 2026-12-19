import { findBookIdFuzzy } from './bibleSearchUtils';
import { findTopics } from '@/core/data/topicalData';

export interface ParseResult {
    type: 'reference' | 'topic' | 'keyword';
    items: ParsedItem[];
    originalQuery: string;
}

export interface ParsedItem {
    type: 'reference' | 'topic' | 'keyword';
    bookId?: string;
    bookName?: string;
    chapter?: number;
    verse?: number;
    verseEnd?: number; // For ranges
    isCorrected?: boolean;
    query: string;
    refs?: string[]; // For topics
}

/**
 * Normalizes voice dictation, European punctuation, dashes, Roman numerals, and ordinals
 * before splitting into batch segments.
 */
function preprocessRawQuery(raw: string): string {
    return raw
        .trim()
        // Normalize en/em dashes and double-dot ranges to standard hyphen
        .replace(/[–—]/g, '-')
        .replace(/\.\./g, '-')
        // Normalize Russian natural-language ranges: "с 28 по 39" -> "28-39"
        .replace(/(?:^|(?<=\s))(?:с|со)\s+(\d+)\s+по\s+(\d+)(?=$|[\s.,;])/gi, '$1-$2')
        // Convert European chapter,verse comma (e.g. "Joh 3,16" or "Ин 3,16-18") into ":" BEFORE batch splitting
        .replace(/(\p{L}\.?\s+\d+)\s*,\s*(\d+(?:\s*-\s*\d+)?)(?!\s*\p{L})/gu, '$1:$2');
}

/**
 * Normalizes a single query segment (ordinals, Roman numerals, chapter/verse filler words).
 */
function normalizeSingleSegment(segment: string): string {
    return segment
        .trim()
        // Spoken ordinals at the start of a book name
        .replace(/^(?:первое|первая|первого|первый|first)\s+/i, '1 ')
        .replace(/^(?:второе|вторая|второго|второй|second)\s+/i, '2 ')
        .replace(/^(?:третье|третья|третьего|третий|third)\s+/i, '3 ')
        .replace(/^(?:четв[её]ртое|четв[её]ртая|четв[её]ртого|fourth)\s+/i, '4 ')
        // Roman numerals at the start of a book name (case-sensitive or followed by space + letter)
        .replace(/^IV\s+(?=\p{L})/u, '4 ')
        .replace(/^III\s+(?=\p{L})/u, '3 ')
        .replace(/^II\s+(?=\p{L})/u, '2 ')
        .replace(/^I\s+(?=\p{L})/u, '1 ')
        // Numbered book suffixes: "1-е Кор" -> "1 Кор"
        .replace(/^(\d)\s*-\s*(?:е|я|ое|ая)\s+/i, '$1 ')
        // Remove spoken chapter/verse filler words (Unicode-safe boundaries for Cyrillic)
        .replace(/(?:^|(?<=[\s.,:;]))(?:глава|главы|главу|гл\.?|chapter|ch\.?|kapitel|kap\.?)(?=$|[\s.,:;])/gi, ' ')
        .replace(/(?:^|(?<=[\s.,:;]))(?:стих|стиха|стихи|стихов|ст\.?|verse|verses|vs\.?|vers)(?=$|[\s.,:;])/gi, ' ')
        // Remove trailing dot after book abbreviation ("Ин. 3:16" -> "Ин 3:16")
        .replace(/(\p{L})\.(?=\s+\d)/gu, '$1')
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * Parses a search query into multi-type results (batch support via comma or semicolon).
 */
export function parseSearchQuery(query: string, lang: string = 'en'): ParseResult {
    const trimmed = query.trim();
    if (!trimmed) return { type: 'keyword', items: [], originalQuery: '' };

    const preprocessed = preprocessRawQuery(trimmed);

    // Batch support: split by comma or semicolon
    const parts = preprocessed.split(/[,;]/).map(p => p.trim()).filter(Boolean);
    const parsedItems: ParsedItem[] = [];

    for (const part of parts) {
        const item = parseSingleItem(part, lang);
        parsedItems.push(item);
    }

    // Determine primary type
    let primaryType: 'reference' | 'topic' | 'keyword' = 'keyword';
    if (parsedItems.some(i => i.type === 'reference')) primaryType = 'reference';
    else if (parsedItems.some(i => i.type === 'topic')) primaryType = 'topic';

    return {
        type: primaryType,
        items: parsedItems,
        originalQuery: trimmed
    };
}

function parseSingleItem(rawQuery: string, lang: string): ParsedItem {
    const query = normalizeSingleSegment(rawQuery);

    // 1. Try Topic match first (exact or startsWith)
    const topics = findTopics(query, lang);
    if (topics.length > 0) {
        return {
            type: 'topic',
            query,
            refs: topics[0].refs
        };
    }

    // 2. Try Reference match
    // Supports: "1 J 3 1", "J316", "1кор134", "Jn 3:16-18", "Ин 3.16", "3:16"
    let workingQuery = query;
    const compactMatch = query.match(/^(\d?\s*[\p{L}]+)(\d+)$/u);
    if (compactMatch) {
        const bookStr = compactMatch[1].trim();
        const numStr = compactMatch[2];

        if (numStr.length === 3) {
            workingQuery = `${bookStr} ${numStr[0]} ${numStr.substring(1)}`;
        } else if (numStr.length === 4) {
            workingQuery = `${bookStr} ${numStr.substring(0, 2)} ${numStr.substring(2)}`;
        } else if (numStr.length === 2) {
            workingQuery = `${bookStr} ${numStr[0]} ${numStr[1]}`;
        }
    }

    const refRegex = /^((?:\d\s*)?[\p{L}\s'-]+)?\s*(\d+)(?:[\s:.]+(\d+)(?:\s*-\s*(\d+))?)?$/u;
    const match = workingQuery.match(refRegex);
    if (match) {
        const bookPart = match[1]?.trim();
        const chapter = parseInt(match[2], 10);
        const verse = match[3] ? parseInt(match[3], 10) : undefined;
        const verseEnd = match[4] ? parseInt(match[4], 10) : undefined;

        if (bookPart) {
            const resolvedBook = findBookIdFuzzy(bookPart, lang);
            if (resolvedBook) {
                return {
                    type: 'reference',
                    bookId: resolvedBook.id,
                    bookName: resolvedBook.name,
                    chapter,
                    verse,
                    verseEnd,
                    isCorrected: resolvedBook.isCorrected,
                    query: workingQuery
                };
            }
        } else {
            // No book part, e.g. "3:16" - caller handles currentBookId
            return {
                type: 'reference',
                chapter,
                verse,
                verseEnd,
                query: workingQuery
            };
        }
    }

    // 3. Fallback to Keyword
    return {
        type: 'keyword',
        query: rawQuery.trim()
    };
}
