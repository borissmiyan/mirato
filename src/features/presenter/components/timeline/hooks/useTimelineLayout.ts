import { useMemo } from 'react';
import { ISlide, IPresentationFile } from '@/core/types';
import { computeVisualTimeline, TimelineItem } from './timelineLayoutUtils';

export type { TimelineItem };

interface UseTimelineLayoutProps {
    slides: ISlide[];
    activePresentationId: string | null;
    presentationsMap: Map<string, IPresentationFile>;
}

/**
 * Hook to compute the flattened visual timeline including recursively nested presentations.
 */
export const useTimelineLayout = ({
    slides,
    activePresentationId,
    presentationsMap
}: UseTimelineLayoutProps) => {
    const visualTimeline = useMemo(
        () => computeVisualTimeline(slides, activePresentationId, presentationsMap),
        [slides, presentationsMap, activePresentationId]
    );

    return { visualTimeline };
};
