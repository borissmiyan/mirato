import { useMemo } from 'react';
import { ISlide, ICanvasSlide, INestedSlide, IPresentationFile } from '@/core/types';
import { getNestedPresentationFromMap } from './useExpandedPresentationsMap';

interface UseTimelineLayoutProps {
    slides: ISlide[];
    activePresentationId: string | null;
    presentationsMap: Map<string, IPresentationFile>;
}

export interface TimelineItem {
    id: string;
    width: number;
    x: number;
    type: 'slide' | 'nested' | 'edit-button' | 'spacer';
    slide?: ISlide;
    presentationId?: string;
    parentSlideId?: string;
}

const TILE_WIDTH = 128;
const TILE_GAP = 12; // gap-3
const NESTED_TILE_WIDTH = 96;
const NESTED_TILE_GAP = 10;
const NESTED_SIDE_PADDING = 21; // px-2 (8) + border (1) + w-1 (4) + gap-2 (8)
const EDIT_BUTTON_WIDTH = 40;

const MAX_NESTED_DEPTH = 6;

function getChildMasterPresId(slide: ISlide): string | undefined {
    if (slide.type === 'normal') return (slide as ICanvasSlide).masterPresentationId;
    if (slide.type === 'nested') return (slide as INestedSlide).presentationId;
    return undefined;
}

/**
 * Hook to compute the flattened visual timeline including recursively nested presentations.
 */
export const useTimelineLayout = ({
    slides,
    activePresentationId,
    presentationsMap
}: UseTimelineLayoutProps) => {
    const visualTimeline = useMemo(() => {
        const items: TimelineItem[] = [];
        let currentX = 0;

        const appendNestedBlock = (
            parentSlide: ISlide,
            nested: IPresentationFile,
            startX: number,
            depth: number,
            visitedPresIds: Set<string>
        ): number => {
            let nestedTrackX = startX;
            items.push({
                id: `spacer-start-${parentSlide.id}`,
                width: NESTED_SIDE_PADDING,
                x: nestedTrackX,
                type: 'spacer',
                parentSlideId: parentSlide.id
            });
            nestedTrackX += NESTED_SIDE_PADDING;

            nested.slides.forEach((ns, idx) => {
                items.push({
                    id: ns.id,
                    width: NESTED_TILE_WIDTH,
                    x: nestedTrackX,
                    type: 'nested',
                    slide: ns,
                    presentationId: nested.id,
                    parentSlideId: parentSlide.id
                });
                nestedTrackX += NESTED_TILE_WIDTH;

                const childMasterId = getChildMasterPresId(ns);
                if (childMasterId && ns.isExpanded && depth < MAX_NESTED_DEPTH && !visitedPresIds.has(childMasterId)) {
                    const childNested = getNestedPresentationFromMap(presentationsMap, ns.id, childMasterId);
                    if (childNested) {
                        items.push({
                            id: `spacer-nested-pre-${ns.id}`,
                            width: NESTED_TILE_GAP,
                            x: nestedTrackX,
                            type: 'spacer',
                            parentSlideId: ns.id
                        });
                        nestedTrackX += NESTED_TILE_GAP;
                        const nextVisited = new Set(visitedPresIds);
                        nextVisited.add(childNested.id);
                        nestedTrackX = appendNestedBlock(ns, childNested, nestedTrackX, depth + 1, nextVisited);
                    }
                }

                if (idx < nested.slides.length - 1) {
                    items.push({
                        id: `spacer-ns-${ns.id}`,
                        width: NESTED_TILE_GAP,
                        x: nestedTrackX,
                        type: 'spacer',
                        parentSlideId: parentSlide.id
                    });
                    nestedTrackX += NESTED_TILE_GAP;
                }
            });

            const isHymn = Boolean(
                nested.hymnalId ||
                nested.metadata?.isHymn ||
                nested.metadata?.hymnOrder
            );

            if (!isHymn) {
                items.push({
                    id: `spacer-mid-${parentSlide.id}`,
                    width: NESTED_TILE_GAP,
                    x: nestedTrackX,
                    type: 'spacer',
                    parentSlideId: parentSlide.id
                });
                nestedTrackX += NESTED_TILE_GAP;

                items.push({
                    id: `edit-${parentSlide.id}`,
                    width: EDIT_BUTTON_WIDTH,
                    x: nestedTrackX,
                    type: 'edit-button',
                    parentSlideId: parentSlide.id
                });
                nestedTrackX += EDIT_BUTTON_WIDTH;
            }

            items.push({
                id: `spacer-end-${parentSlide.id}`,
                width: NESTED_SIDE_PADDING,
                x: nestedTrackX,
                type: 'spacer',
                parentSlideId: parentSlide.id
            });
            nestedTrackX += NESTED_SIDE_PADDING;
            return nestedTrackX;
        };

        for (const slide of slides) {
            items.push({
                id: slide.id,
                width: TILE_WIDTH,
                x: currentX,
                type: 'slide',
                slide,
                presentationId: activePresentationId || undefined
            });

            const nextTopLevelX = currentX + TILE_WIDTH + TILE_GAP;
            const masterPresId = getChildMasterPresId(slide);

            if (slide.isExpanded && masterPresId) {
                const nested = getNestedPresentationFromMap(presentationsMap, slide.id, masterPresId);
                if (nested) {
                    const visited = new Set<string>(activePresentationId ? [activePresentationId, nested.id] : [nested.id]);
                    const nestedEndX = appendNestedBlock(slide, nested, nextTopLevelX, 1, visited);
                    currentX = nestedEndX + TILE_GAP;
                } else {
                    currentX = nextTopLevelX;
                }
            } else {
                currentX = nextTopLevelX;
            }
        }
        return items;
    }, [slides, presentationsMap, activePresentationId]);

    return { visualTimeline };
};
