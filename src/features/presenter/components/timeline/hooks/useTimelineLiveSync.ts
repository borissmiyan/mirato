import { useEffect, useRef } from 'react';
import { useAtomValue, useSetAtom } from 'jotai';
import { IPresentationFile, ISlide } from '@/core/types';
import { TimelineItem } from './useTimelineLayout';
import { LiveSyncService } from '@/core/services/liveSyncService';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { hasPendingLiveUpdateAtom, liveBroadcastModeAtom, liveUpdateTriggerAtom } from '@/core/store/liveSyncAtoms';
import { isEqual } from '@/core/utils/isEqual';
import { resolveLiveTargetSlide } from './timelineLiveSyncUtils';

interface UseTimelineLiveSyncProps {
    appMode: string;
    liveSlideId: string | null;
    previewSlideId: string | null;
    activePresentationId: string | null;
    selectedPresentationId: string | null;
    activePresentation: IPresentationFile | null;
    selectedPresentation: IPresentationFile | null;
    visualTimeline: TimelineItem[];
    navigationParentSlideId: string | null;
}

/**
 * Encapsulates live slide synchronization to the secondary display / projector.
 * - Switching liveSlideId pushes immediately to projector.
 * - Editing the currently live slide does NOT push in real time; instead it sets
 *   hasPendingLiveUpdateAtom = true until the operator clicks "Update Live" (liveUpdateTriggerAtom).
 * - Preview navigation and preview edits never affect live projection.
 */
export function useTimelineLiveSync({
    appMode,
    liveSlideId,
    activePresentationId,
    selectedPresentationId,
    activePresentation,
    selectedPresentation,
    visualTimeline,
}: UseTimelineLiveSyncProps) {
    const liveNavigationParentSlideId = usePresentationStore(s => s.liveNavigationParentSlideId);
    const liveRootPresentationId = usePresentationStore(s => s.liveRootPresentationId);
    const liveUpdateTrigger = useAtomValue(liveUpdateTriggerAtom);
    const liveBroadcastMode = useAtomValue(liveBroadcastModeAtom);
    const setHasPendingLiveUpdate = useSetAtom(hasPendingLiveUpdateAtom);

    const lastSentLiveRef = useRef<{
        slideId: string | null;
        presId?: string;
        parentId?: string | null;
        slideSnapshot?: ISlide | null;
        trigger: number;
    } | null>(null);

    // Sync Live slide to projector (staged edits for currently live slide & background Cmd+Arrows from Scripture mode)
    useEffect(() => {
        // Outside presentation/hymns mode, only stay active if a presentation slide is currently live in background
        if (appMode !== 'presentation' && appMode !== 'hymns' && !liveSlideId) {
            lastSentLiveRef.current = null;
            setHasPendingLiveUpdate(false);
            return;
        }

        if (!liveSlideId) {
            // Never clear an active Scripture broadcast when switching into Presentations
            if (liveBroadcastMode === 'scripture') {
                lastSentLiveRef.current = null;
                setHasPendingLiveUpdate(false);
                return;
            }
            if (lastSentLiveRef.current?.slideId !== null) {
                LiveSyncService.clear();
                lastSentLiveRef.current = { slideId: null, trigger: liveUpdateTrigger };
            }
            setHasPendingLiveUpdate(false);
            return;
        }

        const resolved = resolveLiveTargetSlide({
            liveSlideId,
            liveNavigationParentSlideId,
            activePresentationId,
            selectedPresentationId,
            activePresentation,
            selectedPresentation,
            visualTimeline,
            nestedCache: usePresentationStore.getState().nestedPresentationsCache,
        });
        if (!resolved) return;

        const { targetSlide, targetPresId, targetParentId } = resolved;
        const effectiveLiveSlideId = targetSlide.id;
        const prev = lastSentLiveRef.current;
        const isNewLiveSlide = !prev || prev.slideId !== effectiveLiveSlideId || prev.presId !== targetPresId || prev.parentId !== targetParentId;
        const isManualPush = prev !== null && prev.trigger !== liveUpdateTrigger;

        if (isNewLiveSlide || isManualPush) {
            lastSentLiveRef.current = {
                slideId: effectiveLiveSlideId,
                presId: targetPresId,
                parentId: targetParentId,
                slideSnapshot: structuredClone(targetSlide),
                trigger: liveUpdateTrigger,
            };
            setHasPendingLiveUpdate(false);
            LiveSyncService.showSlide(targetSlide, targetPresId, liveRootPresentationId || activePresentationId || undefined, targetParentId);
            return;
        }

        // Same liveSlideId: check if the operator edited it -> stage update instead of pushing live
        const hasDiff = !isEqual(prev.slideSnapshot, targetSlide);
        setHasPendingLiveUpdate(hasDiff);
    }, [
        liveSlideId,
        selectedPresentationId,
        selectedPresentation,
        activePresentationId,
        activePresentation,
        visualTimeline,
        appMode,
        liveNavigationParentSlideId,
        liveRootPresentationId,
        liveUpdateTrigger,
        liveBroadcastMode,
        setHasPendingLiveUpdate,
    ]);
}
