import { hymnLibraryService } from '@/features/hymns/services/hymnLibraryService';
import type { RemoteHymnalCatalog } from '@/features/hymns/services/hymnalRemoteCatalog';
import { importBibleArrayBuffer, importBibleFromLocalPath } from '../services/biblePackImporter';
import { downloadMrtaBytesInBrowser, importMrtaBytesInBrowser } from '../services/browserMrtaInstaller';
import type { InstallQueueItem } from '../types';

const DOWNLOAD_CONCURRENCY = 3;

export interface PipelineTask {
    id: string;
    kind: 'bible' | 'hymnal';
    name: string;
    language: string;
    url: string;
    sizeBytes: number;
    sha256?: string;
    parts?: Array<{ url: string; sha256: string; sizeBytes: number }>;
}

export function buildInstallPipelineTasks(
    catalog: RemoteHymnalCatalog | null,
    selectedBibleIds: string[],
    selectedHymnalIds: string[]
): PipelineTask[] {
    const biblesToInstall = (catalog?.bibles ?? []).filter(b => selectedBibleIds.includes(b.id));
    const hymnalsToInstall = (catalog?.hymnals ?? []).filter(h => selectedHymnalIds.includes(h.id) && h.lyricsPack);

    return [
        ...biblesToInstall.map((b): PipelineTask => ({
            id: b.id,
            kind: 'bible',
            name: b.name,
            language: b.language,
            url: b.url,
            sizeBytes: b.sizeBytes,
            sha256: b.sha256,
        })),
        ...hymnalsToInstall.map((h): PipelineTask => ({
            id: h.id,
            kind: 'hymnal',
            name: h.name,
            language: h.language,
            url: h.lyricsPack!.url,
            sizeBytes: h.lyricsPack!.sizeBytes,
            sha256: h.lyricsPack!.sha256,
            parts: h.lyricsPack!.parts,
        })),
    ];
}

/**
 * 2-Stage Producer-Consumer Pipeline:
 *  - Download Pool (concurrency = 3): downloads up to 3 `.mrta` archives in parallel
 *  - Import Queue  (concurrency = 1): sequentially unpacks & writes to IndexedDB without contention
 */
export async function executeOnlineInstallPipeline(params: {
    rawTasks: PipelineTask[];
    packsApi: NonNullable<Window['electron']>['ipcRenderer']['hymnalPacks'] | undefined;
    updateQueueItem: (id: string, patch: Partial<InstallQueueItem>) => void;
}): Promise<{ hadError: boolean }> {
    const { rawTasks, packsApi, updateQueueItem } = params;

    // Smart scheduling: start the heaviest archive in slot 1 alongside lighter items in slots 2-3
    const sortedBySize = [...rawTasks].sort((a, b) => a.sizeBytes - b.sizeBytes);
    const tasks: PipelineTask[] = sortedBySize.length >= 3
        ? [sortedBySize[sortedBySize.length - 1], ...sortedBySize.slice(0, -1)]
        : sortedBySize;

    let hadError = false;
    let anyElectronLyrics = false;
    let cursor = 0;
    let importChain: Promise<void> = Promise.resolve();

    const enqueueImport = (fn: () => Promise<void>): Promise<void> => {
        const next = importChain.then(fn, fn);
        importChain = next.catch(() => { });
        return next;
    };

    const runWorker = async () => {
        while (cursor < tasks.length) {
            const task = tasks[cursor++];
            if (!task) break;
            updateQueueItem(task.id, { status: 'downloading', percent: 3 });

            try {
                if (packsApi) {
                    const res = await packsApi.downloadPack({
                        hymnalId: task.id,
                        language: task.language,
                        url: task.url,
                        expectedSha256: task.sha256,
                        expectedBytes: task.sizeBytes,
                        parts: task.parts,
                    });
                    if (!res.success) throw new Error(res.error || 'Download failed');

                    if (task.kind === 'bible' && res.installedBiblePaths) {
                        const biblePaths = res.installedBiblePaths;
                        updateQueueItem(task.id, { status: 'queued', percent: 50 });
                        await enqueueImport(async () => {
                            updateQueueItem(task.id, { status: 'importing', percent: 52 });
                            for (const bp of biblePaths) {
                                await importBibleFromLocalPath(bp, (p) => {
                                    updateQueueItem(task.id, { status: 'importing', percent: 52 + Math.round(p.percent * 0.48) });
                                });
                            }
                            updateQueueItem(task.id, { status: 'done', percent: 100 });
                        });
                    } else {
                        if (res.lyricsInstalled) anyElectronLyrics = true;
                        updateQueueItem(task.id, { status: 'done', percent: 100 });
                    }
                } else {
                    const bytes = await downloadMrtaBytesInBrowser(task.url, task.sizeBytes, (dlPct) => {
                        updateQueueItem(task.id, { status: 'downloading', percent: Math.round(dlPct * 0.5) });
                    });
                    updateQueueItem(task.id, { status: 'queued', percent: 50 });
                    enqueueImport(async () => {
                        try {
                            updateQueueItem(task.id, { status: 'importing', percent: 51 });
                            await importMrtaBytesInBrowser(bytes, (impPct) => {
                                updateQueueItem(task.id, { status: 'importing', percent: 50 + Math.round(impPct * 0.5) });
                            });
                            updateQueueItem(task.id, { status: 'done', percent: 100 });
                        } catch (err) {
                            hadError = true;
                            updateQueueItem(task.id, {
                                status: 'error',
                                error: err instanceof Error ? err.message : String(err),
                            });
                        }
                    });
                }
            } catch (err) {
                hadError = true;
                updateQueueItem(task.id, {
                    status: 'error',
                    error: err instanceof Error ? err.message : String(err),
                });
            }
        }
    };

    const workerCount = Math.min(DOWNLOAD_CONCURRENCY, tasks.length);
    await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
    await importChain;

    if (anyElectronLyrics) {
        await hymnLibraryService.syncFileSystemHymnals();
    }

    return { hadError };
}

export async function executeOfflineArchiveInstall(
    packsApi: NonNullable<NonNullable<Window['electron']>['ipcRenderer']['hymnalPacks']>,
    itemId: string,
    updateQueueItem: (id: string, patch: Partial<InstallQueueItem>) => void
): Promise<'canceled' | 'error' | 'done'> {
    const res = await packsApi.installFromFile();
    if (res.canceled) return 'canceled';
    if (!res.success) {
        updateQueueItem(itemId, { status: 'error', error: res.error || 'Error' });
        return 'error';
    }
    if (res.installedBiblePaths && res.installedBiblePaths.length > 0) {
        for (const bp of res.installedBiblePaths) {
            await importBibleFromLocalPath(bp, (p) => {
                updateQueueItem(itemId, { percent: Math.max(30, Math.round(p.percent * 0.8)) });
            });
        }
    }
    if (res.lyricsInstalled) {
        updateQueueItem(itemId, { percent: 90 });
        await hymnLibraryService.syncFileSystemHymnals();
    }
    updateQueueItem(itemId, { status: 'done', percent: 100 });
    return 'done';
}

export async function executeBrowserBibleImport(
    sqliteFiles: File[],
    updateQueueItem: (id: string, patch: Partial<InstallQueueItem>) => void
): Promise<void> {
    for (const file of sqliteFiles) {
        updateQueueItem(file.name, { status: 'importing', percent: 15 });
        const buf = await file.arrayBuffer();
        await importBibleArrayBuffer(buf, file.name, (p) => {
            updateQueueItem(file.name, { percent: p.percent });
        });
        updateQueueItem(file.name, { status: 'done', percent: 100 });
    }
}
