import { IHymnal, IHymnTheme } from '@/core/types';
import { SOURCE_THEME_ID } from '@/core/types/hymn';
import { DEFAULT_HYMN_THEME } from '@/features/hymns/services/hymnThemeService';
import { IndexedHymnEntry } from '@/features/hymns/services/hymnIndexCache';
import { HymnRowItem } from './HymnPickerSidebar';

export interface ScopedHymnEntry {
    entry: IndexedHymnEntry;
    row: HymnRowItem;
    hymnalNameLower: string;
}

export function buildScopedHymnEntries(
    allIndexedEntries: IndexedHymnEntry[],
    selectedHymnalId: string,
    hymnalsMap: Map<string, IHymnal>
): ScopedHymnEntry[] {
    const matching = !selectedHymnalId || selectedHymnalId === 'ALL'
        ? allIndexedEntries.filter(e => hymnalsMap.has(e.hymnalId))
        : allIndexedEntries.filter(e => e.hymnalId === selectedHymnalId);

    const sorted = [...matching].sort((a, b) => {
        if (a.hymnalId !== b.hymnalId && (!selectedHymnalId || selectedHymnalId === 'ALL')) {
            const aHymnalName = hymnalsMap.get(a.hymnalId)?.name || '';
            const bHymnalName = hymnalsMap.get(b.hymnalId)?.name || '';
            const hComp = aHymnalName.localeCompare(bHymnalName);
            if (hComp !== 0) return hComp;
        }
        return a.order - b.order;
    });

    return sorted.map((e) => {
        const hymnalName = hymnalsMap.get(e.hymnalId)?.name;
        const row: HymnRowItem = {
            id: e.id,
            presentationId: e.presentationId,
            number: e.number,
            title: e.title,
            hymnalId: e.hymnalId,
            hymnalName,
            verseCount: e.verseCount,
        };
        return { entry: e, row, hymnalNameLower: (hymnalName || '').toLowerCase() };
    });
}

export function filterHymnEntries(
    scopedEntries: ScopedHymnEntry[],
    searchQuery: string
): HymnRowItem[] {
    const trimmed = searchQuery.trim();
    if (!trimmed) return scopedEntries.map(s => s.row);
    const q = trimmed.toLowerCase();
    const results: HymnRowItem[] = [];

    for (const { entry, row, hymnalNameLower } of scopedEntries) {
        if (entry.number.includes(q) || entry.titleLower.includes(q) || hymnalNameLower.includes(q)) {
            results.push(row);
            continue;
        }
        for (let i = 0; i < entry.lowerTexts.length; i++) {
            const idx = entry.lowerTexts[i].indexOf(q);
            if (idx !== -1) {
                const rawText = entry.rawTexts[i];
                const start = Math.max(0, idx - 20);
                const end = Math.min(rawText.length, idx + q.length + 20);
                const snippet = rawText.substring(start, end).replace(/[\r\n]+/g, ' ');
                results.push({ ...row, matchSnippet: `...${snippet}...` });
                break;
            }
        }
    }
    return results;
}

export function resolvePreviewHymnTheme(
    rawThemes: IHymnTheme[] | undefined,
    selectedThemeId: string
): IHymnTheme | null {
    if (selectedThemeId === SOURCE_THEME_ID) return null;
    if (!selectedThemeId || selectedThemeId === 'default') {
        return (rawThemes || []).find(th => !!th.isDefault) || DEFAULT_HYMN_THEME;
    }
    return (rawThemes || []).find(th => th.id === selectedThemeId) || DEFAULT_HYMN_THEME;
}
