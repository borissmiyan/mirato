// @harness-ignore: silent-catch-ui (non-blocking background/best-effort fallback logged to console)
import { db } from '@/core/db';
import { PresentationSliceCreator } from '../types';
import { ISlide, ICanvasSlide } from '@/core/types';
import { toast } from '@/core/utils/toast';
import i18n from '@/core/i18n';
import { cloneAudioScopesForPresentation, deleteAudioScopesForPresentation } from '../../services/presentationCloneService';

export const createNestedPresentationSlice: PresentationSliceCreator = (set, get) => ({
    nestedPresentationsCache: {},
    toggleSlideExpansion: async (slideId, presentationId) => {
        const {
            activePresentationId,
            activePresentation,
            nestedPresentationsCache,
            navigationParentSlideId,
            presentationStack,
        } = get();
        const targetPresId = presentationId || activePresentationId;
        if (!targetPresId) return;

        const targetPres = targetPresId === activePresentationId
            ? activePresentation
            : (nestedPresentationsCache[targetPresId] || await db.presentationFiles.get(targetPresId));
        if (!targetPres) return;

        const targetSlide = targetPres.slides.find(s => s.id === slideId);
        if (!targetSlide) return;
        const nextExpanded = !targetSlide.isExpanded;

        const newSlides = targetPres.slides.map(s =>
            s.id === slideId ? { ...s, isExpanded: nextExpanded } : s
        );

        // Optimistically update cache BEFORE debounced Dexie write so 2nd-level expansion renders in 0ms
        if (targetPresId !== activePresentationId) {
            const updatedPres = { ...targetPres, slides: newSlides, updatedAt: new Date() };
            set((state) => ({
                nestedPresentationsCache: {
                    ...state.nestedPresentationsCache,
                    [targetPresId]: updatedPres,
                },
            }));
        }

        // When collapsing a container whose child slide currently holds preview focus,
        // move focus back onto the collapsed container so TimelineSlideTrack does not force it open
        // via `needsExpandedState = Boolean(slide.isExpanded || isThisNavParent)`.
        if (!nextExpanded && targetPresId === activePresentationId) {
            const isFocusInsideCollapsing = navigationParentSlideId === slideId
                || (presentationStack || []).some(f => f.parentNestedSlideId === slideId);
            if (isFocusInsideCollapsing) {
                set({
                    presentationStack: [],
                    navigationParentSlideId: null,
                    navigationParentPresentationId: null,
                    selectedPresentationId: activePresentationId,
                    selectedPresentation: { ...targetPres, slides: newSlides },
                    previewSlideId: slideId,
                    selectedSlideIds: [slideId],
                });
            }
        }

        // Cascade-collapse cached 2nd-level nested slides inside this container when collapsing
        if (!nextExpanded) {
            const childPresId = targetSlide.type === 'normal'
                ? (targetSlide as ICanvasSlide).masterPresentationId
                : undefined;
            if (childPresId && nestedPresentationsCache[childPresId]?.slides?.some(s => s.isExpanded)) {
                const collapsedChildSlides = nestedPresentationsCache[childPresId].slides.map(s =>
                    s.isExpanded ? { ...s, isExpanded: false } : s
                );
                set((state) => ({
                    nestedPresentationsCache: {
                        ...state.nestedPresentationsCache,
                        [childPresId]: {
                            ...state.nestedPresentationsCache[childPresId],
                            slides: collapsedChildSlides,
                            updatedAt: new Date(),
                        },
                    },
                }));
            }
        }

        await get().updatePresentationSlides(targetPresId, newSlides);
    },

    detachNestedInstance: async (slideId) => {
        const { activePresentationId, activePresentation } = get();
        if (!activePresentationId || !activePresentation) return;

        const slideIndex = activePresentation.slides.findIndex(s => s.id === slideId);
        if (slideIndex === -1) return;

        const slide = activePresentation.slides[slideIndex];
        if (slide.type !== 'normal') return;
        if (!slide.linkedPresentationId && !slide.masterPresentationId) return;

        const newSlides = [...activePresentation.slides];
        newSlides[slideIndex] = {
            ...slide,
            localNestedPresentationId: slide.linkedPresentationId || slide.masterPresentationId,
            linkedPresentationId: undefined,
            masterPresentationId: undefined
        } as ICanvasSlide;

        await get().updatePresentationSlides(activePresentationId, newSlides);
    },

    addPresentationToTimeline: async (presentationId, index) => {
        const { activePresentationId, activePresentation, activeServiceId } = get();
        if (!activePresentationId || !activePresentation || !activeServiceId) return;

        // Prevent recursive nesting (adding current presentation to its own timeline)
        if (presentationId === activePresentationId) {
            toast.error(i18n.t('error_recursive_nesting', 'Cannot add a presentation to itself'));
            return;
        }

        const libraryPres = await db.presentationFiles.get(presentationId);
        if (!libraryPres) return;

        try {
            let masterPresentationId: string;
            let linkedPresentationId: string | undefined;

            // If this presentation already belongs to the current service, use it directly
            if (libraryPres.serviceId === activeServiceId) {
                masterPresentationId = presentationId;
                linkedPresentationId = undefined; // Already in service, no need to link for sync
            } else {
                // Otherwise create a snapshot to "import" it into this service
                const snapshotPresId = await get().createPresentation(`${libraryPres.name} (Snapshot)`, { serviceId: activeServiceId });
                
                const slideIdMap = new Map<string, string>();
                const processedSlides = libraryPres.slides.map((s, i) => {
                    const newSlideId = crypto.randomUUID();
                    slideIdMap.set(s.id, newSlideId);
                    return {
                        ...s,
                        id: newSlideId,
                        order: i
                    };
                });
                await get().updatePresentationSlides(snapshotPresId, processedSlides);
                await cloneAudioScopesForPresentation(presentationId, snapshotPresId, {
                    slideIdMap,
                    sourceSlides: libraryPres.slides,
                });
                
                masterPresentationId = snapshotPresId;
                linkedPresentationId = presentationId;
            }

            const newSlide: ICanvasSlide = {
                id: crypto.randomUUID(),
                type: 'normal',
                order: 0, 
                blockId: 'master-presentation',
                templateId: 'default',
                content: { variables: {} },
                masterPresentationId,
                linkedPresentationId,
                lastSyncedAt: libraryPres.updatedAt ? new Date(libraryPres.updatedAt).toISOString() : new Date().toISOString(),
                isExpanded: true
            };

            const updatedSlides = [...activePresentation.slides];
            const insertIdx = index !== undefined ? index : updatedSlides.length;
            updatedSlides.splice(insertIdx, 0, newSlide);

            const ordered = updatedSlides.map((s, i) => ({ ...s, order: i }));
            await get().updatePresentationSlides(activePresentationId, ordered);

            get().setSelectedSlideIds([newSlide.id]);
            get().setPreviewSlide(newSlide.id, activePresentationId);

            toast.success(i18n.t('presentation_added_to_timeline', 'Presentation added to timeline'));
        } catch (err) {
            console.error('[addPresentationToTimeline] ERROR', err);
        }
    },

    syncNestedPresentation: async (parentSlideId) => {
        const { activePresentationId, activePresentation } = get();
        if (!activePresentationId || !activePresentation) return;

        const parentSlide = activePresentation.slides.find(s => s.id === parentSlideId);
        if (!parentSlide || parentSlide.type !== 'normal' || !parentSlide.linkedPresentationId || !parentSlide.masterPresentationId) return;

        const libraryPres = await db.presentationFiles.get(parentSlide.linkedPresentationId);
        if (!libraryPres) {
            toast.error(i18n.t('library_presentation_not_found', 'Library presentation not found'));
            return;
        }

        const slideIdMap = new Map<string, string>();
        const processedSlides = libraryPres.slides.map((s, i) => {
            const newSlideId = crypto.randomUUID();
            slideIdMap.set(s.id, newSlideId);
            return {
                ...s,
                id: newSlideId,
                order: i
            };
        });
        await get().updatePresentationSlides(parentSlide.masterPresentationId, processedSlides);
        await deleteAudioScopesForPresentation(parentSlide.masterPresentationId);
        await cloneAudioScopesForPresentation(parentSlide.linkedPresentationId, parentSlide.masterPresentationId, {
            slideIdMap,
            sourceSlides: libraryPres.slides,
        });

        const updatedSlides = activePresentation.slides.map(s => {
            if (s.id === parentSlideId) {
                return {
                    ...s,
                    lastSyncedAt: libraryPres.updatedAt.toISOString()
                };
            }
            return s;
        });

        await get().updatePresentationSlides(activePresentationId, updatedSlides);
        toast.success(i18n.t('nested_presentation_synced', 'Nested presentation synced'));
    },

    saveNestedChanges: async (options) => {
        const { syncBack } = options;
    },
    
    setCachedNestedPresentation: (id, presentation) => {
        set((state) => {
            const nextCache = {
                ...state.nestedPresentationsCache,
                [id]: presentation,
            };
            const keys = Object.keys(nextCache);
            const MAX_CACHED_PRESENTATIONS = 30;
            if (keys.length > MAX_CACHED_PRESENTATIONS) {
                const pinned = new Set<string>([
                    id,
                    ...(state.liveRootPresentationId ? [state.liveRootPresentationId] : []),
                    ...(state.liveNavigationParentSlideId ? [state.liveNavigationParentSlideId] : []),
                    ...(state.activePresentationId ? [state.activePresentationId] : []),
                    ...(state.selectedPresentationId ? [state.selectedPresentationId] : []),
                ]);
                let toEvict = keys.length - MAX_CACHED_PRESENTATIONS;
                for (const key of keys) {
                    if (toEvict <= 0) break;
                    if (!pinned.has(key)) {
                        delete nextCache[key];
                        toEvict--;
                    }
                }
            }
            return { nestedPresentationsCache: nextCache };
        });
    },
});
