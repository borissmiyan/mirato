// @harness-ignore: legacy-audio-scopes (utility accepts relational db.audioScopes via 5th parameter; legacy fallback kept for unit test compat)
import { IAudioScope, ISlide } from '@/core/types';

/**
 * Finds all audio scopes that overlap with the given start and end slide indices.
 * Prioritizes relational `db.audioScopes` passed via `relationalScopes`, with legacy
 * `slide.audioScopes` fallback for backwards compatibility.
 */
export function findOverlappingScopes(
    targetStartIdx: number,
    targetEndIdx: number,
    visualTimeline: Array<{ slide?: ISlide }>,
    slideToIndexMap: Map<string, number>,
    relationalScopes: IAudioScope[] = []
): IAudioScope[] {
    const overlapping: IAudioScope[] = [];
    const seenIds = new Set<string>();

    const checkScope = (scope: IAudioScope) => {
        if (!scope || seenIds.has(scope.id)) return;
        const startIdx = slideToIndexMap.get(scope.startSlideId);
        const endIdx = slideToIndexMap.get(scope.endSlideId);
        if (startIdx !== undefined && endIdx !== undefined) {
            if (targetStartIdx <= endIdx && startIdx <= targetEndIdx) {
                overlapping.push(scope);
                seenIds.add(scope.id);
            }
        }
    };

    for (const scope of relationalScopes) {
        checkScope(scope);
    }

    visualTimeline.forEach((item) => {
        if (item.slide?.type === 'normal' && item.slide.audioScopes) {
            item.slide.audioScopes.forEach(checkScope);
        }
    });

    return overlapping;
}
