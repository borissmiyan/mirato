import { describe, it, expect, beforeEach, vi } from 'vitest';
import { usePresentationStore } from '../presentationStore';
import { db } from '@/core/db';
import { isBuiltInHymnPresentation } from '@/features/hymns/services/hymnReadOnlyGuard';
import type { ICanvasSlide, IPresentationFile } from '@/core/types';

vi.mock('@/core/db', () => ({
    db: {
        presentationFiles: {
            get: vi.fn(),
            update: vi.fn().mockResolvedValue(1),
        },
        hymnals: {
            get: vi.fn(),
        },
        serviceFiles: {
            get: vi.fn(),
        },
        hymnThemes: {
            toArray: vi.fn().mockResolvedValue([]),
        },
    },
}));

const makeSlide = (id: string, order: number, extra?: Partial<ICanvasSlide>): ICanvasSlide => ({
    id,
    type: 'normal',
    order,
    blockId: extra?.masterPresentationId ? 'master-presentation' : 'default',
    templateId: 'default',
    content: { variables: {} },
    ...extra,
});

const makePres = (id: string, slides: ICanvasSlide[], extra?: Partial<IPresentationFile>): IPresentationFile => ({
    id,
    name: id,
    slides,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    ...extra,
});

describe('Nested Live Navigation & Read-Only Guard Invariants', () => {
    const leafPres = makePres('leaf-hymn', [
        makeSlide('leaf-1', 0),
        makeSlide('leaf-2', 1),
    ]);

    const midPres = makePres('mid-pres', [
        makeSlide('mid-1', 0),
        makeSlide('mid-nested-leaf', 1, { masterPresentationId: 'leaf-hymn', isExpanded: true }),
    ]);

    const rootPres = makePres('root-pres', [
        makeSlide('root-1', 0),
        makeSlide('root-nested-mid', 1, { masterPresentationId: 'mid-pres', isExpanded: true }),
        makeSlide('root-2', 2),
    ]);

    const otherPres = makePres('other-pres', [makeSlide('other-1', 0)]);

    const dbMap: Record<string, IPresentationFile> = {
        'root-pres': rootPres,
        'mid-pres': midPres,
        'leaf-hymn': leafPres,
        'other-pres': otherPres,
    };

    beforeEach(() => {
        vi.clearAllMocks();
        (db.presentationFiles.get as ReturnType<typeof vi.fn>).mockImplementation(async (id: string) => dbMap[id]);
        usePresentationStore.setState({
            activePresentationId: 'root-pres',
            rootPresentationId: 'root-pres',
            selectedPresentationId: 'root-pres',
            activePresentation: rootPres,
            selectedPresentation: rootPres,
            previewSlideId: 'root-1',
            selectedSlideIds: ['root-1'],
            liveSlideId: null,
            liveRootPresentationId: null,
            liveNavigationParentSlideId: null,
            liveNavigationParentPresentationId: null,
            navigationParentSlideId: null,
            navigationParentPresentationId: null,
            presentationStack: [],
            nestedPresentationsCache: {
                'root-pres': rootPres,
                'mid-pres': midPres,
                'leaf-hymn': leafPres,
                'root-nested-mid': midPres,
                'mid-nested-leaf': leafPres,
            },
        });
    });

    it('preserves liveRootPresentationId when stepping through a nested presentation with arrows', async () => {
        usePresentationStore.setState({
            selectedPresentationId: 'leaf-hymn',
            selectedPresentation: leafPres,
            previewSlideId: 'leaf-1',
            selectedSlideIds: ['leaf-1'],
            navigationParentSlideId: 'mid-nested-leaf',
            liveSlideId: 'leaf-1',
            liveRootPresentationId: 'root-pres',
            liveNavigationParentSlideId: 'mid-nested-leaf',
            liveNavigationParentPresentationId: 'root-pres',
        });

        await usePresentationStore.getState().navigateNext(false, true);

        const after = usePresentationStore.getState();
        expect(after.liveSlideId).toBe('leaf-2');
        expect(after.previewSlideId).toBe('leaf-2');
        expect(after.liveRootPresentationId).toBe('root-pres');
    });

    it('traverses recursively through depth-2 nested presentations in background live mode', async () => {
        usePresentationStore.setState({
            activePresentationId: 'other-pres',
            activePresentation: otherPres,
            selectedPresentationId: 'other-pres',
            selectedPresentation: otherPres,
            previewSlideId: 'other-1',
            liveSlideId: 'mid-1',
            liveRootPresentationId: 'root-pres',
            liveNavigationParentSlideId: 'root-nested-mid',
            liveNavigationParentPresentationId: 'root-pres',
        });

        // mid-1 -> leaf-1 (depth 2)
        await usePresentationStore.getState().navigateNext(true, true);
        expect(usePresentationStore.getState().liveSlideId).toBe('leaf-1');
        expect(usePresentationStore.getState().liveNavigationParentSlideId).toBe('mid-nested-leaf');
        expect(usePresentationStore.getState().previewSlideId).toBe('other-1');

        // leaf-1 -> leaf-2
        await usePresentationStore.getState().navigateNext(true, true);
        expect(usePresentationStore.getState().liveSlideId).toBe('leaf-2');

        // leaf-2 -> root-2 (exits both nested levels)
        await usePresentationStore.getState().navigateNext(true, true);
        expect(usePresentationStore.getState().liveSlideId).toBe('root-2');
        expect(usePresentationStore.getState().liveNavigationParentSlideId).toBeNull();
    });

    it('syncPreviewToLive restores full multi-level presentationStack for depth-2 live slide', () => {
        usePresentationStore.setState({
            activePresentationId: 'other-pres',
            activePresentation: otherPres,
            selectedPresentationId: 'other-pres',
            selectedPresentation: otherPres,
            previewSlideId: 'other-1',
            liveSlideId: 'leaf-2',
            liveRootPresentationId: 'root-pres',
            liveNavigationParentSlideId: 'mid-nested-leaf',
            liveNavigationParentPresentationId: 'root-pres',
        });

        usePresentationStore.getState().syncPreviewToLive();

        const after = usePresentationStore.getState();
        expect(after.activePresentationId).toBe('root-pres');
        expect(after.previewSlideId).toBe('leaf-2');
        expect(after.presentationStack).toEqual([
            { presentationId: 'root-pres', parentNestedSlideId: 'root-nested-mid' },
            { presentationId: 'mid-pres', parentNestedSlideId: 'mid-nested-leaf' },
        ]);
    });

    it('optimistically updates nestedPresentationsCache on toggleSlideExpansion for nested presentations', async () => {
        const promise = usePresentationStore.getState().toggleSlideExpansion('mid-nested-leaf', 'mid-pres');
        // Cache must update synchronously before awaiting debounced DB write
        const cached = usePresentationStore.getState().nestedPresentationsCache['mid-pres'];
        const toggled = cached?.slides.find((s) => s.id === 'mid-nested-leaf');
        expect(toggled?.isExpanded).toBe(false);
        await promise;
    });

    it('treats service presentations with hymnalId as editable while keeping library-only hymns read-only', async () => {
        const servicePres = makePres('svc-hymn', [], { serviceId: 'svc-1', hymnalId: 'hoh-ru' });
        const libraryHymn = makePres('lib-hymn', [], { hymnalId: 'hoh-ru' });
        (db.presentationFiles.get as ReturnType<typeof vi.fn>).mockImplementation(async (id: string) =>
            id === 'svc-hymn' ? servicePres : id === 'lib-hymn' ? libraryHymn : undefined
        );
        (db.hymnals.get as ReturnType<typeof vi.fn>).mockResolvedValue({
            id: 'hoh-ru',
            name: 'Гимны Надежды',
            language: 'ru',
            itemCount: 385,
            isBuiltIn: true,
        });

        expect(await isBuiltInHymnPresentation('svc-hymn')).toBe(false);
        expect(await isBuiltInHymnPresentation('lib-hymn')).toBe(true);
    });
});
