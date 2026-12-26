import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ICanvasSlide } from '@/core/types';
import type { PresentationState } from '../types';

const mockDb = vi.hoisted(() => ({
    presentationFiles: { get: vi.fn() },
    audioScopes: {
        where: vi.fn(),
        add: vi.fn(),
    },
}));

vi.mock('@/core/db', () => ({ db: mockDb }));

import { performDuplicateSlide, performDuplicateSlides } from './slideDuplicationHelpers';

function makeSlide(id: string, order: number): ICanvasSlide {
    return {
        id,
        type: 'normal',
        blockId: 'b-1',
        templateId: 'blank',
        order,
        content: {
            variables: {},
            canvasItems: [
                {
                    id: `item-${id}`,
                    type: 'shape',
                    x: 50,
                    y: 50,
                    width: 20,
                    height: 20,
                    rotation: 0,
                    zIndex: 1,
                    locked: false,
                    visible: true,
                    fills: [],
                    strokes: [],
                },
            ],
        },
    };
}

describe('slideDuplicationHelpers (single & multi-slide duplication)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('performDuplicateSlide inserts clone immediately after original with fresh slide & item IDs', async () => {
        const s1 = makeSlide('s1', 0);
        const s2 = makeSlide('s2', 1);
        mockDb.presentationFiles.get.mockResolvedValue({ id: 'p1', slides: [s1, s2] });
        mockDb.audioScopes.where.mockReturnValue({
            toArray: async () => [{ id: 'sc-1', startSlideId: 's1', endSlideId: 's1' }],
        });

        const state: Partial<PresentationState> = {
            takeSnapshot: vi.fn(async () => {}),
            updatePresentationSlides: vi.fn(async () => {}),
            setPreviewSlide: vi.fn(async () => {}),
        };
        const set = vi.fn();

        await performDuplicateSlide(() => state as PresentationState, set, 'p1', 's1');

        const updatedSlides = (state.updatePresentationSlides as ReturnType<typeof vi.fn>).mock.calls[0][1] as ICanvasSlide[];
        expect(updatedSlides).toHaveLength(3);
        expect(updatedSlides[0].id).toBe('s1');
        expect(updatedSlides[1].id).not.toBe('s1');
        expect(updatedSlides[1].content.canvasItems?.[0].id).not.toBe('item-s1');
        expect(updatedSlides[2].id).toBe('s2');
        expect(updatedSlides.map((s) => s.order)).toEqual([0, 1, 2]);
        expect(mockDb.audioScopes.add).toHaveBeenCalledTimes(1);
    });

    it('performDuplicateSlides preserves relative order and regenerates all IDs', async () => {
        const s1 = makeSlide('s1', 0);
        const s2 = makeSlide('s2', 1);
        mockDb.presentationFiles.get.mockResolvedValue({ id: 'p1', slides: [s1, s2] });
        mockDb.audioScopes.where.mockReturnValue({
            equals: () => ({ toArray: async () => [] }),
        });

        const state: Partial<PresentationState> = {
            previewSlideId: 's1',
            takeSnapshot: vi.fn(async () => {}),
            updatePresentationSlides: vi.fn(async () => {}),
            setPreviewSlide: vi.fn(async () => {}),
        };
        const set = vi.fn();

        await performDuplicateSlides(() => state as PresentationState, set, 'p1', ['s2', 's1']);

        const updatedSlides = (state.updatePresentationSlides as ReturnType<typeof vi.fn>).mock.calls[0][1] as ICanvasSlide[];
        expect(updatedSlides).toHaveLength(4);
        expect(new Set(updatedSlides.map((s) => s.id)).size).toBe(4);
        expect(set).toHaveBeenCalledWith({ selectedSlideIds: [updatedSlides[2].id, updatedSlides[3].id] });
    });
});
