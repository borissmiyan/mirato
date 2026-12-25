import { IHymnal } from '@/core/types/hymn';
import { HymnRowData } from './HymnListItem';

export interface HymnIndexItemLike {
    id: string;
    hymnalId: string;
    order: number;
    number: string;
    title: string;
    titleLower: string;
    presentationId: string;
    rawTexts: string[];
    lowerTexts: string[];
}

export interface IndexedHymnEntry {
    row: HymnRowData;
    titleLower: string;
    rawTexts: string[];
    lowerTexts: string[];
}

export function buildIndexedHymns(
    activeHymnalId: string | null,
    hymnals: IHymnal[],
    allIndexedEntries: HymnIndexItemLike[]
): IndexedHymnEntry[] {
    if (!activeHymnalId) return [];
    const enabledMap = new Map(hymnals.map(h => [h.id, h]));
    const matching = activeHymnalId === 'ALL'
        ? allIndexedEntries.filter(e => enabledMap.has(e.hymnalId))
        : allIndexedEntries.filter(e => e.hymnalId === activeHymnalId);

    const sorted = [...matching].sort((a, b) => {
        if (activeHymnalId === 'ALL' && a.hymnalId !== b.hymnalId) {
            const aName = enabledMap.get(a.hymnalId)?.name || '';
            const bName = enabledMap.get(b.hymnalId)?.name || '';
            const cmp = aName.localeCompare(bName);
            if (cmp !== 0) return cmp;
        }
        return a.order - b.order;
    });

    return sorted.map((e) => {
        const hymnalName = activeHymnalId === 'ALL' ? enabledMap.get(e.hymnalId)?.name : undefined;
        const row: HymnRowData = {
            id: e.id,
            number: e.number,
            title: e.title,
            presentationId: e.presentationId,
            matchedSnippet: hymnalName,
        };
        return { row, titleLower: e.titleLower, rawTexts: e.rawTexts, lowerTexts: e.lowerTexts };
    });
}

export function filterIndexedHymns(indexedHymns: IndexedHymnEntry[], searchQuery: string): HymnRowData[] {
    const trimmed = searchQuery.trim();
    if (!trimmed) return indexedHymns.map(entry => entry.row);
    const q = trimmed.toLowerCase();
    const results: HymnRowData[] = [];

    for (const entry of indexedHymns) {
        if (entry.titleLower.includes(q) || entry.row.number.includes(q)) {
            results.push(entry.row);
            continue;
        }
        for (let i = 0; i < entry.lowerTexts.length; i++) {
            const idx = entry.lowerTexts[i].indexOf(q);
            if (idx !== -1) {
                const rawText = entry.rawTexts[i];
                const start = Math.max(0, idx - 20);
                const end = Math.min(rawText.length, idx + q.length + 20);
                let snippet = rawText.substring(start, end).replace(/[\r\n]+/g, ' ');
                if (start > 0) snippet = '...' + snippet;
                if (end < rawText.length) snippet = snippet + '...';
                results.push({ ...entry.row, matchedSnippet: snippet });
                break;
            }
        }
    }
    return results;
}
