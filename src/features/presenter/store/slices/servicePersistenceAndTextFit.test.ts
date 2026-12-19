import { describe, it, expect, beforeEach, vi } from 'vitest';
import { usePresentationStore } from '../presentationStore';
import { db } from '@/core/db';
import { IPresentationFile, IServiceFile, ISlide } from '@/core/types';

vi.mock('@/core/db', () => ({
    db: {
        presentationFiles: {
            get: vi.fn(),
            update: vi.fn(),
            toArray: vi.fn().mockResolvedValue([]),
            orderBy: vi.fn().mockReturnValue({
                reverse: vi.fn().mockReturnValue({
                    limit: vi.fn().mockReturnValue({
                        toArray: vi.fn().mockResolvedValue([]),
                    }),
                }),
            }),
        },
        serviceFiles: {
            get: vi.fn(),
            update: vi.fn(),
            orderBy: vi.fn().mockReturnValue({
                reverse: vi.fn().mockReturnValue({
                    limit: vi.fn().mockReturnValue({
                        toArray: vi.fn().mockResolvedValue([]),
                    }),
                }),
            }),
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

const makeSlide = (id: string): ISlide => ({
    id,
    type: 'normal',
    order: 0,
    blockId: 'default',
    templateId: 'default',
    content: { variables: {}, canvasItems: [] },
} as ISlide);

describe('Service & presentation persistence regressions', () => {
    const masterPres: IPresentationFile = {
        id: 'pres-master',
        name: 'Master Service Pres',
        serviceId: 'srv-1',
        slides: [makeSlide('m-s0'), makeSlide('m-s1')],
        createdAt: new Date(0),
        updatedAt: new Date(0),
    };

    const childPresWithoutServiceId: IPresentationFile = {
        id: 'pres-child-no-sid',
        name: 'Child Pres Without serviceId',
        slides: [makeSlide('c-s0'), makeSlide('c-s1')],
        createdAt: new Date(0),
        updatedAt: new Date(0),
    };

    const libraryHymnPres: IPresentationFile = {
        id: 'hymn-lib-1',
        name: 'Library Hymn #1',
        hymnalId: 'hymnal-ru-1',
        slides: [makeSlide('h-s0')],
        createdAt: new Date(0),
        updatedAt: new Date(0),
    };

    const service1: IServiceFile = {
        id: 'srv-1',
        name: 'Sunday Morning',
        masterPresentationId: 'pres-master',
        presentationIds: ['pres-master', 'pres-child-no-sid'],
        createdAt: new Date(0),
        updatedAt: new Date(0),
        lastOpened: new Date(0),
    };

    beforeEach(() => {
        vi.clearAllMocks();
        (db.serviceFiles.get as ReturnType<typeof vi.fn>).mockImplementation(async (id: string) => {
            if (id === 'srv-1') return service1;
            return undefined;
        });
        (db.presentationFiles.get as ReturnType<typeof vi.fn>).mockImplementation(async (id: string) => {
            if (id === 'pres-master') return masterPres;
            if (id === 'pres-child-no-sid') return childPresWithoutServiceId;
            if (id === 'hymn-lib-1') return libraryHymnPres;
            return undefined;
        });

        usePresentationStore.setState({
            activeServiceId: null,
            activeService: null,
            activePresentationId: null,
            activePresentation: null,
            selectedPresentationId: null,
            selectedPresentation: null,
            previewSlideId: null,
            liveSlideId: null,
            presentationStack: [],
        });
    });

    it('keeps activeServiceId intact when opening a presentation listed in service.presentationIds without pres.serviceId', async () => {
        await usePresentationStore.getState().setActiveService('srv-1');
        expect(usePresentationStore.getState().activeServiceId).toBe('srv-1');

        await usePresentationStore.getState().setActivePresentation('pres-child-no-sid');
        expect(usePresentationStore.getState().activePresentationId).toBe('pres-child-no-sid');
        expect(usePresentationStore.getState().activeServiceId).toBe('srv-1');
        expect(usePresentationStore.getState().activeService?.id).toBe('srv-1');
    });

    it('does not clear activeServiceId when opening a library hymn in Hymns mode', async () => {
        await usePresentationStore.getState().setActiveService('srv-1');
        expect(usePresentationStore.getState().activeServiceId).toBe('srv-1');

        await usePresentationStore.getState().setActivePresentation('hymn-lib-1');
        expect(usePresentationStore.getState().activeServiceId).toBe('srv-1');
        expect(usePresentationStore.getState().activeService?.id).toBe('srv-1');
    });

    it('restores preferredPresentationId belonging to the service instead of forcing masterPresentationId', async () => {
        await usePresentationStore.getState().setActiveService('srv-1', 'pres-child-no-sid');
        expect(usePresentationStore.getState().activeServiceId).toBe('srv-1');
        expect(usePresentationStore.getState().activePresentationId).toBe('pres-child-no-sid');
    });

    it('falls back to masterPresentationId when preferredPresentationId is an unrelated library hymn', async () => {
        await usePresentationStore.getState().setActiveService('srv-1', 'hymn-lib-1');
        expect(usePresentationStore.getState().activeServiceId).toBe('srv-1');
        expect(usePresentationStore.getState().activePresentationId).toBe('pres-master');
    });

    it('clears stale activeServiceId if the persisted service no longer exists in DB', async () => {
        usePresentationStore.setState({ activeServiceId: 'deleted-srv-999' });
        await usePresentationStore.getState().setActiveService('deleted-srv-999');
        expect(usePresentationStore.getState().activeServiceId).toBeNull();
        expect(usePresentationStore.getState().activeService).toBeNull();
    });
});
