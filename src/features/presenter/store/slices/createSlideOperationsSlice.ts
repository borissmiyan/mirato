// @harness-ignore: silent-catch-ui (non-blocking background/best-effort fallback logged to console)
import { db } from '@/core/db';
import { isBuiltInHymnPresentation } from '@/features/hymns/services/hymnReadOnlyGuard';
import { PresentationSliceCreator, PresentationState } from '../types';
import type { ISlide, IPresentationFile } from '@/core/types';
import { performDuplicateSlide, performDuplicateSlides } from './slideDuplicationHelpers';
import { performCopySlides, performPasteSlides } from './slideClipboardHelpers';
import { performAddHymnToActivePresentation } from './hymnAddOperation';
import { performDetachHymnSlide, performUpdateHymnSlideTheme } from './hymnDetachOperations';

interface PendingUpdateBatch {
    timeout: NodeJS.Timeout;
    slides: ISlide[];
    date: Date;
    deferreds: Array<{ resolve: () => void; reject: (err: unknown) => void }>;
}

const pendingDbUpdates = new Map<string, PendingUpdateBatch>();
let flushListenersBound = false;

export async function flushPendingDbUpdates(presentationId?: string): Promise<void> {
    const targetIds = presentationId
        ? (pendingDbUpdates.has(presentationId) ? [presentationId] : [])
        : Array.from(pendingDbUpdates.keys());

    if (targetIds.length === 0) return;

    await Promise.all(targetIds.map(async (id) => {
        const batch = pendingDbUpdates.get(id);
        if (!batch) return;
        clearTimeout(batch.timeout);
        pendingDbUpdates.delete(id);
        try {
            await db.presentationFiles.update(id, {
                slides: batch.slides,
                updatedAt: batch.date
            });
            batch.deferreds.forEach(d => d.resolve());
        } catch (err) {
            console.error('[SlideOperations] Flush save failed:', err);
            batch.deferreds.forEach(d => d.reject(err));
        }
    }));
}

function ensureFlushListeners() {
    if (flushListenersBound || typeof window === 'undefined') return;
    flushListenersBound = true;
    const triggerFlush = () => {
        void flushPendingDbUpdates().catch((err) => {
            console.error('[SlideOperations] Lifecycle flush failed:', err);
        });
    };
    window.addEventListener('beforeunload', triggerFlush);
    window.addEventListener('pagehide', triggerFlush);
    if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'hidden') triggerFlush();
        });
    }
}

async function debouncedDbUpdate(presentationId: string, slides: ISlide[], date: Date): Promise<void> {
    const isTest = import.meta.env?.MODE === 'test';
    if (isTest) {
        await db.presentationFiles.update(presentationId, { slides, updatedAt: date });
        return;
    }

    ensureFlushListeners();

    return new Promise<void>((resolve, reject) => {
        const existing = pendingDbUpdates.get(presentationId);
        const deferreds = existing ? existing.deferreds : [];
        deferreds.push({ resolve, reject });

        if (existing) {
            clearTimeout(existing.timeout);
        }

        const timeout = setTimeout(async () => {
            const batch = pendingDbUpdates.get(presentationId);
            pendingDbUpdates.delete(presentationId);
            const currentDeferreds = batch ? batch.deferreds : deferreds;

            try {
                await db.presentationFiles.update(presentationId, {
                    slides: batch ? batch.slides : slides,
                    updatedAt: batch ? batch.date : date
                });
                currentDeferreds.forEach(d => d.resolve());
            } catch (err) {
                console.error('[SlideOperations] Debounced save failed:', err);
                currentDeferreds.forEach(d => d.reject(err));
            }
        }, 300);

        pendingDbUpdates.set(presentationId, { timeout, slides, date, deferreds });
    });
}

export const resolveLatestPresentation = async (
    get: () => PresentationState,
    presentationId: string
): Promise<IPresentationFile | undefined> => {
    const state = get();
    if (state.activePresentation?.id === presentationId && Array.isArray(state.activePresentation.slides)) {
        return state.activePresentation;
    }
    if (state.selectedPresentation?.id === presentationId && Array.isArray(state.selectedPresentation.slides)) {
        return state.selectedPresentation;
    }
    const cached = state.nestedPresentationsCache?.[presentationId];
    if (cached && Array.isArray(cached.slides)) {
        return cached;
    }
    return await db.presentationFiles.get(presentationId);
};

export const createSlideOperationsSlice: PresentationSliceCreator = (set, get) => ({
    updatePresentationSlides: async (presentationId, slides) => {
        if (await isBuiltInHymnPresentation(presentationId)) return;
        const now = new Date();
        const { activePresentationId, activePresentation, selectedPresentationId, selectedPresentation, nestedPresentationsCache } = get();
        const updates: Partial<PresentationState> = {};

        if (activePresentationId === presentationId) {
            const basePres = activePresentation || { id: presentationId, name: '', slides: [], updatedAt: now, createdAt: now, type: 'presentation' } as IPresentationFile;
            updates.activePresentation = { ...basePres, slides, updatedAt: now };
        }

        if (selectedPresentationId === presentationId) {
            const basePres = selectedPresentation || { id: presentationId, name: '', slides: [], updatedAt: now, createdAt: now, type: 'presentation' } as IPresentationFile;
            updates.selectedPresentation = { ...basePres, slides, updatedAt: now };
        }

        if (nestedPresentationsCache && nestedPresentationsCache[presentationId]) {
            updates.nestedPresentationsCache = {
                ...nestedPresentationsCache,
                [presentationId]: {
                    ...nestedPresentationsCache[presentationId],
                    slides,
                    updatedAt: now,
                },
            };
        }

        if (Object.keys(updates).length > 0) {
            set(updates);
        }

        // Live projector sync is handled exclusively by useTimelineLiveSync (staged updates via "Update Live")
        await debouncedDbUpdate(presentationId, slides, now);
    },

    duplicateSlide: async (presentationId, slideId) => {
        if (await isBuiltInHymnPresentation(presentationId)) return;
        await performDuplicateSlide(get, set, presentationId, slideId);
    },

    duplicateSlides: async (presentationId, slideIds) => {
        if (await isBuiltInHymnPresentation(presentationId)) return;
        await performDuplicateSlides(get, set, presentationId, slideIds);
    },

    moveSlide: async (presentationId, slideId, direction) => {
        if (await isBuiltInHymnPresentation(presentationId)) return;
        const pres = await resolveLatestPresentation(get, presentationId);
        if (!pres) return;

        const idx = pres.slides.findIndex(s => s.id === slideId);
        if (idx === -1) return;

        await get().takeSnapshot(presentationId);

        const newSlides = [...pres.slides];
        const [moved] = newSlides.splice(idx, 1);

        if (direction === 'back') {
            if (idx === 0) return;
            newSlides.splice(idx - 1, 0, moved);
        } else if (direction === 'forth') {
            if (idx === pres.slides.length - 1) return;
            newSlides.splice(idx + 1, 0, moved);
        } else if (direction === 'start') {
            newSlides.unshift(moved);
        } else if (direction === 'end') {
            newSlides.push(moved);
        }

        const ordered = newSlides.map((s, i) => ({ ...s, order: i }));
        await get().updatePresentationSlides(presentationId, ordered);
    },

    moveSlides: async (presentationId, slideIds, direction) => {
        if (await isBuiltInHymnPresentation(presentationId)) return;
        const pres = await resolveLatestPresentation(get, presentationId);
        if (!pres || slideIds.length === 0) return;

        const sortedSelected = pres.slides.filter(s => slideIds.includes(s.id));
        if (sortedSelected.length === 0) return;

        const indices = sortedSelected.map(s => pres.slides.findIndex(slide => slide.id === s.id));

        await get().takeSnapshot(presentationId);
        const newSlides = [...pres.slides];

        if (direction === 'start') {
            const remaining = newSlides.filter(s => !slideIds.includes(s.id));
            const ordered = [...sortedSelected, ...remaining].map((s, i) => ({ ...s, order: i }));
            await get().updatePresentationSlides(presentationId, ordered);
        } else if (direction === 'end') {
            const remaining = newSlides.filter(s => !slideIds.includes(s.id));
            const ordered = [...remaining, ...sortedSelected].map((s, i) => ({ ...s, order: i }));
            await get().updatePresentationSlides(presentationId, ordered);
        } else if (direction === 'back') {
            if (indices[0] === 0) return;
            for (let i = 0; i < indices.length; i++) {
                const idx = indices[i];
                const temp = newSlides[idx];
                newSlides[idx] = newSlides[idx - 1];
                newSlides[idx - 1] = temp;
            }
            const ordered = newSlides.map((s, i) => ({ ...s, order: i }));
            await get().updatePresentationSlides(presentationId, ordered);
        } else if (direction === 'forth') {
            if (indices[indices.length - 1] === pres.slides.length - 1) return;
            for (let i = indices.length - 1; i >= 0; i--) {
                const idx = indices[i];
                const temp = newSlides[idx];
                newSlides[idx] = newSlides[idx + 1];
                newSlides[idx + 1] = temp;
            }
            const ordered = newSlides.map((s, i) => ({ ...s, order: i }));
            await get().updatePresentationSlides(presentationId, ordered);
        }
    },

    removeSlide: async (presentationId, slideId) => {
        if (await isBuiltInHymnPresentation(presentationId)) return;
        const pres = await resolveLatestPresentation(get, presentationId);
        if (!pres) return;

        await get().takeSnapshot(presentationId);

        const removedIdx = pres.slides.findIndex(s => s.id === slideId);
        const removedSlide = removedIdx !== -1 ? pres.slides[removedIdx] : undefined;
        const newSlides = pres.slides.filter(s => s.id !== slideId).map((s, i) => ({ ...s, order: i }));
        await get().updatePresentationSlides(presentationId, newSlides);

        const {
            previewSlideId,
            liveSlideId,
            activePresentationId,
            activePresentation,
            navigationParentSlideId,
            liveNavigationParentSlideId,
            presentationStack,
            nestedPresentationsCache,
        } = get();

        // Purge removed container's themed/nested cache entries so stale materialized hymns never leak
        const removedMasterId = removedSlide?.type === 'normal'
            ? (removedSlide as { masterPresentationId?: string }).masterPresentationId
            : undefined;
        if (nestedPresentationsCache && (nestedPresentationsCache[slideId] || (removedMasterId && nestedPresentationsCache[removedMasterId]))) {
            const nextCache = { ...nestedPresentationsCache };
            delete nextCache[slideId];
            if (removedMasterId) delete nextCache[removedMasterId];
            set({ nestedPresentationsCache: nextCache });
        }

        const isPreviewInsideRemoved = previewSlideId === slideId
            || navigationParentSlideId === slideId
            || (presentationStack || []).some(f => f.parentNestedSlideId === slideId);

        if (isPreviewInsideRemoved) {
            const nextPreviewId = newSlides.length === 0
                ? null
                : newSlides[removedIdx > 0 ? Math.min(removedIdx - 1, newSlides.length - 1) : 0].id;
            const isNested = presentationId !== activePresentationId;
            if (!isNested) {
                set({
                    presentationStack: [],
                    navigationParentSlideId: null,
                    navigationParentPresentationId: null,
                    selectedPresentationId: activePresentationId,
                    selectedPresentation: activePresentation,
                });
            }
            get().setPreviewSlide(
                nextPreviewId,
                isNested ? presentationId : (activePresentationId || undefined),
                isNested ? (activePresentationId || undefined) : undefined,
                isNested ? navigationParentSlideId : null,
                isNested ? get().navigationParentPresentationId : null,
                !isNested
            );
        }
        if (liveSlideId === slideId || liveNavigationParentSlideId === slideId) {
            get().setLiveSlide(null);
        }
    },

    removeSlides: async (presentationId, slideIds) => {
        if (await isBuiltInHymnPresentation(presentationId)) return;
        const pres = await resolveLatestPresentation(get, presentationId);
        if (!pres) return;

        await get().takeSnapshot(presentationId);

        const removeSet = new Set(slideIds);
        const firstRemovedIdx = pres.slides.findIndex(s => removeSet.has(s.id));
        const removedSlides = pres.slides.filter(s => removeSet.has(s.id));
        const newSlides = pres.slides
            .filter(s => !removeSet.has(s.id))
            .map((s, i) => ({ ...s, order: i }));

        await get().updatePresentationSlides(presentationId, newSlides);

        const {
            previewSlideId,
            liveSlideId,
            activePresentationId,
            activePresentation,
            navigationParentSlideId,
            liveNavigationParentSlideId,
            presentationStack,
            nestedPresentationsCache,
        } = get();

        if (nestedPresentationsCache) {
            let cacheDirty = false;
            const nextCache = { ...nestedPresentationsCache };
            for (const rs of removedSlides) {
                if (nextCache[rs.id]) {
                    delete nextCache[rs.id];
                    cacheDirty = true;
                }
                const mid = rs.type === 'normal' ? (rs as { masterPresentationId?: string }).masterPresentationId : undefined;
                if (mid && nextCache[mid]) {
                    delete nextCache[mid];
                    cacheDirty = true;
                }
            }
            if (cacheDirty) set({ nestedPresentationsCache: nextCache });
        }

        const isPreviewInsideRemoved = Boolean(
            (previewSlideId && removeSet.has(previewSlideId))
            || (navigationParentSlideId && removeSet.has(navigationParentSlideId))
            || (presentationStack || []).some(f => removeSet.has(f.parentNestedSlideId))
        );

        if (isPreviewInsideRemoved) {
            const nextPreviewId = newSlides.length === 0
                ? null
                : newSlides[firstRemovedIdx > 0 ? Math.min(firstRemovedIdx - 1, newSlides.length - 1) : 0].id;
            const isNested = presentationId !== activePresentationId;
            if (!isNested) {
                set({
                    presentationStack: [],
                    navigationParentSlideId: null,
                    navigationParentPresentationId: null,
                    selectedPresentationId: activePresentationId,
                    selectedPresentation: activePresentation,
                });
            }
            get().setPreviewSlide(
                nextPreviewId,
                isNested ? presentationId : (activePresentationId || undefined),
                isNested ? (activePresentationId || undefined) : undefined,
                isNested ? navigationParentSlideId : null,
                isNested ? get().navigationParentPresentationId : null,
                !isNested
            );
        }
        if ((liveSlideId && removeSet.has(liveSlideId)) || (liveNavigationParentSlideId && removeSet.has(liveNavigationParentSlideId))) {
            get().setLiveSlide(null);
        }
        set({ selectedSlideIds: [] });
    },

    copySlides: (presentationId, slideIds, isCut) => {
        performCopySlides(set, presentationId, slideIds, isCut);
    },

    pasteSlides: async (presentationId, targetIndex) => {
        await performPasteSlides(get, set, presentationId, targetIndex);
    },

    addHymnToActivePresentation: async (hymnPresentationId, themeId = 'default', index, options) => {
        await performAddHymnToActivePresentation(get, set, hymnPresentationId, themeId, index, options);
    },

    detachHymnSlide: async (presentationId, slideId, skipAudioConfirmation = false) => {
        return await performDetachHymnSlide(get, set, presentationId, slideId, skipAudioConfirmation);
    },

    updateHymnSlideTheme: async (presentationId, slideId, newThemeId) => {
        await performUpdateHymnSlideTheme(get, set, presentationId, slideId, newThemeId);
    },
});
