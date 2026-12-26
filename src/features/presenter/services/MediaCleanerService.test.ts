import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { IMediaItem } from '@/core/types';

const mockDb = vi.hoisted(() => ({
    presentationFiles: { toArray: vi.fn() },
    audioScopes: { toArray: vi.fn() },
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
        mockDb.audioScopes.toArray.mockResolvedValue([]);
        mockDb.templates.toArray.mockResolvedValue([]);
        mockDb.hymnThemes.toArray.mockResolvedValue([]);
        mockDb.logos.toArray.mockResolvedValue([]);
        mockDb.backgrounds.toArray.mockResolvedValue([]);
        mockDb.mediaPool.toArray.mockResolvedValue([]);
    });

    it('preserves media referenced by slides, relational audioScopes, templates, templateSlides, hymn themes, logos, and flags only true orphans', async () => {
        mockDb.presentationFiles.toArray.mockResolvedValue([
            {
                id: 'pres-1',
                slides: [
                    {
                        id: 's-1',
                        type: 'normal',
                        backgroundOverride: [{ id: 'l-bg', type: 'image', visible: true, opacity: 1, blendMode: 'normal', image: { id: 'm-bg', url: 'm-bg' } }],
                        videoSettings: { mediaId: 'm-video' },
                        content: {
                            canvasItems: [
                                {
                                    id: 'ci-1',
                                    type: 'shape',
                                    fills: [{ id: 'f-1', type: 'image', visible: true, opacity: 1, blendMode: 'normal', image: { id: 'm-layer-img', url: 'm-layer-img' } }],
                                },
                            ],
                        },
                        timerSettings: {
                            triggers: [
                                { id: 'tr-1', actions: [{ type: 'play_sound', payload: { soundId: 'm-timer' } }] },
                            ],
                        },
                    },
                ],
            },
        ]);
        mockDb.audioScopes.toArray.mockResolvedValue([
            { id: 'sc-1', presentationId: 'pres-1', fileId: 'm-audio', startSlideId: 's-1', endSlideId: 's-1' },
        ]);
        mockDb.templates.toArray.mockResolvedValue([
            {
                id: 'tpl-1',
                background: [{ id: 'l-tpl', type: 'image', image: { id: 'm-tpl-bg', url: 'm-tpl-bg' } }],
                templateSlides: [
                    {
                        id: 'ts-1',
                        name: 'Sub',
                        backgroundOverride: [{ id: 'l-ts', type: 'image', image: { id: 'm-ts-bg', url: 'm-ts-bg' } }],
                    },
                ],
            },
        ]);
        mockDb.hymnThemes.toArray.mockResolvedValue([
            { id: 'ht-1', background: [{ id: 'l-ht', type: 'image', image: { url: '/media/theme-bg.jpg' } }] },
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
            makeItem('m-ts-bg', 650),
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
