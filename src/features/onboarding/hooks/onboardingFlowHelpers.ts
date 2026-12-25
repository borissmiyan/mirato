import type { TFunction } from 'i18next';
import { toast } from '@/core/utils/toast';
import type {
    RemoteBibleCatalogEntry,
    RemoteHymnalCatalog,
    RemoteHymnalCatalogEntry,
} from '@/features/hymns/services/hymnalRemoteCatalog';
import {
    buildInstallPipelineTasks,
    executeBrowserBibleImport,
    executeOfflineArchiveInstall,
    executeOnlineInstallPipeline,
} from '../services/onboardingInstallRunner';
import type { InstallQueueItem, OnboardingStep } from '../types';

export function filterVisibleBibles(
    catalog: RemoteHymnalCatalog | null,
    selectedLang: string,
    showOtherLanguages: boolean
): RemoteBibleCatalogEntry[] {
    const all = catalog?.bibles ?? [];
    if (showOtherLanguages) return all;
    const matched = all.filter(b => b.language === selectedLang);
    return matched.length > 0 ? matched : all;
}

export function filterVisibleHymnals(
    catalog: RemoteHymnalCatalog | null,
    selectedLang: string,
    showOtherLanguages: boolean
): RemoteHymnalCatalogEntry[] {
    const all = (catalog?.hymnals ?? []).filter(h => Boolean(h.lyricsPack));
    if (showOtherLanguages) return all;
    const matched = all.filter(h => h.language === selectedLang);
    return matched.length > 0 ? matched : all;
}

export function toggleIdInList(prev: string[], id: string): string[] {
    return prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id];
}

export function toggleAllIdsInList(prev: string[], visibleIds: string[]): string[] {
    const allSelected = visibleIds.length > 0 && visibleIds.every(id => prev.includes(id));
    return allSelected
        ? prev.filter(id => !visibleIds.includes(id))
        : Array.from(new Set([...prev, ...visibleIds]));
}

export function applyPackProgressToQueue(
    prev: InstallQueueItem[],
    ev: { packId: string; phase: string; percent: number }
): InstallQueueItem[] {
    const id = ev.packId.startsWith('lyrics:') ? ev.packId.slice('lyrics:'.length) : ev.packId;
    if (ev.phase === 'downloading') {
        return prev.map(item =>
            item.id === id ? { ...item, status: 'downloading', percent: Math.round(ev.percent * 0.55) } : item
        );
    }
    if (ev.phase === 'verifying' || ev.phase === 'extracting') {
        return prev.map(item =>
            item.id === id ? { ...item, status: 'importing', percent: Math.max(item.percent, 60) } : item
        );
    }
    return prev;
}

export function computeOverallPercent(installQueue: InstallQueueItem[]): number {
    if (installQueue.length === 0) return 0;
    const sum = installQueue.reduce((acc, item) => acc + item.percent, 0);
    return Math.round(sum / installQueue.length);
}

interface InstallCallbacks {
    setIsInstalling: (v: boolean) => void;
    setStep: (s: OnboardingStep) => void;
    setInstallQueue: (q: InstallQueueItem[]) => void;
    updateQueueItem: (id: string, patch: Partial<InstallQueueItem>) => void;
}

export async function runOfflineArchiveFlow(
    packsApi: NonNullable<NonNullable<typeof window.electron>['ipcRenderer']['hymnalPacks']>,
    returnStep: OnboardingStep,
    t: TFunction,
    cb: InstallCallbacks
): Promise<void> {
    cb.setIsInstalling(true);
    cb.setStep('installing');
    const itemId = 'offline-archive';
    cb.setInstallQueue([{
        id: itemId,
        kind: 'hymnal',
        name: t('onboarding_offline_title', 'Офлайн-архив (.mrta)'),
        sizeBytes: 0,
        status: 'importing',
        percent: 20,
    }]);
    try {
        const outcome = await executeOfflineArchiveInstall(packsApi, itemId, cb.updateQueueItem);
        if (outcome === 'canceled') cb.setStep(returnStep);
        else if (outcome === 'done') cb.setStep('complete');
    } finally {
        cb.setIsInstalling(false);
    }
}

export async function runBrowserFilesImportFlow(
    files: FileList,
    t: TFunction,
    cb: InstallCallbacks
): Promise<void> {
    const sqliteFiles = Array.from(files).filter(f => /\.sqlite3$/i.test(f.name));
    if (sqliteFiles.length === 0) {
        toast.info(t('onboarding_offline_title', 'Установка из файла'), '.SQLite3');
        return;
    }
    cb.setIsInstalling(true);
    cb.setStep('installing');
    cb.setInstallQueue(sqliteFiles.map(f => ({
        id: f.name, kind: 'bible', name: f.name, sizeBytes: f.size, status: 'pending', percent: 0,
    })));
    try {
        await executeBrowserBibleImport(sqliteFiles, cb.updateQueueItem);
        cb.setStep('complete');
    } catch (err) {
        toast.error(t('hymnal_audio_install_error', 'Не удалось установить файл'), err instanceof Error ? err.message : String(err));
    } finally {
        cb.setIsInstalling(false);
    }
}

export async function runOnlineInstallFlow(
    params: {
        catalog: RemoteHymnalCatalog | null;
        selectedBibleIds: string[];
        selectedHymnalIds: string[];
        packsApi: NonNullable<typeof window.electron>['ipcRenderer']['hymnalPacks'] | undefined;
        onEmpty: () => Promise<void>;
    },
    cb: InstallCallbacks
): Promise<void> {
    const rawTasks = buildInstallPipelineTasks(params.catalog, params.selectedBibleIds, params.selectedHymnalIds);
    if (rawTasks.length === 0) {
        await params.onEmpty();
        return;
    }
    cb.setIsInstalling(true);
    cb.setStep('installing');
    cb.setInstallQueue(rawTasks.map(item => ({
        id: item.id, kind: item.kind, name: item.name, sizeBytes: item.sizeBytes, status: 'pending', percent: 0,
    })));
    try {
        const { hadError } = await executeOnlineInstallPipeline({
            rawTasks,
            packsApi: params.packsApi,
            updateQueueItem: cb.updateQueueItem,
        });
        if (!hadError) {
            await new Promise(r => setTimeout(r, 350));
            cb.setStep('complete');
        }
    } finally {
        cb.setIsInstalling(false);
    }
}
