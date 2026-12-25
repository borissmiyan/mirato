import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { IAudioScope, IPresentationFile, IServiceFile } from '@/core/types';

const store = {
    services: new Map<string, IServiceFile>(),
    presentations: new Map<string, IPresentationFile>(),
    audioScopes: new Map<string, IAudioScope>(),
    settings: new Map<string, { key: string; value: unknown }>(),
};

vi.mock('@/core/db', () => ({
    db: {
        serviceFiles: {
            toArray: vi.fn(async () => Array.from(store.services.values())),
            bulkPut: vi.fn(async (items: IServiceFile[]) => {
                for (const i of items) store.services.set(i.id, i);
            }),
        },
        presentationFiles: {
            toArray: vi.fn(async () => Array.from(store.presentations.values())),
            bulkPut: vi.fn(async (items: IPresentationFile[]) => {
                for (const i of items) store.presentations.set(i.id, i);
            }),
        },
        audioScopes: {
            toArray: vi.fn(async () => Array.from(store.audioScopes.values())),
            bulkPut: vi.fn(async (items: IAudioScope[]) => {
                for (const i of items) store.audioScopes.set(i.id, i);
            }),
        },
        presentationBins: { toArray: vi.fn(async () => []), bulkPut: vi.fn(async () => {}) },
        mediaBins: { toArray: vi.fn(async () => []), bulkPut: vi.fn(async () => {}) },
        templates: { toArray: vi.fn(async () => []), bulkPut: vi.fn(async () => {}) },
        logos: { toArray: vi.fn(async () => []), bulkPut: vi.fn(async () => {}) },
        hymnThemes: { toArray: vi.fn(async () => []), bulkPut: vi.fn(async () => {}) },
        hymnStableIdMap: { toArray: vi.fn(async () => []) },
        settings: {
            toArray: vi.fn(async () => Array.from(store.settings.values())),
            get: vi.fn(async (key: string) => store.settings.get(key)),
            put: vi.fn(async (entry: { key: string; value: unknown }) => {
                store.settings.set(entry.key, entry);
            }),
        },
    },
}));

import { AutoBackupService, MANUAL_DB_RESET_FLAG } from './autoBackupService';
import { IpcService } from './ipcService';

describe('AutoBackupService disaster recovery & empty-snapshot guard', () => {
    beforeEach(() => {
        store.services.clear();
        store.presentations.clear();
        store.audioScopes.clear();
        store.settings.clear();
        localStorage.clear();
        vi.restoreAllMocks();
        vi.spyOn(IpcService, 'isElectron').mockReturnValue(true);
    });

    it('refuses to save an empty snapshot when DB has 0 services and 0 presentations', async () => {
        const invokeSpy = vi.spyOn(IpcService, 'invoke').mockResolvedValue({ success: true });
        const result = await AutoBackupService.createSnapshot();
        expect(result).toBe(false);
        expect(invokeSpy).not.toHaveBeenCalled();
    });

    it('auto-recovers from the latest non-empty backup snapshot when DB is empty on launch', async () => {
        const snapshotJson = JSON.stringify({
            version: '2.1',
            createdAt: '2026-12-19T03:21:14.000Z',
            tables: {
                serviceFiles: [
                    {
                        id: 'srv-1',
                        name: 'Tokmok Church',
                        presentationIds: ['pres-1'],
                        masterPresentationId: 'pres-1',
                        createdAt: '2026-12-01T00:00:00.000Z',
                        updatedAt: '2026-12-19T00:00:00.000Z',
                    },
                ],
                presentationFiles: [
                    {
                        id: 'pres-1',
                        name: 'Sunday Service',
                        isMaster: true,
                        serviceId: 'srv-1',
                        slides: [],
                        createdAt: '2026-12-01T00:00:00.000Z',
                        updatedAt: '2026-12-19T00:00:00.000Z',
                    },
                ],
                audioScopes: [
                    {
                        id: 'scope-1',
                        presentationId: 'pres-1',
                        startSlideId: 's1',
                        endSlideId: 's2',
                        fileId: 'audio-1',
                        volume: 1,
                        loop: false,
                    },
                ],
            },
        });

        vi.spyOn(IpcService, 'invoke').mockImplementation(async (channel: string) => {
            if (channel === 'backup:list-snapshots') {
                return [
                    { filename: 'deck-ce-backup-2026-12-25.json', size: 28000, mtimeMs: 2, createdAt: '2026-12-25T06:11:35Z', servicesCount: 0, presentationsCount: 0, audioScopesCount: 0 },
                    { filename: 'deck-ce-backup-2026-12-19.json', size: 22000000, mtimeMs: 1, createdAt: '2026-12-19T03:21:14Z', servicesCount: 1, presentationsCount: 1, audioScopesCount: 1 },
                ];
            }
            if (channel === 'backup:read-snapshot') {
                return { success: true, data: snapshotJson };
            }
            return null;
        });

        const recovered = await AutoBackupService.autoRecoverIfEmpty();
        expect(recovered).not.toBeNull();
        expect(recovered!.filename).toBe('deck-ce-backup-2026-12-19.json');
        expect(recovered!.servicesCount).toBe(1);
        expect(recovered!.presentationsCount).toBe(1);
        expect(recovered!.audioScopesCount).toBe(1);
        expect(store.services.get('srv-1')?.name).toBe('Tokmok Church');
        expect(store.presentations.get('pres-1')?.name).toBe('Sunday Service');
        expect(store.audioScopes.get('scope-1')?.presentationId).toBe('pres-1');
    });

    it('skips auto-recovery when user explicitly triggered manual DB reset', async () => {
        localStorage.setItem(MANUAL_DB_RESET_FLAG, 'true');
        const invokeSpy = vi.spyOn(IpcService, 'invoke');

        const recovered = await AutoBackupService.autoRecoverIfEmpty();
        expect(recovered).toBeNull();
        expect(invokeSpy).not.toHaveBeenCalled();
        expect(localStorage.getItem(MANUAL_DB_RESET_FLAG)).toBeNull();
    });
});
