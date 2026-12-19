import { describe, it, expect, beforeEach, vi } from 'vitest';
import { usePresentationStore } from '../presentationStore';
import { db } from '@/core/db';
import { IPresentationFile, ISlide } from '@/core/types';

vi.mock('@/core/db', () => ({
    db: {
        presentationFiles: {
            get: vi.fn(),
            update: vi.fn(),
            toArray: vi.fn().mockResolvedValue([]),
        },
        serviceFiles: {
            get: vi.fn(),
            update: vi.fn(),
        },
        audioScopes: {
            where: vi.fn().mockReturnValue({
                equals: vi.fn().mockReturnValue({
                    toArray: vi.fn().mockResolvedValue([]),
                }),
            }),
        },
        hymnThemes: {
            toArray: vi.fn().mockResolvedValue([]),
        },
    },
}));

const makeSlide = (id: string, extra: Partial<ISlide> = {}): ISlide => ({
    id,
    type: 'normal',
    order: 0,
    blockId: 'default',
    templateId: 'default',
    content: { variables: {}, canvasItems: [] },
    ...extra,
} as ISlide);

describe('Nested live boundary exit & root Enter launch regressions', () => {
    // Tree:
    // Root: [ root-s0 (normal), root-nested-outer (master -> OuterPres), root-s2 (normal) ]
    // OuterPres: [ outer-s0 (normal), outer-nested-inner (master -> InnerPres), outer-s2 (normal) ]
    // InnerPres: [ inner-s0 (normal), inner-s1 (normal) ]
    const innerPres: IPresentationFile = {
        id: 'pres-inner',
        name: 'Inner Nested',
        slides: [makeSlide('inner-s0'), makeSlide('inner-s1')],
        createdAt: new Date(0),
        updatedAt: new Date(0),
    };

    const outerPres: IPresentationFile = {
        id: 'pres-outer',
        name: 'Outer Nested',
        slides: [
            makeSlide('outer-s0'),
            makeSlide('outer-nested-inner', {
                blockId: 'master-presentation',
                masterPresentationId: 'pres-inner',
            } as Partial<ISlide>),
            makeSlide('outer-s2'),
        ],
        createdAt: new Date(0),
        updatedAt: new Date(0),
    };

    const rootPres: IPresentationFile = {
        id: 'pres-root',
        name: 'Root Service',
        slides: [
            makeSlide('root-s0'),
            makeSlide('root-nested-outer', {
                blockId: 'master-presentation',
                masterPresentationId: 'pres-outer',
            } as Partial<ISlide>),
            makeSlide('root-s2'),
        ],
        createdAt: new Date(0),
        updatedAt: new Date(0),
    };

    beforeEach(() => {
        vi.clearAllMocks();
        (db.presentationFiles.get as ReturnType<typeof vi.fn>).mockImplementation(async (id: string) => {
            if (id === 'pres-root') return rootPres;
            if (id === 'pres-outer') return outerPres;
            if (id === 'pres-inner') return innerPres;
            return undefined;
        });

        usePresentationStore.setState({
            activePresentationId: 'pres-root',
            rootPresentationId: 'pres-root',
            selectedPresentationId: 'pres-root',
            activePresentation: rootPres,
            selectedPresentation: rootPres,
            previewSlideId: 'root-s0',
            selectedSlideIds: ['root-s0'],
            liveSlideId: null,
            liveRootPresentationId: null,
            presentationStack: [],
            navigationParentSlideId: null,
            navigationParentPresentationId: null,
            liveNavigationParentSlideId: null,
            liveNavigationParentPresentationId: null,
            nestedPresentationsCache: {
                'pres-root': rootPres,
                'root-nested-outer': outerPres,
                'pres-outer': outerPres,
                'outer-nested-inner': innerPres,
                'pres-inner': innerPres,
            },
        });
    });

    it('exits nested-in-nested presentation back to outer and then to root slide after it', async () => {
        const store = usePresentationStore.getState();

        // Simulate launching live directly from a nested-in-nested slide (inner-s0)
        await store.setPreviewSlide('inner-s0', 'pres-inner', 'pres-root', 'outer-nested-inner');
        usePresentationStore.getState().setLiveSlide('inner-s0', 'pres-inner', 'pres-root', 'outer-nested-inner', 'pres-root');

        // Step 1: inner-s0 -> inner-s1
        await usePresentationStore.getState().navigateNext(false, true);
        expect(usePresentationStore.getState().liveSlideId).toBe('inner-s1');

        // Step 2: inner-s1 -> exits InnerPres -> lands on outer-s2
        await usePresentationStore.getState().navigateNext(false, true);
        expect(usePresentationStore.getState().liveSlideId).toBe('outer-s2');
        expect(usePresentationStore.getState().previewSlideId).toBe('outer-s2');
        expect(usePresentationStore.getState().liveNavigationParentSlideId).toBe('root-nested-outer');

        // Step 3: outer-s2 -> exits OuterPres -> lands on root-s2
        await usePresentationStore.getState().navigateNext(false, true);
        expect(usePresentationStore.getState().liveSlideId).toBe('root-s2');
        expect(usePresentationStore.getState().previewSlideId).toBe('root-s2');
        expect(usePresentationStore.getState().liveNavigationParentSlideId).toBeNull();
        expect(usePresentationStore.getState().presentationStack).toEqual([]);
    });

    it('exits nested presentation when live is running detached (preview on root slide, live inside nested)', async () => {
        const store = usePresentationStore.getState();

        // Live is on outer-s2 (last slide of OuterPres), while Preview is on root-s0
        store.setLiveSlide('outer-s2', 'pres-outer', 'pres-root', 'root-nested-outer', 'pres-root');
        await store.setPreviewSlide('root-s0', 'pres-root', undefined, undefined, undefined, true);

        // Press Alt+Right / detached live next -> must exit OuterPres to root-s2 without touching preview
        await usePresentationStore.getState().navigateNext(true, true);

        const after = usePresentationStore.getState();
        expect(after.liveSlideId).toBe('root-s2');
        expect(after.liveNavigationParentSlideId).toBeNull();
        expect(after.previewSlideId).toBe('root-s0');
    });

    it('does not leak stale liveNavigationParentSlideId when launching root slide 0 via setLiveSlide(id)', async () => {
        // Previously live was deep inside InnerPres
        usePresentationStore.getState().setLiveSlide('inner-s0', 'pres-inner', 'pres-root', 'outer-nested-inner', 'pres-outer');
        expect(usePresentationStore.getState().liveNavigationParentSlideId).toBe('outer-nested-inner');

        // User selects first normal root slide
        await usePresentationStore.getState().setPreviewSlide('root-s0', 'pres-root', undefined, undefined, undefined, true);
        expect(usePresentationStore.getState().navigationParentSlideId).toBeNull();
        expect(usePresentationStore.getState().navigationParentPresentationId).toBeNull();

        // Enter launches live with 1-arg setLiveSlide('root-s0')
        usePresentationStore.getState().setLiveSlide('root-s0');

        const after = usePresentationStore.getState();
        expect(after.liveSlideId).toBe('root-s0');
        expect(after.liveRootPresentationId).toBe('pres-root');
        expect(after.liveNavigationParentSlideId).toBeNull();
        expect(after.liveNavigationParentPresentationId).toBeNull();
    });

    it('navigates backward from root-s2 into outer-s2 -> inner-s1 -> inner-s0 -> outer-s0 -> root-s0', async () => {
        await usePresentationStore.getState().setPreviewSlide('root-s2', 'pres-root', undefined, undefined, undefined, true);
        usePresentationStore.getState().setLiveSlide('root-s2', 'pres-root', 'pres-root', null, null);

        const expectedSequence = ['outer-s2', 'inner-s1', 'inner-s0', 'outer-s0', 'root-s0'];
        for (const expectedId of expectedSequence) {
            await usePresentationStore.getState().navigatePrev(false, true);
            expect(usePresentationStore.getState().liveSlideId).toBe(expectedId);
            expect(usePresentationStore.getState().previewSlideId).toBe(expectedId);
        }
    });

    it('exits cleanly when presentation starts directly with a nested presentation as slide 0', async () => {
        const nestedFirstRoot: IPresentationFile = {
            id: 'pres-nested-first',
            name: 'Starts With Nested',
            slides: [
                makeSlide('slot-0-inner', {
                    blockId: 'master-presentation',
                    masterPresentationId: 'pres-inner',
                } as Partial<ISlide>),
                makeSlide('after-nested-slide'),
            ],
            createdAt: new Date(0),
            updatedAt: new Date(0),
        };
        (db.presentationFiles.get as ReturnType<typeof vi.fn>).mockImplementation(async (id: string) => {
            if (id === 'pres-nested-first') return nestedFirstRoot;
            if (id === 'pres-inner') return innerPres;
            return undefined;
        });
        usePresentationStore.setState({
            activePresentationId: 'pres-nested-first',
            rootPresentationId: 'pres-nested-first',
            selectedPresentationId: 'pres-nested-first',
            activePresentation: nestedFirstRoot,
            selectedPresentation: nestedFirstRoot,
            previewSlideId: 'slot-0-inner',
            liveSlideId: null,
            liveRootPresentationId: null,
            presentationStack: [],
            navigationParentSlideId: null,
            navigationParentPresentationId: null,
            liveNavigationParentSlideId: null,
            liveNavigationParentPresentationId: null,
            nestedPresentationsCache: {
                'pres-nested-first': nestedFirstRoot,
                'slot-0-inner': innerPres,
                'pres-inner': innerPres,
            },
        });

        // Launch live directly from the nested presentation at slot 0
        await usePresentationStore.getState().setPreviewSlide('slot-0-inner', 'pres-nested-first');
        const entered = usePresentationStore.getState();
        expect(entered.previewSlideId).toBe('inner-s0');
        entered.setLiveSlide(entered.previewSlideId!, entered.selectedPresentationId || undefined, entered.activePresentationId || undefined, entered.navigationParentSlideId, entered.navigationParentPresentationId);

        // inner-s0 -> inner-s1 -> after-nested-slide
        await usePresentationStore.getState().navigateNext(false, true);
        expect(usePresentationStore.getState().liveSlideId).toBe('inner-s1');

        await usePresentationStore.getState().navigateNext(false, true);
        expect(usePresentationStore.getState().liveSlideId).toBe('after-nested-slide');
        expect(usePresentationStore.getState().previewSlideId).toBe('after-nested-slide');
        expect(usePresentationStore.getState().liveNavigationParentSlideId).toBeNull();
        expect(usePresentationStore.getState().presentationStack).toEqual([]);
    });

    it('recursively unwraps nested-in-nested container on setPreviewSlide auto-enter with full 2-level stack', async () => {
        const outerStartsWithInner: IPresentationFile = {
            id: 'pres-outer-nested-first',
            name: 'Outer Starting With Inner',
            slides: [
                makeSlide('outer-slot-0-inner', {
                    blockId: 'master-presentation',
                    masterPresentationId: 'pres-inner',
                } as Partial<ISlide>),
            ],
            createdAt: new Date(0),
            updatedAt: new Date(0),
        };
        const rootDeep: IPresentationFile = {
            id: 'pres-root-deep',
            name: 'Root Deep',
            slides: [
                makeSlide('root-slot-0-outer', {
                    blockId: 'master-presentation',
                    masterPresentationId: 'pres-outer-nested-first',
                } as Partial<ISlide>),
                makeSlide('root-after-deep'),
            ],
            createdAt: new Date(0),
            updatedAt: new Date(0),
        };
        (db.presentationFiles.get as ReturnType<typeof vi.fn>).mockImplementation(async (id: string) => {
            if (id === 'pres-root-deep') return rootDeep;
            if (id === 'pres-outer-nested-first') return outerStartsWithInner;
            if (id === 'pres-inner') return innerPres;
            return undefined;
        });
        usePresentationStore.setState({
            activePresentationId: 'pres-root-deep',
            rootPresentationId: 'pres-root-deep',
            selectedPresentationId: 'pres-root-deep',
            activePresentation: rootDeep,
            selectedPresentation: rootDeep,
            previewSlideId: 'root-slot-0-outer',
            presentationStack: [],
            nestedPresentationsCache: {
                'pres-root-deep': rootDeep,
                'root-slot-0-outer': outerStartsWithInner,
                'pres-outer-nested-first': outerStartsWithInner,
                'outer-slot-0-inner': innerPres,
                'pres-inner': innerPres,
            },
        });

        await usePresentationStore.getState().setPreviewSlide('root-slot-0-outer', 'pres-root-deep');
        const st = usePresentationStore.getState();
        expect(st.previewSlideId).toBe('inner-s0');
        expect(st.selectedPresentationId).toBe('pres-inner');
        expect(st.navigationParentSlideId).toBe('outer-slot-0-inner');
        expect(st.navigationParentPresentationId).toBe('pres-outer-nested-first');
        expect(st.presentationStack).toEqual([
            { presentationId: 'pres-root-deep', parentNestedSlideId: 'root-slot-0-outer' },
            { presentationId: 'pres-outer-nested-first', parentNestedSlideId: 'outer-slot-0-inner' },
        ]);
    });
});
