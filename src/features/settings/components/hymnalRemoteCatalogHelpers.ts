import type { TFunction } from 'i18next';
import { toast } from '@/core/utils/toast';
import { hymnLibraryService } from '@/features/hymns/services/hymnLibraryService';
import { importBibleFromLocalPath } from '@/features/onboarding/services/biblePackImporter';
import type { RemoteHymnalCatalog } from '@/features/hymns/services/hymnalRemoteCatalog';

export interface LyricsPackProgress {
    phase: 'downloading' | 'verifying' | 'extracting' | 'done' | 'error' | 'canceled';
    percent: number;
    bytesReceived: number;
    totalBytes: number;
    speedBytesPerSec?: number;
    error?: string;
}

export interface PackInstallArtifactResult {
    installedBiblePaths?: string[];
    lyricsInstalled?: boolean;
    audioInstalled?: boolean;
}

export async function syncInstalledPackArtifacts(
    res: PackInstallArtifactResult,
    onAudioChanged?: () => Promise<void> | void
): Promise<void> {
    if (res.installedBiblePaths && res.installedBiblePaths.length > 0) {
        for (const biblePath of res.installedBiblePaths) {
            await importBibleFromLocalPath(biblePath);
        }
    }
    if (res.lyricsInstalled) {
        await hymnLibraryService.syncFileSystemHymnals();
    }
    if (res.audioInstalled && onAudioChanged) {
        await onAudioChanged();
    }
}

export function notifyCatalogRefresh(
    force: boolean,
    res: { catalog: RemoteHymnalCatalog | null; error?: string },
    t: TFunction
): void {
    if (force && !res.catalog && res.error) {
        toast.info(
            t('hymnal_catalog_unavailable', 'Каталог пока недоступен'),
            t('hymnal_catalog_offline_hint', 'Проверьте подключение к интернету или установите пакет из файла .mrta.')
        );
    } else if (force && res.catalog) {
        toast.success(t('hymnal_catalog_updated', 'Каталог сборников обновлён'));
    }
}
