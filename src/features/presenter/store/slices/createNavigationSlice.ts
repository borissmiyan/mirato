import { db } from '@/core/db';
import { PresentationSliceCreator } from '../types';
import { IPresentationSummary, IPresentationFile, INestedSlide, ICanvasSlide } from '@/core/types';
import { materializeHymnPresentation, resolveHymnThemeFromList } from '@/features/hymns/services/hymnThemeMaterializer';
import { buildAncestorStack, performNavigateNext, performNavigatePrev } from './navigationTraversal';
import { migratePresentationAudioScopes } from './navigationMigration';
import { handleToggleSlideSelection } from './navigationSelection';

function loadPersistedMediaBins(): Array<{ id: string; name: string; mediaIds: string[] }> {
    try {
        if (typeof localStorage === 'undefined') return [];
        const raw = localStorage.getItem('mirato-grace-lib-media-bins');
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

export const createNavigationSlice: PresentationSliceCreator = (set, get) => {
    let serviceNavigationSeq = 0;
    let presNavigationSeq = 0;
    let previewSeq = 0;

    return {
    activeServiceId: null,
    activePresentationId: null,
    selectedPresentationId: null,
    previewSlideId: null,
    liveSlideId: null,
    rootPresentationId: null,
    liveRootPresentationId: null,
    activeBlockId: null,
    selectedAudioScopeId: null,
    graceLibSection: null,
    graceLibMediaBins: loadPersistedMediaBins(),
    templateNavPath: [{ id: 'root', type: 'root', name: 'Templates' }],
    presentationBinNavPath: [],
    selectedSlideIds: [],
    clipboard: null,
    presentationStack: [],

    activeService: null,
    activePresentation: null,
    selectedPresentation: null,
    cachedPresentation: null,
    nestedPresentationsCache: {},
    recents: [],
    navigationParentSlideId: null,
    navigationParentPresentationId: null,
    liveNavigationParentSlideId: null,
    liveNavigationParentPresentationId: null,
    navigationDirection: 'forward',

    setActiveService: async (id, preferredPresentationId) => {
        const reqId = ++serviceNavigationSeq;
        if (!id) {
            set({ activeServiceId: null, activeService: null, activePresentationId: null, activePresentation: null });
            return;
        }

        const service = await db.serviceFiles.get(id);
        if (reqId !== serviceNavigationSeq) return;
        if (!service) {
            set({ activeServiceId: null, activeService: null });
            return;
        }

        const now = new Date();
        await db.serviceFiles.update(id, { lastOpened: now });
        if (reqId !== serviceNavigationSeq) return;
        set({ activeServiceId: id, activeService: { ...service, lastOpened: now } });

        const isPreferredInService = Boolean(
            preferredPresentationId && (
                preferredPresentationId === service.masterPresentationId ||
                service.presentationIds?.includes(preferredPresentationId)
            )
        );
        const targetPresId = isPreferredInService ? preferredPresentationId! : service.masterPresentationId;
        await get().setActivePresentation(targetPresId);
        if (reqId !== serviceNavigationSeq) return;
        await get().loadRecents();
    },

    setActivePresentation: async (id) => {
        const { activePresentationId, activePresentation, activeServiceId } = get();
        if (id === activePresentationId && activePresentation) return;

        const reqId = ++presNavigationSeq;
        ++previewSeq;

        if (activePresentation) {
            set((s) => ({
                cachedPresentation: activePresentation,
                ...(s.liveSlideId ? {
                    nestedPresentationsCache: {
                        ...s.nestedPresentationsCache,
                        [activePresentation.id]: activePresentation,
                    },
                } : {}),
            }));
        }

        if (!id) {
            set({
                activePresentationId: null,
                activePresentation: null,
                previewSlideId: null,
                selectedSlideIds: []
            });
            return;
        }

        const pres = await db.presentationFiles.get(id);
        if (reqId !== presNavigationSeq) return;
        if (pres) {
            const now = new Date();
            const isHymnItem = Boolean(pres.hymnalId || pres.metadata?.isHymnLibraryItem);
            if (!isHymnItem) {
                await db.presentationFiles.update(id, { lastOpened: now });
                if (reqId !== presNavigationSeq) return;
            }
            await migratePresentationAudioScopes(id, pres);
            if (reqId !== presNavigationSeq) return;

            // If opening a library hymn directly in Hymns mode, materialize it with the active hymn theme
            let resolvedPres = { ...pres, lastOpened: now };
            if (isHymnItem) {
                let storedThemeId = 'default';
                try {
                    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('mirato-active-hymn-theme') : null;
                    if (raw) storedThemeId = JSON.parse(raw);
                } catch { /* ignore */ }
                if (storedThemeId && storedThemeId !== 'source') {
                    const dbThemes = typeof db.hymnThemes?.toArray === 'function' ? await db.hymnThemes.toArray() : [];
                    if (reqId !== presNavigationSeq) return;
                    const { BUILT_IN_HYMN_THEMES } = await import('@/features/hymns/services/hymnThemeConstants');
                    if (reqId !== presNavigationSeq) return;
                    const themes = dbThemes.length > 0 ? dbThemes : BUILT_IN_HYMN_THEMES;
                    const theme = resolveHymnThemeFromList(storedThemeId, themes);
                    resolvedPres = { ...materializeHymnPresentation(pres, theme), lastOpened: now };
                }
            }

            const firstSlideId = resolvedPres.slides.length > 0 ? resolvedPres.slides[0].id : null;
            let serviceUpdate = {};
            if (resolvedPres.serviceId) {
                if (resolvedPres.serviceId !== activeServiceId) {
                    const service = await db.serviceFiles.get(resolvedPres.serviceId);
                    if (reqId !== presNavigationSeq) return;
                    if (service) {
                        serviceUpdate = {
                            activeServiceId: resolvedPres.serviceId,
                            activeService: { ...service, lastOpened: now }
                        };
                    }
                }
            } else if (!isHymnItem) {
                // Keep active service if this presentation is referenced by it (master or presentationIds)
                const currentService = get().activeService || (activeServiceId ? await db.serviceFiles.get(activeServiceId) : null);
                if (reqId !== presNavigationSeq) return;
                const belongsToActiveService = Boolean(
                    currentService && (
                        currentService.masterPresentationId === id ||
                        currentService.presentationIds?.includes(id)
                    )
                );
                if (!belongsToActiveService) {
                    serviceUpdate = { activeServiceId: null, activeService: null };
                } else if (currentService && !get().activeService) {
                    serviceUpdate = { activeService: currentService };
                }
            }

            if (reqId !== presNavigationSeq) return;
            set({
                ...serviceUpdate,
                activePresentationId: id,
                rootPresentationId: id,
                selectedPresentationId: id,
                activePresentation: resolvedPres,
                selectedPresentation: resolvedPres,
                previewSlideId: firstSlideId,
                selectedSlideIds: firstSlideId ? [firstSlideId] : [],
                presentationStack: [],
                navigationParentSlideId: null,
                navigationParentPresentationId: null,
            });

            await get().loadRecents();
        } else {
            // Persisted presentation no longer exists in DB — clear stale ID so ghost UI never lingers
            set({
                activePresentationId: null,
                activePresentation: null,
                selectedPresentationId: null,
                selectedPresentation: null,
                previewSlideId: null,
                selectedSlideIds: [],
            });
        }
    },

    setPreviewSlide: async (id, presentationId, rootPresentationId, navigationParentSlideId, navigationParentPresentationId, preventAutoEnter) => {
        const reqId = ++previewSeq;
        const { activePresentationId: currentRootId } = get();
        const targetPresId = presentationId || currentRootId;

        if (rootPresentationId !== undefined || navigationParentSlideId !== undefined || navigationParentPresentationId !== undefined) {
            set({
                rootPresentationId: rootPresentationId ?? get().rootPresentationId,
                navigationParentSlideId: navigationParentSlideId ?? get().navigationParentSlideId,
                navigationParentPresentationId: navigationParentPresentationId ?? get().navigationParentPresentationId
            });
        }

        const { activePresentationId, activePresentation, selectedPresentationId, selectedPresentation, presentationStack, nestedPresentationsCache } = get();
        const effectiveParentSlideId = navigationParentSlideId !== undefined ? navigationParentSlideId : get().navigationParentSlideId;
        const perSlideCachedPres = (effectiveParentSlideId && targetPresId !== activePresentationId)
            ? nestedPresentationsCache[effectiveParentSlideId]
            : null;
        let currentPres = (targetPresId === activePresentationId && activePresentation)
            ? activePresentation
            : (perSlideCachedPres && perSlideCachedPres.id === targetPresId)
                ? perSlideCachedPres
                : (targetPresId === selectedPresentationId && selectedPresentation)
                    ? selectedPresentation
                    : (targetPresId && nestedPresentationsCache[targetPresId])
                        ? nestedPresentationsCache[targetPresId]
                        : null;

        if (!currentPres && targetPresId) {
            currentPres = (await db.presentationFiles.get(targetPresId)) || null;
            if (reqId !== previewSeq) return;
        }

        if (!preventAutoEnter && currentPres && id) {
            let walkPres = currentPres;
            let walkSlideId = id;
            let walkStack = currentPres.id === activePresentationId ? [] : [...presentationStack];
            const visited = new Set<string>([walkPres.id]);
            const cacheUpdates: Record<string, IPresentationFile> = {};
            let enteredAny = false;
            let lastParentSlideId: string | null = null;
            let lastParentPresId: string | null = null;

            for (let depth = 0; depth < 6; depth++) {
                const slide = walkPres.slides.find(s => s.id === walkSlideId);
                const nestedSlide = slide as Partial<INestedSlide> | undefined;
                if (!slide || (slide.type !== 'nested' && !nestedSlide?.masterPresentationId)) break;
                const childId = nestedSlide?.presentationId || nestedSlide?.masterPresentationId;
                if (!childId || visited.has(childId)) break;

                const rawNestedPres = get().nestedPresentationsCache[walkSlideId]
                    || await db.presentationFiles.get(childId);
                if (reqId !== previewSeq) return;
                if (!rawNestedPres || rawNestedPres.slides.length === 0) break;

                let nestedPres = rawNestedPres;
                if (!get().nestedPresentationsCache[walkSlideId] && (rawNestedPres.hymnalId || rawNestedPres.metadata?.isHymnLibraryItem)) {
                    const themeId = slide.type === 'normal'
                        ? String((slide as ICanvasSlide).content?.variables?.hymnThemeId || 'default')
                        : 'default';
                    const themes = typeof db.hymnThemes?.toArray === 'function' ? await db.hymnThemes.toArray() : [];
                    if (reqId !== previewSeq) return;
                    nestedPres = materializeHymnPresentation(rawNestedPres, resolveHymnThemeFromList(themeId, themes));
                }

                visited.add(nestedPres.id);
                cacheUpdates[walkSlideId] = nestedPres;
                cacheUpdates[nestedPres.id] = nestedPres;
                walkStack = [...walkStack, { presentationId: walkPres.id, parentNestedSlideId: walkSlideId }];
                lastParentSlideId = walkSlideId;
                lastParentPresId = walkPres.id;
                walkPres = nestedPres;
                walkSlideId = nestedPres.slides[0].id;
                enteredAny = true;
            }

            if (enteredAny) {
                if (reqId !== previewSeq) return;
                set((state) => ({
                    presentationStack: walkStack,
                    nestedPresentationsCache: { ...state.nestedPresentationsCache, ...cacheUpdates },
                    previewSlideId: walkSlideId,
                    selectedSlideIds: [walkSlideId],
                    selectedPresentationId: walkPres.id,
                    selectedPresentation: walkPres,
                    navigationParentSlideId: lastParentSlideId,
                    navigationParentPresentationId: lastParentPresId,
                    navigationDirection: 'forward',
                }));
                return;
            }
        }

        // Keep presentationStack strictly synchronized with direct timeline clicks:
        // - Root slide selection clears any stale stack & parent fields.
        // - Direct click into a nested slide (any depth) reconstructs the full ancestor stack.
        let stackSyncUpdate: Partial<ReturnType<typeof get>> = {};
        if (targetPresId === activePresentationId) {
            stackSyncUpdate = {
                presentationStack: [],
                navigationParentSlideId: null,
                navigationParentPresentationId: null,
            };
        } else if (navigationParentSlideId && activePresentationId) {
            const fullStack = buildAncestorStack(activePresentation, nestedPresentationsCache, navigationParentSlideId);
            const immediateParentPresId = fullStack.length > 0
                ? fullStack[fullStack.length - 1].presentationId
                : (navigationParentPresentationId || activePresentationId);
            stackSyncUpdate = {
                presentationStack: fullStack,
                navigationParentSlideId,
                navigationParentPresentationId: immediateParentPresId,
            };
        }

        set({
            previewSlideId: id,
            selectedSlideIds: id ? [id] : [],
            selectedPresentationId: targetPresId,
            ...(currentPres && currentPres !== selectedPresentation ? { selectedPresentation: currentPres } : {}),
            ...stackSyncUpdate,
            navigationDirection: 'forward'
        });

        if (targetPresId && targetPresId !== selectedPresentationId) {
            const pres = currentPres || await db.presentationFiles.get(targetPresId);
            if (reqId !== previewSeq) return;
            if (pres) {
                set({
                    previewSlideId: id,
                    selectedSlideIds: id ? [id] : [],
                    selectedPresentationId: targetPresId,
                    selectedPresentation: pres,
                    ...stackSyncUpdate,
                    navigationDirection: 'forward'
                });
            }
        }
    },

    setLiveSlide: (id, presentationId, rootPresentationId, navigationParentSlideId, navigationParentPresentationId) => set((state) => {
        if (id === null) {
            return {
                liveSlideId: null,
                liveRootPresentationId: null,
                liveNavigationParentSlideId: null,
                liveNavigationParentPresentationId: null,
            };
        }
        const isRootOnlyCall = navigationParentSlideId === undefined
            && presentationId === undefined
            && rootPresentationId === undefined
            && state.selectedPresentationId === state.activePresentationId
            && !state.navigationParentSlideId;
        const nextParentSlideId = navigationParentSlideId !== undefined
            ? navigationParentSlideId
            : (isRootOnlyCall ? null : state.liveNavigationParentSlideId);
        const nextParentPresId = !nextParentSlideId
            ? null
            : (navigationParentPresentationId !== undefined
                ? navigationParentPresentationId
                : state.liveNavigationParentPresentationId);
        // Root presentation is always the top-level presentation, never an intermediate or leaf nested presentationId
        const nextRootPresId = rootPresentationId !== undefined
            ? rootPresentationId
            : (nextParentSlideId
                ? (state.activePresentationId ?? state.liveRootPresentationId ?? nextParentPresId)
                : (presentationId ?? state.activePresentationId ?? state.liveRootPresentationId));
        return {
            liveSlideId: id,
            liveRootPresentationId: nextRootPresId,
            liveNavigationParentSlideId: nextParentSlideId,
            liveNavigationParentPresentationId: nextParentPresId,
        };
    }),

    syncPreviewToLive: () => {
        const {
            liveSlideId,
            liveRootPresentationId,
            liveNavigationParentSlideId,
            activePresentationId,
            activePresentation,
            nestedPresentationsCache,
        } = get();
        if (!liveSlideId) return;

        if (liveRootPresentationId && liveRootPresentationId !== activePresentationId) {
            const cachedLivePres = nestedPresentationsCache[liveRootPresentationId];
            if (cachedLivePres) {
                const selectedPres = (liveNavigationParentSlideId && nestedPresentationsCache[liveNavigationParentSlideId])
                    || cachedLivePres;
                set({
                    activePresentationId: cachedLivePres.id,
                    rootPresentationId: cachedLivePres.id,
                    selectedPresentationId: selectedPres.id,
                    activePresentation: cachedLivePres,
                    selectedPresentation: selectedPres,
                    previewSlideId: liveSlideId,
                    selectedSlideIds: [liveSlideId],
                    navigationParentSlideId: liveNavigationParentSlideId,
                    presentationStack: buildAncestorStack(cachedLivePres, nestedPresentationsCache, liveNavigationParentSlideId),
                });
                return;
            }
            void db.presentationFiles.get(liveRootPresentationId).then((dbPres) => {
                if (!dbPres) return;
                const freshCache = get().nestedPresentationsCache;
                const selectedPres = (liveNavigationParentSlideId && freshCache[liveNavigationParentSlideId])
                    || dbPres;
                set({
                    activePresentationId: dbPres.id,
                    rootPresentationId: dbPres.id,
                    selectedPresentationId: selectedPres.id,
                    activePresentation: dbPres,
                    selectedPresentation: selectedPres,
                    previewSlideId: liveSlideId,
                    selectedSlideIds: [liveSlideId],
                    navigationParentSlideId: liveNavigationParentSlideId,
                    presentationStack: buildAncestorStack(dbPres, freshCache, liveNavigationParentSlideId),
                });
            });
            return;
        }

        const selectedPres = (liveNavigationParentSlideId && nestedPresentationsCache[liveNavigationParentSlideId])
            || activePresentation;
        set({
            previewSlideId: liveSlideId,
            selectedSlideIds: [liveSlideId],
            selectedPresentationId: selectedPres?.id || activePresentationId,
            selectedPresentation: selectedPres,
            navigationParentSlideId: liveNavigationParentSlideId,
            ...(activePresentation
                ? { presentationStack: buildAncestorStack(activePresentation, nestedPresentationsCache, liveNavigationParentSlideId) }
                : {}),
        });
    },

    loadRecents: async () => {
        const presentations = await db.presentationFiles.orderBy('lastOpened').reverse().limit(10).toArray();
        const services = await db.serviceFiles.orderBy('lastOpened').reverse().limit(10).toArray();

        const summaries: IPresentationSummary[] = [
            ...presentations.map(p => ({
                id: p.id,
                name: p.name,
                lastOpened: p.lastOpened || p.updatedAt,
                type: 'presentation' as const
            })),
            ...services.map(s => ({
                id: s.id,
                name: s.name,
                lastOpened: s.lastOpened || s.updatedAt,
                type: 'service' as const
            }))
        ].sort((a, b) => new Date(b.lastOpened).getTime() - new Date(a.lastOpened).getTime()).slice(0, 10);

        set({ recents: summaries });
    },

    navigateNext: async (detached = false, preferLiveAnchor = false) => {
        await performNavigateNext(get, set, detached, preferLiveAnchor);
    },
    navigatePrev: async (detached = false, preferLiveAnchor = false) => {
        await performNavigatePrev(get, set, detached, preferLiveAnchor);
    },

    setActiveBlockId: (id) => set({ activeBlockId: id, graceLibSection: id ? 'templates' : get().graceLibSection }),
    setGraceLibSection: (section) => set({ graceLibSection: section, activeBlockId: section === 'templates' ? get().activeBlockId : null, templateNavPath: section === 'templates' ? [{ id: 'root', type: 'root', name: 'Templates' }] : [] }),
    setSelectedSlideIds: (ids) => set({ selectedSlideIds: ids }),
    toggleSlideSelection: (id, multi, range, deselect, slidesList) => {
        handleToggleSlideSelection(get, set, id, multi, range, deselect, slidesList);
    },
    clearSelection: () => set({ selectedSlideIds: [], previewSlideId: null }),
    };
};
