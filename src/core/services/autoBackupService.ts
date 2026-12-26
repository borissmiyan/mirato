import { db } from '@/core/db';
import { IpcService } from '@/core/services/ipcService';
import type {
    IAudioScope,
    ILogoEntry,
    IMediaBin,
    IMediaItem,
    IPresentationBin,
    IPresentationFile,
    IServiceFile,
    ITemplate,
} from '@/core/types';
import type { IHymnTheme } from '@/core/types/hymn';

const BACKUP_INTERVAL_MS = 12 * 60 * 60 * 1000; // 12 hours
export const MANUAL_DB_RESET_FLAG = 'mirato_manual_db_reset';

export interface BackupSnapshotMeta {
    filename: string;
    size: number;
    mtimeMs: number;
    createdAt: string;
    servicesCount: number;
    presentationsCount: number;
    audioScopesCount: number;
}

export interface BackupRestoreResult {
    filename?: string;
    servicesCount: number;
    presentationsCount: number;
    audioScopesCount: number;
}

type MediaPoolBackupItem = Omit<IMediaItem, 'data'>;

interface BackupPayload {
    version?: string;
    createdAt?: string;
    tables?: {
        serviceFiles?: IServiceFile[];
        presentationFiles?: IPresentationFile[];
        audioScopes?: IAudioScope[];
        presentationBins?: IPresentationBin[];
        mediaBins?: IMediaBin[];
        mediaPool?: MediaPoolBackupItem[];
        templates?: ITemplate[];
        logos?: ILogoEntry[];
        settings?: Array<{ key: string; value: unknown }>;
        hymnThemes?: IHymnTheme[];
        hymnStableIdMap?: unknown[];
    };
}

function reviveDates<T extends { createdAt?: unknown; updatedAt?: unknown; lastOpened?: unknown }>(item: T): T {
    const copy = { ...item };
    if (typeof copy.createdAt === 'string') copy.createdAt = new Date(copy.createdAt);
    if (typeof copy.updatedAt === 'string') copy.updatedAt = new Date(copy.updatedAt);
    if (typeof copy.lastOpened === 'string') copy.lastOpened = new Date(copy.lastOpened);
    return copy;
}

async function readUserPresentations(): Promise<IPresentationFile[]> {
    if (
        typeof db.presentationFiles.where === 'function' &&
        typeof db.presentationFiles.toCollection === 'function' &&
        typeof db.presentationFiles.bulkGet === 'function'
    ) {
        const [allKeys, hymnKeys] = await Promise.all([
            db.presentationFiles.toCollection().primaryKeys(),
            db.presentationFiles.where('hymnalId').notEqual('').primaryKeys(),
        ]);
        const hymnKeySet = new Set(hymnKeys);
        const userKeys = allKeys.filter((k) => !hymnKeySet.has(k));
        if (userKeys.length === 0) return [];
        const rows = await db.presentationFiles.bulkGet(userKeys);
        return rows.filter((p): p is IPresentationFile => Boolean(p && !p.metadata?.isHymnLibraryItem));
    }
    if (typeof db.presentationFiles.filter === 'function') {
        return db.presentationFiles.filter(p => !p.metadata?.isHymnLibraryItem).toArray();
    }
    const all = await db.presentationFiles.toArray();
    return all.filter(p => !p.metadata?.isHymnLibraryItem);
}

/**
 * Service to automatically create periodic disaster recovery snapshots of critical IndexedDB tables
 * and automatically recover user presentations/services if IndexedDB was unexpectedly reset on upgrade.
 */
export class AutoBackupService {
    private static isRunning = false;

    public static async runScheduledBackup(): Promise<boolean> {
        if (!IpcService.isElectron() || this.isRunning) return false;
        // Acquire lock synchronously before any await to prevent React StrictMode / concurrent double runs
        this.isRunning = true;

        try {
            const lastBackupSetting = await db.settings.get('last_auto_backup_time');
            const lastBackupTime = typeof lastBackupSetting?.value === 'number' ? lastBackupSetting.value : 0;
            const now = Date.now();

            if (now - lastBackupTime < BACKUP_INTERVAL_MS) {
                return false;
            }

            return await this.createSnapshot();
        } catch (err) {
            console.warn('[AutoBackupService] Scheduled backup check failed:', err);
            return false;
        } finally {
            this.isRunning = false;
        }
    }

    public static async createSnapshot(): Promise<boolean> {
        if (!IpcService.isElectron()) return false;

        try {
            const [
                services,
                presentations,
                audioScopes,
                presentationBins,
                mediaBins,
                rawMediaPool,
                templates,
                logos,
                settings,
                hymnThemes,
                hymnMap,
            ] = await Promise.all([
                db.serviceFiles.toArray(),
                readUserPresentations(),
                typeof db.audioScopes?.toArray === 'function' ? db.audioScopes.toArray() : Promise.resolve([]),
                typeof db.presentationBins?.toArray === 'function' ? db.presentationBins.toArray() : Promise.resolve([]),
                typeof db.mediaBins?.toArray === 'function' ? db.mediaBins.toArray() : Promise.resolve([]),
                typeof db.mediaPool?.toArray === 'function' ? db.mediaPool.toArray() : Promise.resolve([]),
                db.templates.toArray(),
                db.logos.toArray(),
                db.settings.toArray(),
                db.hymnThemes.toArray(),
                db.hymnStableIdMap.toArray(),
            ]);

            const mediaPool: MediaPoolBackupItem[] = rawMediaPool.map((item: IMediaItem) => {
                const { data: _blob, ...meta } = item;
                return meta;
            });

            // Never overwrite rotation with an empty snapshot when DB has zero user data
            if (services.length === 0 && presentations.length === 0) {
                console.warn('[AutoBackupService] Skipping empty snapshot (0 services, 0 presentations).');
                return false;
            }

            const payload: BackupPayload = {
                version: '2.2',
                createdAt: new Date().toISOString(),
                tables: {
                    serviceFiles: services,
                    presentationFiles: presentations,
                    audioScopes,
                    presentationBins,
                    mediaBins,
                    mediaPool,
                    templates,
                    logos,
                    settings,
                    hymnThemes,
                    hymnStableIdMap: hymnMap,
                },
            };

            const json = JSON.stringify(payload);
            const result = await IpcService.invoke<{ success: boolean; path?: string }>('backup:save-snapshot', json);

            if (result?.success) {
                await db.settings.put({ key: 'last_auto_backup_time', value: Date.now() });
                console.log('[AutoBackupService] Backup successfully created at:', result.path);
                return true;
            }

            return false;
        } catch (err) {
            console.error('[AutoBackupService] Backup creation failed:', err);
            return false;
        }
    }

    public static async listSnapshots(): Promise<BackupSnapshotMeta[]> {
        if (!IpcService.isElectron()) return [];
        try {
            const list = await IpcService.invoke<BackupSnapshotMeta[]>('backup:list-snapshots');
            return Array.isArray(list) ? list : [];
        } catch (err) {
            console.warn('[AutoBackupService] Failed to list snapshots:', err);
            return [];
        }
    }

    public static async restoreFromSnapshotJson(json: string, filename?: string): Promise<BackupRestoreResult> {
        const parsed = JSON.parse(json) as BackupPayload;
        const tables = parsed?.tables;
        if (!tables || typeof tables !== 'object') {
            throw new Error('Invalid backup snapshot format: missing tables');
        }

        const services = (Array.isArray(tables.serviceFiles) ? tables.serviceFiles : []).map(reviveDates);
        const presentations = (Array.isArray(tables.presentationFiles) ? tables.presentationFiles : []).map(reviveDates);
        const audioScopes = Array.isArray(tables.audioScopes) ? tables.audioScopes : [];
        const presentationBins = Array.isArray(tables.presentationBins) ? tables.presentationBins : [];
        const mediaBins = Array.isArray(tables.mediaBins) ? tables.mediaBins : [];
        const mediaPool = Array.isArray(tables.mediaPool) ? tables.mediaPool : [];
        const templates = Array.isArray(tables.templates) ? tables.templates : [];
        const logos = Array.isArray(tables.logos) ? tables.logos : [];
        const hymnThemes = Array.isArray(tables.hymnThemes) ? tables.hymnThemes : [];
        const hymnStableIdMap = Array.isArray(tables.hymnStableIdMap) ? tables.hymnStableIdMap : [];

        if (services.length > 0 && typeof db.serviceFiles.bulkPut === 'function') {
            await db.serviceFiles.bulkPut(services);
        }
        if (presentations.length > 0 && typeof db.presentationFiles.bulkPut === 'function') {
            await db.presentationFiles.bulkPut(presentations);
        }
        if (audioScopes.length > 0 && typeof db.audioScopes?.bulkPut === 'function') {
            await db.audioScopes.bulkPut(audioScopes);
        }
        if (presentationBins.length > 0 && typeof db.presentationBins?.bulkPut === 'function') {
            await db.presentationBins.bulkPut(presentationBins);
        }
        if (mediaBins.length > 0 && typeof db.mediaBins?.bulkPut === 'function') {
            await db.mediaBins.bulkPut(mediaBins);
        }
        if (mediaPool.length > 0 && typeof db.mediaPool?.bulkPut === 'function') {
            const existingMedia = typeof db.mediaPool.toArray === 'function' ? await db.mediaPool.toArray() : [];
            const existingById = new Map(existingMedia.map((m) => [m.id, m]));
            const merged = mediaPool.map((item) => {
                const prev = existingById.get(item.id);
                return prev?.data ? { ...item, data: prev.data } : item;
            });
            await db.mediaPool.bulkPut(merged);
        }
        if (templates.length > 0 && typeof db.templates?.bulkPut === 'function') {
            await db.templates.bulkPut(templates);
        }
        if (logos.length > 0 && typeof db.logos?.bulkPut === 'function') {
            await db.logos.bulkPut(logos);
        }
        if (hymnThemes.length > 0 && typeof db.hymnThemes?.bulkPut === 'function') {
            await db.hymnThemes.bulkPut(hymnThemes);
        }
        if (hymnStableIdMap.length > 0 && typeof db.hymnStableIdMap?.bulkPut === 'function') {
            await db.hymnStableIdMap.bulkPut(hymnStableIdMap as never[]);
        }

        if (typeof db.settings?.put === 'function') {
            await db.settings.put({ key: 'last_auto_backup_time', value: Date.now() });
        }

        return {
            filename,
            servicesCount: services.length,
            presentationsCount: presentations.length,
            audioScopesCount: audioScopes.length,
        };
    }

    public static async restoreFromSnapshotFile(filename: string): Promise<BackupRestoreResult> {
        const res = await IpcService.invoke<{ success: boolean; data?: string; error?: string }>(
            'backup:read-snapshot',
            filename
        );
        if (!res?.success || !res.data) {
            throw new Error(res?.error || `Failed to read snapshot ${filename}`);
        }
        return await this.restoreFromSnapshotJson(res.data, filename);
    }

    public static async revealSnapshot(filename: string): Promise<boolean> {
        if (!IpcService.isElectron()) return false;
        return Boolean(await IpcService.invoke<boolean>('backup:reveal-snapshot', filename));
    }

    public static async openBackupsFolder(): Promise<boolean> {
        if (!IpcService.isElectron()) return false;
        return Boolean(await IpcService.invoke<boolean>('backup:open-folder'));
    }

    public static async exportSnapshot(filename: string): Promise<{ success: boolean; canceled?: boolean; path?: string; error?: string }> {
        if (!IpcService.isElectron()) return { success: false, error: 'Desktop only' };
        const res = await IpcService.invoke<{ success: boolean; canceled?: boolean; path?: string; error?: string }>(
            'backup:export-snapshot',
            filename
        );
        return res ?? { success: false };
    }

    public static async shareSnapshot(filename: string): Promise<{ success: boolean; canceled?: boolean; mode?: string; error?: string }> {
        if (!IpcService.isElectron()) return { success: false, error: 'Desktop only' };
        const res = await IpcService.invoke<{ success: boolean; canceled?: boolean; mode?: string; error?: string }>(
            'backup:share-snapshot',
            filename
        );
        return res ?? { success: false };
    }

    public static async copySnapshotToClipboard(filename: string): Promise<boolean> {
        if (!IpcService.isElectron()) return false;
        const res = await IpcService.invoke<{ success: boolean }>('backup:copy-snapshot', filename);
        return Boolean(res?.success);
    }

    public static async deleteSnapshot(filename: string): Promise<boolean> {
        if (!IpcService.isElectron()) return false;
        const res = await IpcService.invoke<{ success: boolean }>('backup:delete-snapshot', filename);
        return Boolean(res?.success);
    }

    public static async importSnapshotFromDialog(): Promise<{ canceled: boolean; result?: BackupRestoreResult }> {
        if (!IpcService.isElectron()) return { canceled: true };
        const res = await IpcService.invoke<{ success: boolean; canceled?: boolean; filename?: string; data?: string; error?: string }>(
            'backup:import-snapshot-file'
        );
        if (!res || res.canceled) return { canceled: true };
        if (!res.success || !res.data) {
            throw new Error(res.error || 'Failed to read selected backup file');
        }
        const restored = await this.restoreFromSnapshotJson(res.data, res.filename);
        return { canceled: false, result: restored };
    }

    /**
     * Re-indexes permanent disk media files (<userData>/media/{videos,audio,images})
     * back into `db.mediaPool` whenever IndexedDB lost its media catalog.
     * Never duplicates existing entries.
     */
    public static async reconcileDiskMediaToPool(): Promise<number> {
        if (!IpcService.isElectron() || typeof db.mediaPool?.bulkPut !== 'function') return 0;
        try {
            const diskFiles = await IpcService.invoke<Array<{
                id: string;
                name: string;
                path: string;
                type: 'video' | 'audio' | 'image';
                createdAt: number;
            }>>('media:scan-disk-media');
            if (!Array.isArray(diskFiles) || diskFiles.length === 0) return 0;

            const existing = typeof db.mediaPool.toArray === 'function' ? await db.mediaPool.toArray() : [];
            const existingIds = new Set(existing.map((m) => m.id));
            const missing: IMediaItem[] = diskFiles
                .filter((f) => f.id && !existingIds.has(f.id))
                .map((f) => ({
                    id: f.id,
                    name: f.name,
                    path: f.path,
                    type: f.type,
                    createdAt: f.createdAt || Date.now(),
                }));

            if (missing.length === 0) return 0;
            await db.mediaPool.bulkPut(missing);
            console.log(`[AutoBackupService] Reconciled ${missing.length} permanent disk media file(s) into mediaPool.`);
            return missing.length;
        } catch (err) {
            console.warn('[AutoBackupService] Failed to reconcile disk media:', err);
            return 0;
        }
    }

    /**
     * Automatically recovers the most recent non-empty backup snapshot if IndexedDB was
     * unexpectedly wiped (e.g. Electron/Chromium upgrade reset) and the user did not
     * explicitly request a manual DB reset. Also reconciles permanent disk media if `mediaPool` is empty.
     */
    public static async autoRecoverIfEmpty(): Promise<BackupRestoreResult | null> {
        if (!IpcService.isElectron()) return null;

        try {
            if (typeof localStorage !== 'undefined' && localStorage.getItem(MANUAL_DB_RESET_FLAG) === 'true') {
                localStorage.removeItem(MANUAL_DB_RESET_FLAG);
                return null;
            }

            const [services, presentations, mediaCount] = await Promise.all([
                db.serviceFiles.toArray(),
                readUserPresentations(),
                typeof db.mediaPool?.count === 'function' ? db.mediaPool.count() : Promise.resolve(1),
            ]);

            if (services.length > 0 || presentations.length > 0) {
                if (mediaCount === 0) {
                    await this.reconcileDiskMediaToPool();
                }
                return null;
            }

            const snapshots = await this.listSnapshots();
            const bestSnapshot = snapshots.find(
                (s) => s.servicesCount > 0 || s.presentationsCount > 0
            );
            if (!bestSnapshot) {
                if (mediaCount === 0) {
                    await this.reconcileDiskMediaToPool();
                }
                return null;
            }

            console.warn(
                `[AutoBackupService] Empty DB detected on launch. Auto-recovering from ${bestSnapshot.filename} (${bestSnapshot.servicesCount} services, ${bestSnapshot.presentationsCount} presentations)...`
            );
            const restored = await this.restoreFromSnapshotFile(bestSnapshot.filename);
            await this.reconcileDiskMediaToPool();
            return restored;
        } catch (err) {
            console.error('[AutoBackupService] Auto-recovery failed:', err);
            return null;
        }
    }
}
