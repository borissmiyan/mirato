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
vi.mock('@/core/utils/toast', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { performCopySlides, performPasteSlides } from './slideClipboardHelpers';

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

describe('slideClipboardHelpers (copy, cut, paste with audioScopes & ID regeneration)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('performCopySlides stores clipboard metadata and ignores empty selections', () => {
        const set = vi.fn();
        performCopySlides(set, 'p1', []);
        expect(set).not.toHaveBeenCalled();

        performCopySlides(set, 'p1', ['s1'], true);
        expect(set).toHaveBeenCalledWith({ clipboard: { presentationId: 'p1', slideIds: ['s1'], isCut: true } });
    });

    it('performPasteSlides clones slides with fresh IDs, duplicates linked audioScopes, and removes source slides on cut', async () => {
        const s1 = makeSlide('s1', 0);
        const s2 = makeSlide('s2', 1);
        mockDb.presentationFiles.get.mockResolvedValue({ id: 'p1', slides: [s1, s2] });
        mockDb.audioScopes.where.mockReturnValue({
            equals: () => ({
                toArray: async () => [{ id: 'sc-1', presentationId: 'p1', startSlideId: 's1', endSlideId: 's1', fileId: 'f1' }],
            }),
        });

        const state: Partial<PresentationState> = {
            clipboard: { presentationId: 'p1', slideIds: ['s1'], isCut: true },
            previewSlideId: 's1',
            takeSnapshot: vi.fn(async () => {}),
            updatePresentationSlides: vi.fn(async () => {}),
            removeSlides: vi.fn(async () => {}),
            setPreviewSlide: vi.fn(async () => {}),
        };
        const set = vi.fn();

        await performPasteSlides(() => state as PresentationState, set, 'p1', 1);

        expect(state.takeSnapshot).toHaveBeenCalledWith('p1');
        expect(mockDb.audioScopes.add).toHaveBeenCalledTimes(1);
        const updatedSlides = (state.updatePresentationSlides as ReturnType<typeof vi.fn>).mock.calls[0][1] as ICanvasSlide[];
        expect(updatedSlides).toHaveLength(3);
        expect(updatedSlides[1].id).not.toBe('s1');
        expect(updatedSlides[1].content.canvasItems?.[0].id).not.toBe('item-s1');
        expect(state.removeSlides).toHaveBeenCalledWith('p1', ['s1']);
        expect(set).toHaveBeenCalledWith({ clipboard: null });
    });
});
