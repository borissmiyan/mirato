import type { IHymnal } from '@/core/types/hymn';
import {
    HymnalAudioPackEntry,
    formatBytesMb,
    formatTrackCount,
    getAudioPackStorageKey,
    hasPackDownloadSource,
} from '@/features/hymns/services/hymnalAudioCatalog';
import type { InstalledAudioPack } from './useHymnalAudioPacks';

export const formatLanguageName = (lang: string): string => {
    const code = (lang || 'ru').toLowerCase();
    const map: Record<string, string> = {
        ru: 'Русский',
        en: 'English',
        de: 'Deutsch',
        uk: 'Українська',
        es: 'Español',
        fr: 'Français',
    };
    return map[code] ?? code.toUpperCase();
};

export const formatHymnalCount = (count: number): string => {
    const mod10 = count % 10;
    const mod100 = count % 100;
    const word = mod10 === 1 && mod100 !== 11
        ? 'сборник'
        : (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20))
            ? 'сборника'
            : 'сборников';
    return `${count} ${word}`;
};

export const normalizeHymnalTitle = (name?: string): string =>
    (name || '')
        .toLowerCase()
        .replace(/\([^)]*\)/g, '')
        .replace(/ё/g, 'е')
        .replace(/[^a-zа-я0-9]+/gi, ' ')
        .trim();

export function resolveAudioPacksForHymnal(
    hymnal: IHymnal,
    activeAudioCatalog: HymnalAudioPackEntry[]
): HymnalAudioPackEntry[] {
    const byId = activeAudioCatalog.filter(p => p.hymnalId === hymnal.id);
    if (byId.length > 0) return byId;
    const norm = normalizeHymnalTitle(hymnal.name);
    if (!norm) return [];
    return activeAudioCatalog.filter(p => normalizeHymnalTitle(p.name) === norm);
}

export function summarizeAudioPacks(packs: HymnalAudioPackEntry[], label: string): string {
    const tracks = packs.reduce((sum, p) => sum + p.trackCount, 0);
    const bytes = packs.reduce((sum, p) => sum + p.sizeBytes, 0);
    return `${label}: ${formatTrackCount(tracks)} · ~${formatBytesMb(bytes)}`;
}

export function partitionGroupAudioPacks(
    groupPacks: HymnalAudioPackEntry[],
    installedMap: Record<string, InstalledAudioPack>
) {
    const downloadableGroupMinus = groupPacks.filter(p => {
        if ((p.variant ?? 'minus') !== 'minus' || !hasPackDownloadSource(p)) return false;
        const key = getAudioPackStorageKey(p.hymnalId, 'minus');
        const inst = installedMap[key];
        return !inst || inst.version < p.version;
    });
    const downloadableGroupPlus = groupPacks.filter(p => {
        if (p.variant !== 'plus' || !hasPackDownloadSource(p)) return false;
        const key = getAudioPackStorageKey(p.hymnalId, 'plus');
        const inst = installedMap[key];
        return !inst || inst.version < p.version;
    });
    const installedGroupPacks = groupPacks.filter(p => {
        const key = getAudioPackStorageKey(p.hymnalId, p.variant ?? 'minus');
        return Boolean(installedMap[key]);
    });
    return { downloadableGroupMinus, downloadableGroupPlus, installedGroupPacks };
}
