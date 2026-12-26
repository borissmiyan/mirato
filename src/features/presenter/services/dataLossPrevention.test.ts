import { describe, it, expect, vi, beforeEach } from 'vitest';
import { findOverlappingScopes } from '../utils/timelineUtils';
import { StorageOptimizationService } from '@/core/services/StorageOptimizationService';
import { db } from '@/core/db';
import type { IAudioScope, ICanvasSlide, IPresentationFile, ITemplate } from '@/core/types';

vi.mock('@/core/db', () => ({
    db: {
        presentationFiles: { toArray: vi.fn(), get: vi.fn(), update: vi.fn() },
        templates: { toArray: vi.fn() },
        hymnThemes: { toArray: vi.fn() },
        logos: { toArray: vi.fn() },
        audioScopes: { toArray: vi.fn() },
        backgrounds: { toArray: vi.fn(), bulkDelete: vi.fn() },
        mediaPool: { toArray: vi.fn(), bulkDelete: vi.fn() },
    },
}));

describe('Data Loss Prevention & Schema Parity (Batch 1A)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(db.presentationFiles.toArray).mockResolvedValue([]);
        vi.mocked(db.templates.toArray).mockResolvedValue([]);
        vi.mocked(db.hymnThemes.toArray).mockResolvedValue([]);
        vi.mocked(db.logos.toArray).mockResolvedValue([]);
        vi.mocked(db.audioScopes.toArray).mockResolvedValue([]);
    });

    it('A-02: StorageOptimizationService preserves media referenced in templateSlides and tmpl.canvasItems', async () => {
        const tmpl: Partial<ITemplate> = {
            id: 'tmpl-1',
            name: 'Worship Template',
            canvasItems: [
                {
                    id: 'ci-top',
                    type: 'shape',
                    fills: [{ id: 'f1', type: 'image', visible: true, opacity: 1, blendMode: 'normal', image: { id: 'media-top-canvas', url: 'media-top-canvas' } }],
                } as never,
            ],
            templateSlides: [
                {
                    id: 'ts-1',
                    name: 'Title',
                    type: 'normal',
                    backgroundOverride: [
                        { id: 'bg-l1', type: 'image', visible: true, opacity: 1, blendMode: 'normal', image: { id: 'media-ts-bg', url: 'media-ts-bg', source: 'local' } },
                    ],
                    canvasItems: [
                        {
                            id: 'ci-sub',
                            type: 'image',
                            image: { id: 'media-ts-item', url: 'media-ts-item' },
                            fills: [{ id: 'f2', type: 'video', visible: true, opacity: 1, blendMode: 'normal', video: { id: 'media-ts-video', url: 'media-ts-video' } }],
                        } as never,
                    ],
                },
            ],
        };
        vi.mocked(db.templates.toArray).mockResolvedValue([tmpl as ITemplate]);

        const referenced = await StorageOptimizationService.collectReferencedMediaIds();
        expect(referenced.has('media-top-canvas')).toBe(true);
        expect(referenced.has('media-ts-bg')).toBe(true);
        expect(referenced.has('media-ts-item')).toBe(true);
        expect(referenced.has('media-ts-video')).toBe(true);
    });

    it('A-03: findOverlappingScopes detects conflicts from relational db.audioScopes even when slide.audioScopes is absent', () => {
        const slide1 = { id: 's1', type: 'normal', order: 0, content: { canvasItems: [] } } as unknown as ICanvasSlide;
        const slide2 = { id: 's2', type: 'normal', order: 1, content: { canvasItems: [] } } as unknown as ICanvasSlide;
        const slideToIndexMap = new Map([['s1', 0], ['s2', 1]]);
        const visualTimeline = [{ slide: slide1 }, { slide: slide2 }];

        const relationalScopes: IAudioScope[] = [
            {
                id: 'rel-scope-1',
                presentationId: 'pres-1',
                fileId: 'audio-hash-1',
                fileName: 'track.mp3',
                startSlideId: 's1',
                endSlideId: 's2',
                volume: 1,
                loop: false,
            } as IAudioScope,
        ];

        const overlaps = findOverlappingScopes(1, 1, visualTimeline, slideToIndexMap, relationalScopes);
        expect(overlaps).toHaveLength(1);
        expect(overlaps[0].id).toBe('rel-scope-1');
    });

    it('A-04: updatePresentationSlides keeps nestedPresentationsCache synchronized', async () => {
        const { usePresentationStore } = await import('../store/presentationStore');
        const initialSlide = { id: 'ns-1', type: 'normal', order: 0, content: { canvasItems: [] } } as unknown as ICanvasSlide;
        const updatedSlide = { id: 'ns-1', type: 'normal', order: 0, content: { canvasItems: [{ id: 'item-1' }] } } as unknown as ICanvasSlide;
        const nestedPres: IPresentationFile = {
            id: 'nested-pres-1',
            name: 'Nested Song',
            slides: [initialSlide],
            createdAt: new Date(),
            updatedAt: new Date(),
            lastOpened: new Date(),
        };

        vi.mocked(db.presentationFiles.get).mockResolvedValue(nestedPres);
        vi.mocked(db.presentationFiles.update).mockResolvedValue(1);

        usePresentationStore.setState({
            nestedPresentationsCache: { 'nested-pres-1': nestedPres },
            activePresentationId: 'master-1',
            selectedPresentationId: 'nested-pres-1',
            selectedPresentation: nestedPres,
        });

        await usePresentationStore.getState().updatePresentationSlides('nested-pres-1', [updatedSlide]);

        const cached = usePresentationStore.getState().nestedPresentationsCache['nested-pres-1'];
        expect(cached).toBeDefined();
        expect((cached.slides[0] as ICanvasSlide).content.canvasItems).toHaveLength(1);
    });
});
