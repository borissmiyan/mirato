import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db';
import { IAudioScope, IHymnSlide, IPresentationFile, ISlide, HymnalAudioVariant } from '@/core/types';
import { resolveEffectiveHymnAudioTrack } from '@/features/hymns/services/hymnVirtualAudioHelper';
import { collectPendingHymnRuns, TimelineVisualItem } from './hymnTimelineRunScanner';

export type { TimelineVisualItem };

export interface HymnVirtualAudioRun {
    scope: IAudioScope;
    startIdx: number;
    endIdx: number;
    kind: 'reference' | 'nested-hymn' | 'direct-hymn';
    slideIds: string[];
    parentSlideId?: string;
    hymnPresentationId: string;
}

/**
 * Builds virtual IAudioScope clips on the timeline for direct Hymns mode,
 * nested library hymns (`mode: 'nested-hymn'`), and flat IHymnSlide reference runs.
 * Automatically resolves on-disk tracks with cross-hymnal fallback by normalized title.
 */
export function useHymnTimelineVirtualScopes(
    activePresentationId: string | null,
    activePresentation: IPresentationFile | null,
    visualTimeline: TimelineVisualItem[],
    allScopes: Array<{ scope: IAudioScope; startIdx: number; endIdx: number }>,
    updatePresentationSlides: (presentationId: string, slides: ISlide[]) => Promise<void>
) {
    const [directVariantMap, setDirectVariantMap] = useState<Record<string, HymnalAudioVariant>>({});
    const [resolvedRuns, setResolvedRuns] = useState<HymnVirtualAudioRun[]>([]);

    const candidatePresIds = useMemo(() => {
        const ids = new Set<string>();
        if (activePresentation?.hymnalId && typeof activePresentation.metadata?.hymnOrder === 'number') {
            ids.add(activePresentation.id);
        }
        for (const item of visualTimeline) {
            if (item.slide?.type === 'hymn') {
                const hs = item.slide as IHymnSlide;
                if (hs.includeAudio !== false && hs.hymnPresentationId) {
                    ids.add(hs.hymnPresentationId);
                }
            } else if (item.type === 'nested' && item.presentationId) {
                ids.add(item.presentationId);
            } else if (item.type === 'slide' && item.slide) {
                const masterId = (item.slide as { masterPresentationId?: string }).masterPresentationId;
                if (masterId) ids.add(masterId);
            }
        }
        return Array.from(ids);
    }, [activePresentation, visualTimeline]);

    const candidatePresIdsKey = candidatePresIds.join(',');

    const referencedPresentations = useLiveQuery(
        () => candidatePresIds.length > 0 ? db.presentationFiles.where('id').anyOf(candidatePresIds).toArray() : [],
        [candidatePresIdsKey]
    );

    const pendingRuns = useMemo(
        () => collectPendingHymnRuns(activePresentation, referencedPresentations, visualTimeline, allScopes, directVariantMap),
        [activePresentation, referencedPresentations, visualTimeline, allScopes, directVariantMap]
    );

    useEffect(() => {
        let cancelled = false;
        if (pendingRuns.length === 0) {
            setResolvedRuns(prev => (prev.length === 0 ? prev : []));
            return;
        }

        Promise.all(
            pendingRuns.map(async (run): Promise<HymnVirtualAudioRun | null> => {
                const hymnalId = run.pres.hymnalId;
                const hymnOrder = run.pres.metadata?.hymnOrder;
                if (!hymnalId || typeof hymnOrder !== 'number') return null;

                const track = await resolveEffectiveHymnAudioTrack(
                    hymnalId,
                    hymnOrder,
                    run.pres.name,
                    run.preferredVariant
                );
                if (!track) return null;

                return {
                    startIdx: run.startIdx,
                    endIdx: run.endIdx,
                    kind: run.kind,
                    slideIds: run.slideIds,
                    parentSlideId: run.parentSlideId,
                    hymnPresentationId: run.pres.id,
                    scope: {
                        id: `hymn-${run.kind}-audio:${run.startSlideId}:${track.variant}`,
                        presentationId: run.kind === 'nested-hymn' ? run.pres.id : (activePresentationId || run.pres.id),
                        startSlideId: run.startSlideId,
                        endSlideId: run.endSlideId,
                        fileId: track.fileId,
                        fileName: `${run.pres.name} (${track.variant === 'plus' ? '+' : '-'}).ogg`,
                        volume: 1,
                        loop: false,
                        strategy: run.strategy,
                        audioVariant: track.variant,
                    },
                };
            })
        ).then((results) => {
            if (!cancelled) {
                setResolvedRuns(results.filter((r): r is HymnVirtualAudioRun => r !== null));
            }
        }).catch(() => {
            if (!cancelled) setResolvedRuns(prev => (prev.length === 0 ? prev : []));
        });

        return () => {
            cancelled = true;
        };
    }, [pendingRuns, activePresentationId]);

    const handleSwitchHymnRunVariant = useCallback(async (
        run: HymnVirtualAudioRun,
        targetVariant: HymnalAudioVariant
    ) => {
        if (run.kind === 'direct-hymn') {
            setDirectVariantMap(prev => ({ ...prev, [run.hymnPresentationId]: targetVariant }));
            return;
        }
        if (!activePresentationId || !activePresentation?.slides) return;

        if (run.kind === 'nested-hymn' && run.parentSlideId) {
            const updatedSlides = activePresentation.slides.map(slide => {
                if (slide.id !== run.parentSlideId) return slide;
                const vars = (slide as { content?: { variables?: Record<string, unknown> } }).content?.variables || {};
                return {
                    ...slide,
                    content: {
                        ...(slide as { content?: Record<string, unknown> }).content,
                        variables: { ...vars, hymnAudioVariant: targetVariant },
                    },
                } as ISlide;
            });
            await updatePresentationSlides(activePresentationId, updatedSlides);
            return;
        }

        const idSet = new Set(run.slideIds);
        const updatedSlides = activePresentation.slides.map(slide => (
            slide.type === 'hymn' && idSet.has(slide.id)
                ? { ...slide, audioVariant: targetVariant }
                : slide
        ));
        await updatePresentationSlides(activePresentationId, updatedSlides);
    }, [activePresentationId, activePresentation?.slides, updatePresentationSlides]);

    return {
        hymnVirtualScopes: resolvedRuns,
        handleSwitchHymnRunVariant,
    };
}
