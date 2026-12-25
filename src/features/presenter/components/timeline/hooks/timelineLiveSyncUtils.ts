import { ICanvasSlide, INestedSlide, IPresentationFile, ISlide } from '@/core/types';
import { TimelineItem } from './useTimelineLayout';

export interface ResolvedLiveTarget {
    targetSlide: ISlide;
    targetPresId: string | undefined;
    targetParentId: string | null;
}

interface ResolveLiveTargetParams {
    liveSlideId: string;
    liveNavigationParentSlideId: string | null;
    activePresentationId: string | null;
    selectedPresentationId: string | null;
    activePresentation: IPresentationFile | null;
    selectedPresentation: IPresentationFile | null;
    visualTimeline: TimelineItem[];
    nestedCache: Record<string, IPresentationFile>;
}

/**
 * Resolves the target slide for live projection and unwraps master/nested container shells
 * into their first materialized child slide.
 */
export function resolveLiveTargetSlide({
    liveSlideId,
    liveNavigationParentSlideId,
    activePresentationId,
    selectedPresentationId,
    activePresentation,
    selectedPresentation,
    visualTimeline,
    nestedCache,
}: ResolveLiveTargetParams): ResolvedLiveTarget | null {
    const pres = (selectedPresentationId && selectedPresentation?.id === selectedPresentationId)
        ? selectedPresentation
        : activePresentation;

    // Match liveSlideId using liveNavigationParentSlideId (never match a nested item when live is on a root slide)
    const liveItem = visualTimeline.find(item =>
        item.id === liveSlideId &&
        (liveNavigationParentSlideId ? item.parentSlideId === liveNavigationParentSlideId : !item.parentSlideId)
    );

    let targetSlide = liveItem?.slide;
    let targetPresId = liveItem?.presentationId;
    let targetParentId = liveItem?.parentSlideId || null;

    if (!targetSlide) {
        targetSlide = pres?.slides.find(s => s.id === liveSlideId);
        targetPresId = selectedPresentationId || activePresentationId || undefined;
        targetParentId = liveNavigationParentSlideId;

        if (!targetSlide) {
            targetSlide = activePresentation?.slides.find(s => s.id === liveSlideId);
            if (targetSlide) targetPresId = activePresentationId || undefined;
        }
        if (!targetSlide) {
            const parentCached = liveNavigationParentSlideId ? nestedCache[liveNavigationParentSlideId] : undefined;
            if (parentCached) {
                const found = parentCached.slides?.find(s => s.id === liveSlideId);
                if (found) {
                    targetSlide = found;
                    targetPresId = parentCached.id;
                }
            }
            if (!targetSlide) {
                for (const p of Object.values(nestedCache)) {
                    const found = p.slides?.find(s => s.id === liveSlideId);
                    if (found) {
                        targetSlide = found;
                        targetPresId = p.id;
                        break;
                    }
                }
            }
        }
    }

    if (!targetSlide) return null;

    // Never project a master-presentation / nested container shell (e.g. "1 — HYMN TITLE");
    // always unwrap it to its first materialized child slide from visualTimeline or nestedPresentationsCache.
    const isContainerShell = targetSlide.blockId === 'master-presentation'
        || targetSlide.type === 'nested'
        || (targetSlide.type === 'normal' && Boolean((targetSlide as ICanvasSlide).masterPresentationId));

    if (isContainerShell) {
        const containerId = targetSlide.id;
        const masterPresId = targetSlide.type === 'normal'
            ? (targetSlide as ICanvasSlide).masterPresentationId
            : (targetSlide.type === 'nested' ? (targetSlide as INestedSlide).presentationId : undefined);
        const firstNestedItem = visualTimeline.find(
            item => item.type === 'nested' && item.parentSlideId === containerId && item.slide
        );
        if (firstNestedItem?.slide) {
            targetSlide = firstNestedItem.slide;
            targetPresId = firstNestedItem.presentationId || targetPresId;
            targetParentId = containerId;
        } else {
            const cachedNested = nestedCache[containerId] || (masterPresId ? nestedCache[masterPresId] : undefined);
            if (cachedNested?.slides?.length) {
                targetSlide = cachedNested.slides[0];
                targetPresId = cachedNested.id;
                targetParentId = containerId;
            } else {
                return null;
            }
        }
    }

    return { targetSlide, targetPresId, targetParentId };
}
