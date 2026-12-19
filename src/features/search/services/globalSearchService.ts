import { db } from '@/core/db';
import { Verse } from '@/core/types';
import { sanitizeHtml } from '@/core/utils/sanitizeHtml';
import { extractWords } from '@/features/search/utils/bibleSearchUtils';

export interface SearchResult {
    verse: Verse;
    highlightedText: string;
    isDiscovery?: boolean; // True if found via another translation
    sourceTranslationId?: string;
}

/**
 * Generates light stem variants for longer words (>= 5 chars) to match Russian/German/English inflections
 * when exact prefix matches return zero results (e.g. "любовь" -> "любов", "молиться" -> "молит").
 */
function buildStemmedWords(words: string[]): string[] {
    return words.map(w => {
        if (w.length >= 7) return w.slice(0, -2);
        if (w.length >= 5) return w.slice(0, -1);
        return w;
    });
}

/**
 * Searches for keywords in the verses table.
 * Uses optimized word-based indexing with ё/е normalization, light stemming fallback, and cross-translation discovery.
 */
export async function searchVerses(
    query: string,
    translationId: string,
    limit: number = 50
): Promise<SearchResult[]> {
    if (!query || query.length < 2) return [];

    const words = extractWords(query);
    if (words.length === 0) return [];

    // 1. PRIMARY SEARCH: Current Translation
    let results = await performKeywordSearch(words, translationId, limit);

    // 1b. STEMMED FALLBACK: If exact prefix missed inflections (e.g. "любовь" vs "любви")
    if (results.length === 0) {
        const stemmed = buildStemmedWords(words);
        if (stemmed.some((s, i) => s !== words[i])) {
            results = await performKeywordSearch(stemmed, translationId, limit);
        }
    }

    // 2. DISCOVERY SEARCH: Fallback to other translations if no results
    if (results.length === 0) {
        const allTranslations = await db.translations.toArray();
        const otherTranslationIds = allTranslations
            .map(t => t.id)
            .filter(id => id !== translationId);

        for (const otherId of otherTranslationIds) {
            const discoveryResults = await performKeywordSearch(words, otherId, limit);
            if (discoveryResults.length > 0) {
                const resolvedResults: SearchResult[] = [];
                for (const res of discoveryResults) {
                    const targetVerse = await db.verses
                        .where('[translationId+bookId+chapter]')
                        .equals([translationId, res.bookId, res.chapter])
                        .and(v => v.verseNumber === res.verseNumber)
                        .first();

                    if (targetVerse) {
                        resolvedResults.push({
                            verse: targetVerse,
                            highlightedText: highlightMatches(targetVerse.text, query),
                            isDiscovery: true,
                            sourceTranslationId: otherId
                        });
                    }
                }

                if (resolvedResults.length > 0) {
                    return resolvedResults;
                }
            }
        }
    }

    return results.map(v => ({
        verse: v,
        highlightedText: highlightMatches(v.text, query)
    }));
}

/**
 * Optimized indexed search for a set of words in a specific translation.
 */
async function performKeywordSearch(words: string[], translationId: string, limit: number): Promise<Verse[]> {
    if (words.length === 0) return [];
    const firstWord = words[0];
    const otherWords = words.slice(1);

    return await db.verses
        .where('words')
        .startsWith(firstWord)
        .and(v => {
            if (v.translationId !== translationId) return false;
            return otherWords.every(w => v.words?.some(vw => vw.startsWith(w)));
        })
        .limit(limit)
        .toArray();
}

/**
 * Wraps every matched word (or exact phrase) in <mark> tags for highlighting,
 * tolerant to word order and Russian ё/е equivalence.
 */
export function highlightMatches(text: string, query: string): string {
    if (!query) return sanitizeHtml(text);
    const sanitized = sanitizeHtml(text);
    const words = extractWords(query);
    if (words.length === 0) return sanitized;

    // Build regex matching any query word (with ё/е equivalence)
    const tokenPatterns = Array.from(new Set(words))
        .sort((a, b) => b.length - a.length)
        .map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/е/g, '[её]'));

    const regex = new RegExp(`(${tokenPatterns.join('|')})`, 'gi');
    return sanitized.replace(
        regex,
        '<mark class="bg-accent/30 text-accent px-0.5 rounded-sm ring-1 ring-accent/20 font-bold">$1</mark>'
    );
}
