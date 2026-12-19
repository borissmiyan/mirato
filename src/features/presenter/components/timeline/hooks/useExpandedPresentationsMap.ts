import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db';
import { ISlide, ICanvasSlide, INestedSlide, IPresentationFile } from '@/core/types';
import { BUILT_IN_HYMN_THEMES } from '@/features/hymns/services/hymnThemeConstants';
import { materializeHymnPresentation, resolveHymnThemeFromList } from '@/features/hymns/services/hymnThemeMaterializer';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';

/**
 * Resolves a nested presentation from the expanded map, preferring the per-slide key
 * (isolating hymn themes when the same hymn appears multiple times) with masterPresId fallback.
 */
export function getNestedPresentationFromMap(
    presentationsMap: Map<string, IPresentationFile>,
    parentSlideId: string | null | undefined,
    masterPresId: string | null | undefined
): IPresentationFile | null {
    if (parentSlideId) {
        const bySlide = presentationsMap.get(parentSlideId);
        if (bySlide) return bySlide;
    }
    if (masterPresId) {
        return presentationsMap.get(masterPresId) || null;
    }
    return null;
}

const MAX_NESTED_DEPTH = 6;

function extractChildMasterId(slide: ISlide): string | undefined {
    if (slide.type === 'normal') return (slide as ICanvasSlide).masterPresentationId;
    if (slide.type === 'nested') return (slide as INestedSlide).presentationId;
    return undefined;
}

/**
 * Loads expanded nested presentations (and library hymns) recursively up to MAX_NESTED_DEPTH
 * for the active timeline, materializing each library hymn instance on the fly using the
 * hymnThemeId stored on its own parent slide (never leaking themes across sibling hymn blocks).
 */
export function useExpandedPresentationsMap(
    slides: ISlide[],
    navigationParentSlideId: string | null
): Map<string, IPresentationFile> {
    const expandedPresentationIds = useMemo(() => {
        return Array.from(new Set(
            slides
                .filter(s => s.isExpanded || s.id === navigationParentSlideId)
                .map(extractChildMasterId)
                .filter(Boolean) as string[]
        ));
    }, [slides, navigationParentSlideId]);

    const expandedIdsKey = expandedPresentationIds.join(',');

    const liveExpandedPresentations = useLiveQuery(
        async (): Promise<IPresentationFile[]> => {
            if (expandedPresentationIds.length === 0) return [];
            const fetchedById = new Map<string, IPresentationFile>();
            let frontier = [...expandedPresentationIds];

            for (let depth = 0; depth < MAX_NESTED_DEPTH && frontier.length > 0; depth++) {
                const toFetch = frontier.filter(id => !fetchedById.has(id));
                if (toFetch.length === 0) break;

                const batch = await db.presentationFiles.where('id').anyOf(toFetch).toArray();
                const nextFrontier: string[] = [];

                for (const pres of batch) {
                    fetchedById.set(pres.id, pres);
                    for (const childSlide of pres.slides || []) {
                        const childId = extractChildMasterId(childSlide);
                        if (childId && !fetchedById.has(childId)) {
                            nextFrontier.push(childId);
                        }
                    }
                }
                frontier = Array.from(new Set(nextFrontier));
            }

            return Array.from(fetchedById.values());
        },
        [expandedIdsKey]
    );
    const expandedPresentations = useMemo<IPresentationFile[]>(
        () => liveExpandedPresentations || [],
        [liveExpandedPresentations]
    );

    const hasExpandedHymn = useMemo(
        () => expandedPresentations.some(p => Boolean(p.hymnalId || p.metadata?.isHymnLibraryItem)),
        [expandedPresentations]
    );

    const liveHymnThemes = useLiveQuery(
        () => (hasExpandedHymn && typeof db.hymnThemes?.toArray === 'function' ? db.hymnThemes.toArray() : Promise.resolve([])),
        [hasExpandedHymn]
    );

    // Overlay optimistic Zustand nestedPresentationsCache so 2nd-level toggleSlideExpansion renders in 0ms
    const nestedCache = usePresentationStore(s => s.nestedPresentationsCache);

    return useMemo<Map<string, IPresentationFile>>(() => {
        // Use built-in themes synchronously before Dexie resolves so projector/timeline never flash black default theme
        const themes = (liveHymnThemes && liveHymnThemes.length > 0) ? liveHymnThemes : BUILT_IN_HYMN_THEMES;
        const byPresId = new Map<string, IPresentationFile>();
        for (const p of expandedPresentations) {
            const cached = nestedCache[p.id];
            // Prefer optimistic cache when it is newer than the debounced Dexie record
            const useCached = cached && cached.updatedAt && (!p.updatedAt || new Date(cached.updatedAt) >= new Date(p.updatedAt));
            byPresId.set(p.id, useCached ? cached : p);
        }
        const result = new Map<string, IPresentationFile>();

        const registerSlideList = (slideList: ISlide[], depth: number, visitedPresIds: Set<string>) => {
            if (depth >= MAX_NESTED_DEPTH) return;
            for (const s of slideList) {
                const canvasSlide = s.type === 'normal' ? s as ICanvasSlide : null;
                const targetId = extractChildMasterId(s);
                if (!targetId) continue;

                const rawPres = byPresId.get(targetId);
                if (!rawPres) continue;

                if (rawPres.hymnalId || rawPres.metadata?.isHymnLibraryItem) {
                    const rawThemeId = canvasSlide?.content?.variables?.hymnThemeId;
                    const themeId = typeof rawThemeId === 'string' ? rawThemeId : (rawPres.metadata?.themeId as string | undefined);
                    const resolvedTheme = resolveHymnThemeFromList(themeId, themes);
                    const materialized = materializeHymnPresentation(rawPres, resolvedTheme);
                    // Key per parent slide ID so each hymn instance on the timeline keeps its own isolated theme
                    result.set(s.id, materialized);
                    if (!result.has(rawPres.id)) {
                        result.set(rawPres.id, materialized);
                    }
                } else {
                    result.set(s.id, rawPres);
                    result.set(rawPres.id, rawPres);
                    if (!visitedPresIds.has(rawPres.id) && rawPres.slides?.length) {
                        const nextVisited = new Set(visitedPresIds);
                        nextVisited.add(rawPres.id);
                        registerSlideList(rawPres.slides, depth + 1, nextVisited);
                    }
                }
            }
        };

        registerSlideList(slides, 0, new Set());

        // Preserve any remaining expanded presentations for direct lookup by presentation ID
        for (const p of expandedPresentations) {
            if (!result.has(p.id)) {
                result.set(p.id, p);
            }
        }

        return result;
    }, [expandedPresentations, liveHymnThemes, slides, nestedCache]);
}
