import { useEffect, useRef, useState } from 'react';
import { AppMode, ICanvasSlide, INestedSlide, IPresentationFile, ISlide } from '@/core/types';
import { TrackContainerHandle } from '../TrackContainer';
import { getNestedPresentationFromMap } from './useExpandedPresentationsMap';

interface UseTimelineFollowScrollParams {
    appMode: AppMode;
    previewSlideId: string | null;
    activeId: string | null;
    droppingId: string | null;
    navigationParentSlideId: string | null;
    presentationsMap: Map<string, IPresentationFile>;
    localSlidesRef: React.MutableRefObject<ISlide[]>;
    trackRef: React.RefObject<TrackContainerHandle | null>;
}

/**
 * Manages auto-follow mode and scrolls the timeline track to the active preview slide.
 */
export function useTimelineFollowScroll({
    appMode,
    previewSlideId,
    activeId,
    droppingId,
    navigationParentSlideId,
    presentationsMap,
    localSlidesRef,
    trackRef,
}: UseTimelineFollowScrollParams) {
    const [autoFollow, setAutoFollow] = useState(true);
    const lastScrolledPreviewIdRef = useRef<string | null>(null);

    useEffect(() => {
        if (appMode === 'presentation') {
            setAutoFollow(true);
        }
    }, [appMode]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            const active = document.activeElement;
            if (active && (
                active.tagName === 'INPUT' ||
                active.tagName === 'TEXTAREA' ||
                active.getAttribute('contenteditable') === 'true'
            )) return;

            if (['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
                setAutoFollow(true);
            }
        };
        window.addEventListener('keydown', handleKeyDown, true);
        return () => window.removeEventListener('keydown', handleKeyDown, true);
    }, []);

    useEffect(() => {
        // Critical: Never auto-scroll timeline while dragging or dropping slides, and only scroll
        // when previewSlideId or navigationParentSlideId actually changes.
        if (activeId || droppingId) return;
        if (!previewSlideId) return;
        const scrollKey = `${previewSlideId}:${navigationParentSlideId || ''}`;
        if (lastScrolledPreviewIdRef.current === scrollKey) return;
        lastScrolledPreviewIdRef.current = scrollKey;

        let targetId = previewSlideId;

        if (navigationParentSlideId) {
            const parentSlide = localSlidesRef.current.find(s => s.id === navigationParentSlideId);
            const masterId = parentSlide?.type === 'normal'
                ? (parentSlide as ICanvasSlide).masterPresentationId
                : (parentSlide?.type === 'nested' ? (parentSlide as INestedSlide).presentationId : undefined);

            if (masterId && parentSlide) {
                const nestedPres = getNestedPresentationFromMap(presentationsMap, parentSlide.id, masterId);
                if (nestedPres && nestedPres.slides.length > 0 && nestedPres.slides[0].id === previewSlideId) {
                    targetId = navigationParentSlideId;
                }
            }
        }

        trackRef.current?.scrollToSlide(targetId, navigationParentSlideId || undefined);
    }, [autoFollow, previewSlideId, activeId, droppingId, navigationParentSlideId, presentationsMap, localSlidesRef, trackRef]);

    return { autoFollow, setAutoFollow };
}
