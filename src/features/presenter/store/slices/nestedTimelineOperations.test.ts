import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createSlideOperationsSlice } from './createSlideOperationsSlice';
import { createNestedPresentationSlice } from './createNestedPresentationSlice';
import { db } from '@/core/db';
import type { PresentationState } from '../types';
import type { IPresentationFile, ISlide } from '@/core/types';

vi.mock('@/core/db', () => ({
    db: {
        presentationFiles: {
            get: vi.fn(),
            update: vi.fn(),
        },
        hymnals: {
            get: vi.fn(),
        },
    },
}));

const makeSlide = (id: string, order: number, extra: Record<string, unknown> = {}): ISlide => ({
    id,
    type: 'normal',
    order,
    blockId: 'default',
    templateId: 'blank',
    content: { variables: {} },
    ...extra,
} as unknown as ISlide);

describe('nested timeline operations (rapid move, themed hymn delete, collapse)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('moves a nested presentation container multiple times in a row using fresh Zustand state (no Dexie debounce race)', async () => {
        const s1 = makeSlide('s1', 0);
        const nested = makeSlide('nested-1', 1, { blockId: 'master-presentation', masterPresentationId: 'hymn-55', isExpanded: true });
        const s2 = makeSlide('s2', 2);
        const s3 = makeSlide('s3', 3);

        // Dexie still holds stale initial order (simulating debounced write)
        (db.presentationFiles.get as ReturnType<typeof vi.fn>).mockResolvedValue({
            id: 'root-pres',
            slides: [s1, nested, s2, s3],
        });

        const state: Partial<PresentationState> = {
            activePresentationId: 'root-pres',
            activePresentation: {
                id: 'root-pres',
                name: 'Service',
                slides: [s1, nested, s2, s3],
                createdAt: new Date(),
                updatedAt: new Date(),
            },
            takeSnapshot: vi.fn().mockResolvedValue(undefined),
            updatePresentationSlides: vi.fn().mockImplementation(async (_pid: string, slides: ISlide[]) => {
                state.activePresentation = { ...state.activePresentation!, slides };
            }),
        };

        const slice = createSlideOperationsSlice(
            (partial) => Object.assign(state, typeof partial === 'function' ? partial(state as PresentationState) : partial),
            () => state as PresentationState,
            {} as never
        );

        // Press move-forth twice rapidly without Dexie catching up
        await slice.moveSlide!('root-pres', 'nested-1', 'forth');
        await slice.moveSlide!('root-pres', 'nested-1', 'forth');

        expect(state.activePresentation!.slides.map(s => s.id)).toEqual(['s1', 's2', 's3', 'nested-1']);
    });

    it('clears nested focus, themed cache, and switches preview to neighbor when deleting a themed hymn container', async () => {
        const s1 = makeSlide('s1', 0);
        const hymnContainer = makeSlide('hymn-parent', 1, {
            blockId: 'master-presentation',
            masterPresentationId: 'hymn-55',
            isExpanded: true,
            content: { variables: { hymnThemeId: 'royal-gold' } },
        });
        const hymnPres: IPresentationFile = {
            id: 'hymn-55',
            name: '55. Я умер за тебя',
            hymnalId: 'psalmy-siona-ru',
            slides: [makeSlide('hymn-child-1', 0)],
            createdAt: new Date(),
            updatedAt: new Date(),
        };

        const setPreviewSlide = vi.fn();
        const setLiveSlide = vi.fn();
        const state: Partial<PresentationState> = {
            activePresentationId: 'root-pres',
            activePresentation: {
                id: 'root-pres',
                name: 'Service',
                slides: [s1, hymnContainer],
                createdAt: new Date(),
                updatedAt: new Date(),
            },
            selectedPresentationId: 'hymn-55',
            selectedPresentation: hymnPres,
            previewSlideId: 'hymn-child-1',
            navigationParentSlideId: 'hymn-parent',
            navigationParentPresentationId: 'root-pres',
            liveSlideId: 'hymn-child-1',
            liveNavigationParentSlideId: 'hymn-parent',
            presentationStack: [{ presentationId: 'root-pres', parentNestedSlideId: 'hymn-parent' }],
            nestedPresentationsCache: { 'hymn-parent': hymnPres, 'hymn-55': hymnPres },
            takeSnapshot: vi.fn().mockResolvedValue(undefined),
            updatePresentationSlides: vi.fn().mockImplementation(async (_pid: string, slides: ISlide[]) => {
                state.activePresentation = { ...state.activePresentation!, slides };
            }),
            setPreviewSlide,
            setLiveSlide,
        };

        const slice = createSlideOperationsSlice(
            (partial) => Object.assign(state, typeof partial === 'function' ? partial(state as PresentationState) : partial),
            () => state as PresentationState,
            {} as never
        );

        await slice.removeSlide!('root-pres', 'hymn-parent');

        expect(state.navigationParentSlideId).toBeNull();
        expect(state.presentationStack).toEqual([]);
        expect(state.selectedPresentationId).toBe('root-pres');
        expect(state.nestedPresentationsCache?.['hymn-parent']).toBeUndefined();
        expect(state.nestedPresentationsCache?.['hymn-55']).toBeUndefined();
        expect(setPreviewSlide).toHaveBeenCalledWith('s1', 'root-pres', undefined, null, null, true);
        expect(setLiveSlide).toHaveBeenCalledWith(null);
    });

    it('clears nested preview focus and cascades collapse when collapsing an expanded nested presentation', async () => {
        const container = makeSlide('nested-parent', 0, {
            blockId: 'master-presentation',
            masterPresentationId: 'child-pres',
            isExpanded: true,
        });
        const childPres: IPresentationFile = {
            id: 'child-pres',
            name: 'Child Deck',
            slides: [makeSlide('grandchild-parent', 0, { isExpanded: true })],
            createdAt: new Date(),
            updatedAt: new Date(),
        };

        const state: Partial<PresentationState> = {
            activePresentationId: 'root-pres',
            activePresentation: {
                id: 'root-pres',
                name: 'Service',
                slides: [container],
                createdAt: new Date(),
                updatedAt: new Date(),
            },
            selectedPresentationId: 'child-pres',
            previewSlideId: 'grandchild-parent',
            navigationParentSlideId: 'nested-parent',
            presentationStack: [{ presentationId: 'root-pres', parentNestedSlideId: 'nested-parent' }],
            nestedPresentationsCache: { 'child-pres': childPres },
            updatePresentationSlides: vi.fn().mockImplementation(async (_pid: string, slides: ISlide[]) => {
                state.activePresentation = { ...state.activePresentation!, slides };
            }),
        };

        const slice = createNestedPresentationSlice(
            (partial) => Object.assign(state, typeof partial === 'function' ? partial(state as PresentationState) : partial),
            () => state as PresentationState,
            {} as never
        );

        await slice.toggleSlideExpansion!('nested-parent');

        expect(state.activePresentation!.slides[0].isExpanded).toBe(false);
        expect(state.navigationParentSlideId).toBeNull();
        expect(state.presentationStack).toEqual([]);
        expect(state.previewSlideId).toBe('nested-parent');
        expect(state.nestedPresentationsCache?.['child-pres']?.slides[0].isExpanded).toBe(false);
    });
});
