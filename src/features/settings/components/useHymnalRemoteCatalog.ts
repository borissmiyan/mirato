import { useEffect, useState, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { IHymnal } from '@/core/types/hymn';
import { IpcService } from '@/core/services/ipcService';
import { toast } from '@/core/utils/toast';
import {
    BUILTIN_HYMNAL_AUDIO_CATALOG,
    HymnalAudioPackEntry,
} from '@/features/hymns/services/hymnalAudioCatalog';
import {
    RemoteHymnalCatalog,
    RemoteHymnalCatalogEntry,
    computeCatalogDiff,
    fetchRemoteHymnalCatalog,
    mergeAudioCatalogs,
    readCachedRemoteCatalog,
} from '@/features/hymns/services/hymnalRemoteCatalog';
import {
    LyricsPackProgress,
    notifyCatalogRefresh,
    syncInstalledPackArtifacts,
} from './hymnalRemoteCatalogHelpers';

export type { LyricsPackProgress };

/**
 * Manages remote hymnal catalog discovery (catalog.json), lyrics pack downloads/updates,
 * and universal offline `.mrta` installation (lyrics, audio, or all-in-one bundle).
 */
export function useHymnalRemoteCatalog(
    localHymnals: IHymnal[],
    onAudioChanged?: () => Promise<void> | void
) {
    const { t } = useTranslation();
    const api = IpcService.isElectron() ? window.electron?.ipcRenderer?.hymnalPacks : undefined;

    const [catalog, setCatalog] = useState<RemoteHymnalCatalog | null>(() => readCachedRemoteCatalog()?.catalog ?? null);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [progressMap, setProgressMap] = useState<Record<string, LyricsPackProgress>>({});
    const [isInstallingFile, setIsInstallingFile] = useState(false);

    const refreshCatalog = useCallback(async (force = false) => {
        if (!api) return;
        setIsRefreshing(true);
        try {
            const res = await fetchRemoteHymnalCatalog({ force });
            if (res.catalog) setCatalog(res.catalog);
            notifyCatalogRefresh(force, res, t);
        } finally {
            setIsRefreshing(false);
        }
    }, [api, t]);

    useEffect(() => {
        if (!api) return;
        refreshCatalog(false);
    }, [api, refreshCatalog]);

    useEffect(() => {
        if (!api) return;
        const unsub = api.onProgress((ev) => {
            setProgressMap(prev => ({ ...prev, [ev.packId]: ev }));
        });
        return () => unsub();
    }, [api]);

    const mergedAudioCatalog: HymnalAudioPackEntry[] = useMemo(
        () => mergeAudioCatalogs(BUILTIN_HYMNAL_AUDIO_CATALOG, catalog),
        [catalog]
    );

    const { availableToDownload, updatesByHymnalId } = useMemo(
        () => computeCatalogDiff(catalog, localHymnals),
        [catalog, localHymnals]
    );

    const downloadLyricsPack = useCallback(async (entry: RemoteHymnalCatalogEntry) => {
        if (!api || !entry.lyricsPack) return;
        const packId = `lyrics:${entry.id}`;
        setProgressMap(prev => ({
            ...prev,
            [packId]: { phase: 'downloading', percent: 0, bytesReceived: 0, totalBytes: entry.lyricsPack?.sizeBytes ?? 0 },
        }));
        try {
            const res = await api.downloadPack({
                hymnalId: entry.id,
                language: entry.language,
                url: entry.lyricsPack.url,
                expectedSha256: entry.lyricsPack.sha256,
                expectedBytes: entry.lyricsPack.sizeBytes,
                parts: entry.lyricsPack.parts,
            });
            if (res.success) {
                await syncInstalledPackArtifacts(res, onAudioChanged);
                toast.success(t('hymnal_pack_installed', 'Сборник установлен'), res.name || entry.name);
            } else if (!res.canceled) {
                toast.error(t('hymnal_pack_download_error', 'Не удалось загрузить сборник'), res.error || '');
            }
        } finally {
            setProgressMap(prev => {
                const next = { ...prev };
                delete next[packId];
                return next;
            });
        }
    }, [api, onAudioChanged, t]);

    const cancelLyricsDownload = useCallback((hymnalId: string) => {
        api?.cancelDownload(hymnalId);
    }, [api]);

    const installUniversalFile = useCallback(async (filter?: {
        includeLyrics?: boolean;
        includeMinus?: boolean;
        includePlus?: boolean;
    }) => {
        if (!api || isInstallingFile) return;
        setIsInstallingFile(true);
        try {
            const res = await api.installFromFile(filter);
            if (res.success) {
                await syncInstalledPackArtifacts(res, onAudioChanged);
                toast.success(t('hymnal_pack_installed', 'Пакет установлен'), res.name || res.hymnalId || '');
            } else if (!res.canceled) {
                toast.error(t('hymnal_audio_install_error', 'Не удалось установить архив'), res.error || '');
            }
        } finally {
            setIsInstallingFile(false);
        }
    }, [api, isInstallingFile, onAudioChanged, t]);

    return {
        isAvailable: Boolean(api),
        isRefreshing,
        isInstallingFile,
        mergedAudioCatalog,
        availableToDownload,
        updatesByHymnalId,
        progressMap,
        refreshCatalog,
        downloadLyricsPack,
        cancelLyricsDownload,
        installUniversalFile,
    };
}
