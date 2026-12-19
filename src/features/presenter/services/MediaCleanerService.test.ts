import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { IMediaItem } from '@/core/types';

const mockDb = vi.hoisted(() => ({
    presentationFiles: { toArray: vi.fn() },
    templates: { toArray: vi.fn() },
    hymnThemes: { toArray: vi.fn() },
    logos: { toArray: vi.fn() },
    backgrounds: { toArray: vi.fn() },
    mediaPool: { toArray: vi.fn(), bulkDelete: vi.fn() },
}));

vi.mock('@/core/db', () => ({ db: mockDb }));

import { MediaCleanerService } from './MediaCleanerService';

describe('MediaCleanerService (orphan media scanner)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockDb.presentationFiles.toArray.mockResolvedValue([]);
        mockDb.templates.toArray.mockResolvedValue([]);
        mockDb.hymnThemes.toArray.mockResolvedValue([]);
        mockDb.logos.toArray.mockResolvedValue([]);
        mockDb.backgrounds.toArray.mockResolvedValue([]);
        mockDb.mediaPool.toArray.mockResolvedValue([]);
    });

    it('preserves media referenced by slides, templates, hymn themes, logos, and flags only true orphans', async () => {
        mockDb.presentationFiles.toArray.mockResolvedValue([
            {
                id: 'pres-1',
                slides: [
                    {
                        id: 's-1',
                        type: 'normal',
                        backgroundLayer: { mediaId: 'm-bg' },
                        videoSettings: { mediaId: 'm-video' },
                        layers: [{ image: { id: 'm-layer-img' } }],
                        timerActions: [{ payload: { mediaId: 'm-timer' } }],
                        audioScope: { tracks: [{ mediaId: 'm-audio' }] },
                    },
                ],
            },
        ]);
        mockDb.templates.toArray.mockResolvedValue([
            { id: 'tpl-1', background: [{ mediaId: 'm-tpl-bg' }], templateSlides: [] },
        ]);
        mockDb.hymnThemes.toArray.mockResolvedValue([
            { id: 'ht-1', background: [{ path: '/media/theme-bg.jpg' }] },
        ]);
        mockDb.logos.toArray.mockResolvedValue([{ id: 'm-logo' }]);
        mockDb.backgrounds.toArray.mockResolvedValue([{ id: 'm-reg-bg' }]);

        const makeItem = (id: string, size: number, path = ''): IMediaItem => ({
            id,
            name: `${id}.bin`,
            type: 'image',
            path,
            createdAt: 1,
            data: new Blob([new Uint8Array(size)]),
        });

        mockDb.mediaPool.toArray.mockResolvedValue([
            makeItem('m-bg', 100),
            makeItem('m-video', 200),
            makeItem('m-layer-img', 300),
            makeItem('m-timer', 400),
            makeItem('m-audio', 500),
            makeItem('m-tpl-bg', 600),
            makeItem('m-by-path', 700, '/media/theme-bg.jpg'),
            makeItem('m-logo', 800),
            makeItem('m-reg-bg', 900),
            makeItem('orphan-1', 1024),
            makeItem('orphan-2', 2048),
        ]);

        const { orphans, orphanBytes } = await MediaCleanerService.scanOrphans();

        expect(orphans.map((o) => o.id)).toEqual(['orphan-1', 'orphan-2']);
        expect(orphanBytes).toBe(3072);
    });
});
