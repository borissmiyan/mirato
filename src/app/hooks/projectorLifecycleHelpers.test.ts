import { describe, it, expect, vi, beforeEach } from 'vitest';
import { syncInitialProjectorState } from './projectorLifecycleHelpers';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { LiveSyncService } from '@/core/services/liveSyncService';
import type { ICanvasSlide, IPresentationFile } from '@/core/types';

vi.mock('@/core/services/ipcService', () => ({
    IpcService: {
        isElectron: () => false,
        send: vi.fn(),
        invoke: vi.fn(),
    },
}));

vi.mock('@/core/services/liveSyncService', () => ({
    LiveSyncService: {
        syncState: vi.fn(),
        syncSettings: vi.fn(),
        setAppMode: vi.fn(),
        showAppMode: vi.fn(),
        setOverride: vi.fn(),
        showSlide: vi.fn(),
        showVerse: vi.fn(),
        showMultiVerses: vi.fn(),
    },
}));

describe('projectorLifecycleHelpers (Batch 1C-1)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('C-04: syncInitialProjectorState synchronizes liveSlideId when falling back to previewSlideId', () => {
        const slide: ICanvasSlide = {
            id: 'slide-preview-1',
            type: 'normal',
            order: 0,
            content: { canvasItems: [] },
        } as unknown as ICanvasSlide;

        const pres: IPresentationFile = {
            id: 'pres-1',
            name: 'Sunday Service',
            slides: [slide],
            createdAt: new Date(),
            updatedAt: new Date(),
            lastOpened: new Date(),
        };

        const setLiveSlideSpy = vi.fn();
        usePresentationStore.setState({
            liveSlideId: null,
            previewSlideId: 'slide-preview-1',
            activePresentationId: 'pres-1',
            activePresentation: pres,
            selectedPresentationId: 'pres-1',
            selectedPresentation: pres,
            liveRootPresentationId: null,
            liveNavigationParentSlideId: null,
            nestedPresentationsCache: {},
            setLiveSlide: setLiveSlideSpy,
        });

        syncInitialProjectorState({
            themeAccent: 'blue',
            activeOverride: null,
            activeLogo: null,
            appMode: 'presentation',
            setProjectorOpen: vi.fn(),
        });

        expect(setLiveSlideSpy).toHaveBeenCalledWith('slide-preview-1', 'pres-1', 'pres-1', null);
        expect(LiveSyncService.showSlide).toHaveBeenCalledWith(slide, 'pres-1', 'pres-1', null);
    });
});
