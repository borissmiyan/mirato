import { describe, it, expect, vi, beforeEach } from 'vitest';
import { buildInstallPipelineTasks, executeOfflineArchiveInstall } from './onboardingInstallRunner';
import type { RemoteHymnalCatalog } from '@/features/hymns/services/hymnalRemoteCatalog';

const syncMock = vi.fn(async () => {});
const importBiblePathMock = vi.fn(async () => {});

vi.mock('@/features/hymns/services/hymnLibraryService', () => ({
    hymnLibraryService: {
        syncFileSystemHymnals: () => syncMock(),
    },
}));

vi.mock('../services/biblePackImporter', () => ({
    importBibleFromLocalPath: () => importBiblePathMock(),
    importBibleArrayBuffer: vi.fn(async () => {}),
}));

vi.mock('../services/browserMrtaInstaller', () => ({
    downloadMrtaBytesInBrowser: vi.fn(async () => new Uint8Array()),
    importMrtaBytesInBrowser: vi.fn(async () => {}),
}));

describe('onboardingInstallRunner (module selection & offline archive install)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('builds ordered pipeline tasks for selected Bibles and Hymnals', () => {
        const catalog: RemoteHymnalCatalog = {
            version: 1,
            generatedAt: '2026-01-01',
            bibles: [
                { id: 'rst', name: 'Синодальный', language: 'ru', url: 'https://example.com/rst.mrta', sizeBytes: 1000, isDefault: true },
                { id: 'kjv', name: 'KJV', language: 'en', url: 'https://example.com/kjv.mrta', sizeBytes: 1200 },
            ],
            hymnals: [
                {
                    id: 'gn',
                    name: 'Гимны Надежды',
                    language: 'ru',
                    lyricsPack: { url: 'https://example.com/gn.mrta', sizeBytes: 5000, sha256: 'abc' },
                },
            ],
        } as unknown as RemoteHymnalCatalog;

        const tasks = buildInstallPipelineTasks(catalog, ['rst'], ['gn']);
        expect(tasks).toHaveLength(2);
        expect(tasks[0]).toMatchObject({ id: 'rst', kind: 'bible', language: 'ru' });
        expect(tasks[1]).toMatchObject({ id: 'gn', kind: 'hymnal', language: 'ru' });
    });

    it('handles offline .mrta archive install: canceled, error, and success with Bible + Lyrics sync', async () => {
        const updateQueue = vi.fn();

        const canceledApi = { installFromFile: vi.fn(async () => ({ success: false, canceled: true })) };
        expect(await executeOfflineArchiveInstall(canceledApi as never, 'off-1', updateQueue)).toBe('canceled');

        const failedApi = { installFromFile: vi.fn(async () => ({ success: false, error: 'Corrupt archive' })) };
        expect(await executeOfflineArchiveInstall(failedApi as never, 'off-1', updateQueue)).toBe('error');
        expect(updateQueue).toHaveBeenCalledWith('off-1', { status: 'error', error: 'Corrupt archive' });

        const okApi = {
            installFromFile: vi.fn(async () => ({
                success: true,
                installedBiblePaths: ['/tmp/rst.sqlite3'],
                lyricsInstalled: true,
            })),
        };
        expect(await executeOfflineArchiveInstall(okApi as never, 'off-1', updateQueue)).toBe('done');
        expect(importBiblePathMock).toHaveBeenCalledTimes(1);
        expect(syncMock).toHaveBeenCalledTimes(1);
    });
});
