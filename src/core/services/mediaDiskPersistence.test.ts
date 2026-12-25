import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db';
import { AutoBackupService } from './autoBackupService';
import { IpcService } from './ipcService';

describe('Permanent disk media persistence & mediaPool backup/reconcile', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        vi.spyOn(IpcService, 'isElectron').mockReturnValue(true);
    });

    it('includes mediaPool metadata (without binary Blob) in createSnapshot() and restores it without losing existing blobs', async () => {
        let savedJson = '';
        vi.spyOn(IpcService, 'invoke').mockImplementation(async (channel: string, payload?: unknown) => {
            if (channel === 'backup:save-snapshot') {
                savedJson = String(payload || '');
                return { success: true, path: '/mock/mirato-backup.json' };
            }
            return null;
        });

        const fakeBlob = new Blob(['img'], { type: 'image/webp' });
        vi.spyOn(db.serviceFiles, 'toArray').mockResolvedValue([]);
        vi.spyOn(db.presentationFiles, 'toCollection').mockReturnValue({
            primaryKeys: async () => ['p1'],
        } as never);
        vi.spyOn(db.presentationFiles, 'where').mockReturnValue({
            notEqual: () => ({ primaryKeys: async () => [] }),
        } as never);
        vi.spyOn(db.presentationFiles, 'bulkGet').mockResolvedValue([{ id: 'p1', name: 'Sabbath' } as never]);
        vi.spyOn(db.audioScopes, 'toArray').mockResolvedValue([]);
        vi.spyOn(db.presentationBins, 'toArray').mockResolvedValue([]);
        vi.spyOn(db.mediaBins, 'toArray').mockResolvedValue([]);
        vi.spyOn(db.mediaPool, 'toArray').mockResolvedValue([
            {
                id: 'hash-img-1',
                name: 'sabbath-bg.webp',
                path: '/userData/media/images/hash-img-1.webp',
                type: 'image',
                data: fakeBlob,
                createdAt: 1700000000000,
            },
        ]);
        vi.spyOn(db.templates, 'toArray').mockResolvedValue([]);
        vi.spyOn(db.logos, 'toArray').mockResolvedValue([]);
        vi.spyOn(db.settings, 'toArray').mockResolvedValue([]);
        vi.spyOn(db.settings, 'put').mockResolvedValue('last_auto_backup_time');
        vi.spyOn(db.hymnThemes, 'toArray').mockResolvedValue([]);
        vi.spyOn(db.hymnStableIdMap, 'toArray').mockResolvedValue([]);

        const ok = await AutoBackupService.createSnapshot();
        expect(ok).toBe(true);

        const parsed = JSON.parse(savedJson);
        expect(parsed.tables.mediaPool).toHaveLength(1);
        expect(parsed.tables.mediaPool[0].id).toBe('hash-img-1');
        expect(parsed.tables.mediaPool[0].path).toBe('/userData/media/images/hash-img-1.webp');
        expect(parsed.tables.mediaPool[0].data).toBeUndefined();

        const bulkPutSpy = vi.spyOn(db.mediaPool, 'bulkPut').mockResolvedValue('hash-img-1');
        vi.spyOn(db.presentationFiles, 'bulkPut').mockResolvedValue('p1');
        await AutoBackupService.restoreFromSnapshotJson(savedJson, 'mirato-backup.json');
        expect(bulkPutSpy).toHaveBeenCalledWith([
            expect.objectContaining({
                id: 'hash-img-1',
                path: '/userData/media/images/hash-img-1.webp',
                data: fakeBlob,
            }),
        ]);
    });

    it('reconcileDiskMediaToPool() re-indexes missing disk videos/audio/images into db.mediaPool without duplicating existing items', async () => {
        vi.spyOn(IpcService, 'invoke').mockImplementation(async (channel: string) => {
            if (channel === 'media:scan-disk-media') {
                return [
                    { id: 'vid-1', name: 'vid-1.mp4', path: '/userData/media/videos/vid-1.mp4', type: 'video', createdAt: 100 },
                    { id: 'aud-1', name: 'aud-1.mp3', path: '/userData/media/audio/aud-1.mp3', type: 'audio', createdAt: 200 },
                    { id: 'existing-1', name: 'existing-1.webp', path: '/userData/media/images/existing-1.webp', type: 'image', createdAt: 300 },
                ];
            }
            return null;
        });

        vi.spyOn(db.mediaPool, 'toArray').mockResolvedValue([
            { id: 'existing-1', name: 'Already Here', path: '/userData/media/images/existing-1.webp', type: 'image', createdAt: 300 },
        ]);
        const bulkPutSpy = vi.spyOn(db.mediaPool, 'bulkPut').mockResolvedValue('aud-1');

        const restoredCount = await AutoBackupService.reconcileDiskMediaToPool();
        expect(restoredCount).toBe(2);
        expect(bulkPutSpy).toHaveBeenCalledWith([
            { id: 'vid-1', name: 'vid-1.mp4', path: '/userData/media/videos/vid-1.mp4', type: 'video', createdAt: 100 },
            { id: 'aud-1', name: 'aud-1.mp3', path: '/userData/media/audio/aud-1.mp3', type: 'audio', createdAt: 200 },
        ]);
    });
});
