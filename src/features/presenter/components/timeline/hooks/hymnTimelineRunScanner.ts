import { IAudioScope, IHymnSlide, IPresentationFile, ISlide, HymnalAudioVariant } from '@/core/types';

export interface TimelineVisualItem {
    id: string;
    width: number;
    x: number;
    type: 'slide' | 'nested' | 'edit-button' | 'spacer';
    slide?: ISlide;
    presentationId?: string;
    parentSlideId?: string;
}

export interface PendingHymnRun {
    startIdx: number;
    endIdx: number;
    kind: 'reference' | 'nested-hymn' | 'direct-hymn';
    slideIds: string[];
    parentSlideId?: string;
    pres: IPresentationFile;
    preferredVariant: HymnalAudioVariant;
    strategy: 'auto' | 'manual' | 'delay';
    startSlideId: string;
    endSlideId: string;
}

function readParentHymnVars(slide?: ISlide): {
    includeAudio: boolean;
    variant: HymnalAudioVariant;
    strategy: 'auto' | 'manual' | 'delay';
} {
    const vars = (slide as { content?: { variables?: Record<string, unknown> } } | undefined)?.content?.variables;
    const includeAudio = vars?.hymnIncludeAudio !== 0 && vars?.hymnIncludeAudio !== false;
    const variant: HymnalAudioVariant = vars?.hymnAudioVariant === 'plus' ? 'plus' : 'minus';
    const rawStrat = vars?.hymnAudioStrategy;
    const strategy = (rawStrat === 'manual' || rawStrat === 'delay') ? rawStrat : 'auto';
    return { includeAudio, variant, strategy };
}

/**
 * Pure scanner that collects contiguous hymn runs from the visual timeline:
 * 1. Direct library hymn presentations (Hymns mode)
 * 2. Expanded and collapsed nested-hymn tiles (`mode: 'nested-hymn'`)
 * 3. Flat IHymnSlide reference runs (`mode: 'reference'`)
 */
export function collectPendingHymnRuns(
    activePresentation: IPresentationFile | null,
    referencedPresentations: IPresentationFile[] | undefined,
    visualTimeline: TimelineVisualItem[],
    allScopes: Array<{ scope: IAudioScope; startIdx: number; endIdx: number }>,
    directVariantMap: Record<string, HymnalAudioVariant>
): PendingHymnRun[] {
    const presMap = new Map<string, IPresentationFile>();
    if (activePresentation) presMap.set(activePresentation.id, activePresentation);
    for (const p of referencedPresentations || []) {
        presMap.set(p.id, p);
    }

    const rootSlideById = new Map<string, ISlide>();
    for (const s of activePresentation?.slides || []) {
        rootSlideById.set(s.id, s);
    }

    const expandedParentIds = new Set<string>();
    for (const item of visualTimeline) {
        if (item.type === 'nested' && item.parentSlideId) {
            expandedParentIds.add(item.parentSlideId);
        }
    }

    const runs: PendingHymnRun[] = [];
    const hasOverlap = (sIdx: number, eIdx: number) =>
        allScopes.some(s => s.startIdx <= eIdx && s.endIdx >= sIdx);

    // 1. Direct Hymns mode: activePresentation itself is a library hymnal presentation
    if (
        activePresentation?.hymnalId
        && typeof activePresentation.metadata?.hymnOrder === 'number'
        && visualTimeline.length > 0
    ) {
        const firstSlideIdx = visualTimeline.findIndex(v => v.slide);
        let lastSlideIdx = -1;
        for (let k = visualTimeline.length - 1; k >= 0; k--) {
            if (visualTimeline[k].slide) {
                lastSlideIdx = k;
                break;
            }
        }
        if (firstSlideIdx !== -1 && lastSlideIdx >= firstSlideIdx && !hasOverlap(firstSlideIdx, lastSlideIdx)) {
            const preferredVariant = directVariantMap[activePresentation.id] ?? 'minus';
            runs.push({
                startIdx: firstSlideIdx,
                endIdx: lastSlideIdx,
                kind: 'direct-hymn',
                slideIds: [],
                pres: activePresentation,
                preferredVariant,
                strategy: 'auto',
                startSlideId: visualTimeline[firstSlideIdx].slide!.id,
                endSlideId: visualTimeline[lastSlideIdx].slide!.id,
            });
            return runs;
        }
    }

    // 2. Scan timeline for flat IHymnSlide runs and expanded/collapsed nested-hymn runs
    let i = 0;
    while (i < visualTimeline.length) {
        const item = visualTimeline[i];

        // 2a. Expanded nested-hymn run (spans across internal spacer items into ONE continuous clip)
        if (item.type === 'nested' && item.parentSlideId && item.presentationId && item.slide) {
            const nestedPres = presMap.get(item.presentationId);
            const parentSlide = rootSlideById.get(item.parentSlideId);
            const prefs = readParentHymnVars(parentSlide);
            if (nestedPres?.hymnalId && typeof nestedPres.metadata?.hymnOrder === 'number' && prefs.includeAudio) {
                const startIdx = i;
                let lastNestedIdx = i;
                let j = i + 1;
                while (j < visualTimeline.length) {
                    const next = visualTimeline[j];
                    if (
                        next.type === 'nested'
                        && next.parentSlideId === item.parentSlideId
                        && next.presentationId === item.presentationId
                    ) {
                        lastNestedIdx = j;
                        j++;
                    } else if (next.type === 'spacer' && next.parentSlideId === item.parentSlideId) {
                        j++;
                    } else {
                        break;
                    }
                }
                const endIdx = lastNestedIdx;
                if (!hasOverlap(startIdx, endIdx)) {
                    runs.push({
                        startIdx,
                        endIdx,
                        kind: 'nested-hymn',
                        slideIds: [],
                        parentSlideId: item.parentSlideId,
                        pres: nestedPres,
                        preferredVariant: prefs.variant,
                        strategy: prefs.strategy,
                        startSlideId: visualTimeline[startIdx].slide!.id,
                        endSlideId: visualTimeline[endIdx].slide!.id,
                    });
                }
                i = j;
                continue;
            }
        }

        // 2b. Collapsed nested-hymn tile (only when NOT expanded; expanded hymns use the unified nested run)
        if (item.type === 'slide' && item.slide && !expandedParentIds.has(item.slide.id)) {
            const masterId = (item.slide as { masterPresentationId?: string }).masterPresentationId;
            const nestedPres = masterId ? presMap.get(masterId) : undefined;
            if (nestedPres?.hymnalId && typeof nestedPres.metadata?.hymnOrder === 'number') {
                const prefs = readParentHymnVars(item.slide);
                if (prefs.includeAudio && !hasOverlap(i, i)) {
                    runs.push({
                        startIdx: i,
                        endIdx: i,
                        kind: 'nested-hymn',
                        slideIds: [],
                        parentSlideId: item.slide.id,
                        pres: nestedPres,
                        preferredVariant: prefs.variant,
                        strategy: prefs.strategy,
                        startSlideId: item.slide.id,
                        endSlideId: item.slide.id,
                    });
                }
                i++;
                continue;
            }
        }

        // 2c. Flat IHymnSlide reference run
        if (item.slide?.type === 'hymn') {
            const firstSlide = item.slide as IHymnSlide;
            if (firstSlide.includeAudio !== false) {
                const pres = presMap.get(firstSlide.hymnPresentationId);
                if (pres?.hymnalId && typeof pres.metadata?.hymnOrder === 'number') {
                    const startIdx = i;
                    const slideIds = [firstSlide.id];
                    const variant: HymnalAudioVariant = firstSlide.audioVariant === 'plus' ? 'plus' : 'minus';
                    let j = i + 1;
                    while (j < visualTimeline.length) {
                        const next = visualTimeline[j];
                        if (
                            next.slide?.type === 'hymn'
                            && (next.slide as IHymnSlide).hymnPresentationId === firstSlide.hymnPresentationId
                            && (next.slide as IHymnSlide).includeAudio !== false
                        ) {
                            slideIds.push(next.slide.id);
                            j++;
                        } else {
                            break;
                        }
                    }
                    const endIdx = j - 1;
                    if (!hasOverlap(startIdx, endIdx)) {
                        runs.push({
                            startIdx,
                            endIdx,
                            kind: 'reference',
                            slideIds,
                            pres,
                            preferredVariant: variant,
                            strategy: firstSlide.audioStrategy ?? 'auto',
                            startSlideId: firstSlide.id,
                            endSlideId: visualTimeline[endIdx].slide!.id,
                        });
                    }
                    i = j;
                    continue;
                }
            }
        }

        i++;
    }

    return runs;
}
