import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { IMediaItem } from '@/core/types';

const mockDb = vi.hoisted(() => ({
    mediaPool: { update: vi.fn() },
}));
const mockIpc = vi.hoisted(() => ({
    isElectron: vi.fn(),
    selectFile: vi.fn(),
    selectFolder: vi.fn(),
    readDirectoryRecursive: vi.fn(),
}));
const readLocalFileSafeMock = vi.hoisted(() => vi.fn());
const mediaCachePutMock = vi.hoisted(() => vi.fn());

vi.mock('@/core/db', () => ({ db: mockDb }));
vi.mock('@/core/services/ipcService', () => ({ ipcService: mockIpc }));
vi.mock('./mediaPackingUtils', () => ({ readLocalFileSafe: (...args: unknown[]) => readLocalFileSafeMock(...args) }));
vi.mock('@/core/utils/mediaCache', () => ({ mediaCache: { put: mediaCachePutMock } }));
vi.mock('@/core/utils/toast', () => ({
    toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

import { MediaRelinkService } from './MediaRelinkService';

function makeMissingItem(id: string, name: string, path: string): IMediaItem {
    return { id, name, type: 'video', path, createdAt: 1, isMissing: true };
}

describe('MediaRelinkService', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockIpc.isElectron.mockReturnValue(true);
    });

    it('relinkSingleItem updates mediaPool record, clears isMissing, and caches loaded blob', async () => {
        const blob = new Blob(['video-bytes']);
        mockIpc.selectFile.mockResolvedValue(['/new/dir/sermon.mp4']);
        readLocalFileSafeMock.mockResolvedValue(blob);

        const ok = await MediaRelinkService.relinkSingleItem(makeMissingItem('m1', 'old.mp4', '/old/old.mp4'));

        expect(ok).toBe(true);
        expect(mockDb.mediaPool.update).toHaveBeenCalledWith(
            'm1',
            expect.objectContaining({
                path: '/new/dir/sermon.mp4',
                name: 'sermon.mp4',
                isMissing: false,
                data: blob,
            }),
        );
        expect(mediaCachePutMock).toHaveBeenCalledWith('m1', blob);
    });

    it('batchRelinkFromFolder matches files case-insensitively and reports relinked vs stillMissing counts', async () => {
        mockIpc.selectFolder.mockResolvedValue('/media-backup');
        mockIpc.readDirectoryRecursive.mockResolvedValue(['/media-backup/sub/INTRO.MP4']);
        readLocalFileSafeMock.mockResolvedValue(new Blob(['ok']));

        const items = [
            makeMissingItem('m1', 'intro.mp4', '/old/intro.mp4'),
            makeMissingItem('m2', 'missing-forever.mp4', '/old/missing-forever.mp4'),
        ];

        const result = await MediaRelinkService.batchRelinkFromFolder(items);

        expect(result).toEqual({ relinkedCount: 1, stillMissingCount: 1 });
        expect(mockDb.mediaPool.update).toHaveBeenCalledTimes(1);
        expect(mockDb.mediaPool.update).toHaveBeenCalledWith(
            'm1',
            expect.objectContaining({ path: '/media-backup/sub/INTRO.MP4', isMissing: false }),
        );
    });
});
