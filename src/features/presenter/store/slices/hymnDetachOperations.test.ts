import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ICanvasSlide, IHymnSlide } from '@/core/types';
import type { PresentationState } from '../types';

const mockDb = vi.hoisted(() => ({
    presentationFiles: { get: vi.fn() },
    hymnals: { get: vi.fn() },
    hymnThemes: { get: vi.fn(), filter: vi.fn() },
    audioScopes: { put: vi.fn() },
}));
const resolveAudioMock = vi.hoisted(() => vi.fn());
const resolveThemeIdMock = vi.hoisted(() => vi.fn());

vi.mock('@/core/db', () => ({ db: mockDb }));
vi.mock('@/core/utils/toast', () => ({ toast: { success: vi.fn() } }));
vi.mock('@/features/presenter/services/hymnAudioResolver', () => ({
    resolveHymnAudioScopes: (...args: unknown[]) => resolveAudioMock(...args),
}));
vi.mock('@/features/hymns/services/hymnThemeResolver', () => ({
    resolveEffectiveThemeId: (...args: unknown[]) => resolveThemeIdMock(...args),
}));

import { performDetachHymnSlide, performUpdateHymnSlideTheme } from './hymnDetachOperations';

describe('hymnDetachOperations', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('requests confirmation before detaching a hymn slide with multi-slide/global audio, and detaches cleanly when confirmed', async () => {
        const hymnSlide: IHymnSlide = {
            id: 'hs-1',
            type: 'hymn',
            order: 0,
            blockId: 'hymn',
            templateId: 'blank',
            hymnPresentationId: 'hp-1',
            sourceSlideId: 'src-0',
            themeId: 'source',
        };
        const sourceSlide: ICanvasSlide = {
            id: 'src-0',
            type: 'normal',
            order: 0,
            blockId: 'b1',
            templateId: 'blank',
            content: { variables: {}, canvasItems: [] },
        };

        mockDb.presentationFiles.get.mockImplementation(async (id: string) =>
            id === 'pres-1'
                ? { id: 'pres-1', slides: [hymnSlide] }
                : { id: 'hp-1', slides: [sourceSlide] },
        );
        resolveAudioMock.mockResolvedValue({
            sourceIndex: 0,
            scopes: [{ id: 'sc-1', isGlobal: true, startSlideId: 'src-0', endSlideId: 'src-2' }],
        });
        resolveThemeIdMock.mockResolvedValue('source');

        const state: Partial<PresentationState> = {
            takeSnapshot: vi.fn(async () => {}),
            updatePresentationSlides: vi.fn(async () => {}),
        };
        const set = vi.fn();

        // First call without skipAudioConfirmation asks for confirmation
        const askRes = await performDetachHymnSlide(() => state as PresentationState, set, 'pres-1', 'hs-1', false);
        expect(askRes).toEqual({ requiresAudioConfirmation: true });
        expect(state.updatePresentationSlides).not.toHaveBeenCalled();

        // Confirmed detach converts hymn slide into normal editable slide
        const doneRes = await performDetachHymnSlide(() => state as PresentationState, set, 'pres-1', 'hs-1', true);
        expect(doneRes).toEqual({ requiresAudioConfirmation: false });
        const updated = (state.updatePresentationSlides as ReturnType<typeof vi.fn>).mock.calls[0][1] as ICanvasSlide[];
        expect(updated[0].type).toBe('normal');
        expect(updated[0].id).toBe('hs-1');
    });

    it('performUpdateHymnSlideTheme updates themeId on target hymn slide', async () => {
        mockDb.presentationFiles.get.mockResolvedValue({
            id: 'pres-1',
            slides: [{ id: 'hs-1', type: 'hymn', order: 0, blockId: 'hymn', hymnPresentationId: 'hp-1', sourceSlideId: 'src-0', themeId: 'old' }],
        });
        const state: Partial<PresentationState> = {
            takeSnapshot: vi.fn(async () => {}),
            updatePresentationSlides: vi.fn(async () => {}),
        };

        await performUpdateHymnSlideTheme(() => state as PresentationState, vi.fn(), 'pres-1', 'hs-1', 'gold-theme');
        const updated = (state.updatePresentationSlides as ReturnType<typeof vi.fn>).mock.calls[0][1] as IHymnSlide[];
        expect(updated[0].themeId).toBe('gold-theme');
    });
});
