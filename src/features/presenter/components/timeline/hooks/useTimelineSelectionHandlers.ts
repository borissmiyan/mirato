import { useCallback } from 'react';
import { ICanvasSlide, INestedSlide, IPresentationFile, ISlide } from '@/core/types';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { TimelineItem } from './useTimelineLayout';
import { getNestedPresentationFromMap } from './useExpandedPresentationsMap';

interface UseTimelineSelectionHandlersParams {
    activePresentationId: string | null;
    visualTimeline: TimelineItem[];
    presentationsMap: Map<string, IPresentationFile>;
    localSlidesRef: React.MutableRefObject<ISlide[]>;
    openProjector?: () => Promise<void>;
    toggleSlideSelection: (id: string, multi?: boolean, range?: boolean, deselect?: boolean, slides?: ISlide[]) => void;
    setPreviewSlide: (id: string | null, pid?: string, rootId?: string, parentId?: string | null, navPresId?: string, userInitiated?: boolean) => Promise<void> | void;
    setLiveSlide: (id: string | null, pid?: string, rootId?: string, parentId?: string | null, liveRootId?: string) => void;
    setLiveBroadcastMode: (mode: 'scripture' | 'presentation') => void;
    setTransEditId: (id: string | null) => void;
    selectAudioScope: (id: string | null) => void;
    setSelectedCanvasItemIds: (ids: string[]) => void;
    setAutoFollow: (val: boolean) => void;
}

/**
 * Provides memoized slide selection, live projection, and focus-blur handlers for SlideTimeline.
 */
export function useTimelineSelectionHandlers({
    activePresentationId,
    visualTimeline,
    presentationsMap,
    localSlidesRef,
    openProjector,
    toggleSlideSelection,
    setPreviewSlide,
    setLiveSlide,
    setLiveBroadcastMode,
    setTransEditId,
    selectAudioScope,
    setSelectedCanvasItemIds,
    setAutoFollow,
}: UseTimelineSelectionHandlersParams) {
    const blurDesignPanelInput = useCallback(() => {
        const active = document.activeElement;
        if (active instanceof HTMLElement && active.closest('[data-slide-design-panel="true"]')) {
            active.blur();
        }
    }, []);

    const handleSelect = useCallback((id: string, multi?: boolean, range?: boolean, deselect?: boolean, slides?: ISlide[]) => {
        if (deselect) {
            toggleSlideSelection(id, false, false, true);
        } else if (multi || range) {
            toggleSlideSelection(id, multi, range, false, slides || localSlidesRef.current);
        } else {
            setPreviewSlide(id, activePresentationId || undefined, undefined, undefined, undefined, true);
        }
        setTransEditId(null);
        selectAudioScope(null);
        setSelectedCanvasItemIds([]);
        setAutoFollow(true);
    }, [toggleSlideSelection, setPreviewSlide, activePresentationId, setTransEditId, selectAudioScope, setSelectedCanvasItemIds, setAutoFollow, localSlidesRef]);

    const handleLive = useCallback(async (id: string | null, pid?: string, rootId?: string, parentId?: string | null) => {
        if (!id) {
            setLiveSlide(null);
            return;
        }
        setLiveBroadcastMode('presentation');
        const item = visualTimeline.find(i => i.id === id);
        if (item?.slide?.blockId === 'master-presentation') {
            const masterPresId = item.slide.type === 'normal'
                ? (item.slide as ICanvasSlide).masterPresentationId
                : (item.slide.type === 'nested' ? (item.slide as INestedSlide).presentationId : undefined);
            const nestedPres = getNestedPresentationFromMap(presentationsMap, item.slide.id, masterPresId);
            if (nestedPres && nestedPres.slides.length > 0) {
                const firstNestedId = nestedPres.slides[0].id;
                usePresentationStore.getState().setCachedNestedPresentation(item.slide.id, nestedPres);
                await setPreviewSlide(firstNestedId, nestedPres.id, activePresentationId || undefined, item.slide.id);
                setLiveSlide(firstNestedId, nestedPres.id, activePresentationId || undefined, item.slide.id, activePresentationId || undefined);
                if (openProjector) await openProjector();
                return;
            }
        }
        if (item) {
            setLiveSlide(id, item.presentationId, activePresentationId || undefined, item.parentSlideId || null, activePresentationId || undefined);
        } else {
            setLiveSlide(id, pid, rootId, parentId);
        }
        if (openProjector) await openProjector();
    }, [setPreviewSlide, setLiveSlide, setLiveBroadcastMode, openProjector, visualTimeline, activePresentationId, presentationsMap]);

    return { blurDesignPanelInput, handleSelect, handleLive };
}
