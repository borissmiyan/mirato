import { db } from '@/core/db';
import { IAudioScope, ICanvasItem, ICanvasSlide, IPresentationFile, ISlide } from '@/core/types';

export interface CloneAudioScopesOptions {
    /** Map of source slideId -> cloned slideId when slide IDs were regenerated */
    slideIdMap?: Map<string, string>;
    /** Ordered slides of the source presentation (enables overlap clamping on partial slide imports) */
    sourceSlides?: ISlide[];
    /** Subset of source slide IDs that were selected/copied */
    selectedSourceSlideIds?: Set<string>;
}

export interface ClonePresentationOptions {
    /** Regenerate all slide IDs (and nested canvas item IDs) and remap audioScopes accordingly */
    regenerateSlideIds?: boolean;
    /** Optional subset of slide IDs to copy; when omitted, all slides are copied */
    slideFilterIds?: string[];
}

export interface ClonePresentationResult {
    id: string;
    presentation: IPresentationFile;
    slideIdMap: Map<string, string>;
    copiedScopesCount: number;
}

/**
 * Collects all unique audioScopes belonging to a presentation from both the
 * relational `db.audioScopes` table and any legacy embedded fields.
 */
export async function collectPresentationAudioScopes(
    presentationId: string,
    pres?: IPresentationFile | null
): Promise<IAudioScope[]> {
    const byId = new Map<string, IAudioScope>();

    if (db.audioScopes && typeof db.audioScopes.where === 'function') {
        const dbScopes = await db.audioScopes.where('presentationId').equals(presentationId).toArray();
        for (const scope of dbScopes) {
            if (scope && scope.id) byId.set(scope.id, scope);
        }
    }

    const sourcePres = pres !== undefined ? pres : await db.presentationFiles.get(presentationId);
    if (sourcePres) {
        if (Array.isArray(sourcePres.audioScopes)) {
            for (const scope of sourcePres.audioScopes) {
                if (scope && scope.id && !byId.has(scope.id)) {
                    byId.set(scope.id, scope);
                }
            }
        }
        if (Array.isArray(sourcePres.slides)) {
            for (const slide of sourcePres.slides) {
                const legacyScopes = (slide as ISlide & { audioScopes?: IAudioScope[] }).audioScopes;
                if (Array.isArray(legacyScopes)) {
                    for (const scope of legacyScopes) {
                        if (scope && scope.id && !byId.has(scope.id)) {
                            byId.set(scope.id, scope);
                        }
                    }
                }
            }
        }
    }

    return Array.from(byId.values());
}

/**
 * Remaps a single scope's start/end slide IDs onto the target slide IDs.
 * Supports both full clones and partial slide selections (clamping overlapping ranges).
 */
function remapScopeEndpoints(
    scope: IAudioScope,
    options?: CloneAudioScopesOptions
): { startSlideId: string; endSlideId: string } | null {
    const slideIdMap = options?.slideIdMap;
    const selectedSet = options?.selectedSourceSlideIds;
    const sourceSlides = options?.sourceSlides;

    if (!slideIdMap && !selectedSet) {
        return { startSlideId: scope.startSlideId, endSlideId: scope.endSlideId };
    }

    // Fast path: both endpoints directly mapped
    if (slideIdMap) {
        const mappedStart = slideIdMap.get(scope.startSlideId);
        const mappedEnd = slideIdMap.get(scope.endSlideId);
        if (mappedStart && mappedEnd) {
            return { startSlideId: mappedStart, endSlideId: mappedEnd };
        }
    }

    // Overlap clamping path for partial slide imports
    if (sourceSlides && sourceSlides.length > 0) {
        const startIdx = sourceSlides.findIndex(s => s.id === scope.startSlideId);
        const endIdx = sourceSlides.findIndex(s => s.id === scope.endSlideId);
        if (startIdx !== -1 && endIdx !== -1) {
            const lo = Math.min(startIdx, endIdx);
            const hi = Math.max(startIdx, endIdx);
            const covered = sourceSlides
                .slice(lo, hi + 1)
                .filter(s => (slideIdMap ? slideIdMap.has(s.id) : selectedSet?.has(s.id)));

            if (covered.length > 0) {
                const firstId = covered[0].id;
                const lastId = covered[covered.length - 1].id;
                return {
                    startSlideId: slideIdMap ? (slideIdMap.get(firstId) ?? firstId) : firstId,
                    endSlideId: slideIdMap ? (slideIdMap.get(lastId) ?? lastId) : lastId,
                };
            }
        }
    }

    return null;
}

/**
 * Clones all `db.audioScopes` from `sourcePresId` into `targetPresId` with fresh UUIDs
 * and optional slide ID remapping. Safe to call in tests where `db.audioScopes` is mocked partially.
 */
export async function cloneAudioScopesForPresentation(
    sourcePresId: string,
    targetPresId: string,
    options?: CloneAudioScopesOptions
): Promise<IAudioScope[]> {
    if (!db.audioScopes || typeof db.audioScopes.where !== 'function') {
        return [];
    }

    const sourceScopes = await collectPresentationAudioScopes(sourcePresId);
    if (sourceScopes.length === 0) return [];

    const clonedScopes: IAudioScope[] = [];
    for (const scope of sourceScopes) {
        const endpoints = remapScopeEndpoints(scope, options);
        if (!endpoints) continue;

        clonedScopes.push({
            ...structuredClone(scope),
            id: crypto.randomUUID(),
            presentationId: targetPresId,
            startSlideId: endpoints.startSlideId,
            endSlideId: endpoints.endSlideId,
        });
    }

    if (clonedScopes.length === 0) return [];

    if (typeof db.audioScopes.bulkPut === 'function') {
        await db.audioScopes.bulkPut(clonedScopes);
    } else if (typeof db.audioScopes.add === 'function') {
        for (const s of clonedScopes) {
            await db.audioScopes.add(s);
        }
    }

    return clonedScopes;
}

/**
 * Deletes all `db.audioScopes` belonging to `presentationId`.
 */
export async function deleteAudioScopesForPresentation(presentationId: string): Promise<void> {
    if (!db.audioScopes || typeof db.audioScopes.where !== 'function') return;
    const collection = db.audioScopes.where('presentationId').equals(presentationId);
    if (typeof collection.delete === 'function') {
        await collection.delete();
        return;
    }
    const existing = await collection.toArray();
    if (typeof db.audioScopes.delete === 'function') {
        for (const scope of existing) {
            await db.audioScopes.delete(scope.id);
        }
    }
}

/**
 * Canonical single entry point for cloning any presentation together with its relational `db.audioScopes`.
 * All UI menus, modals, drag-and-drop handlers, and import flows MUST use this helper instead of
 * calling `db.presentationFiles.add(clone)` directly.
 */
export async function clonePresentationWithAudio(
    sourcePresId: string,
    overrides: Partial<IPresentationFile> = {},
    options: ClonePresentationOptions = {}
): Promise<ClonePresentationResult | null> {
    const original = await db.presentationFiles.get(sourcePresId);
    if (!original) return null;

    const now = new Date();
    const newId = overrides.id ?? crypto.randomUUID();
    const slideIdMap = new Map<string, string>();

    const sourceSlides = Array.isArray(original.slides) ? original.slides : [];
    const filterSet = options.slideFilterIds ? new Set(options.slideFilterIds) : undefined;
    const selectedSlides = filterSet
        ? sourceSlides.filter(s => filterSet.has(s.id))
        : sourceSlides;

    const clonedSlides: ISlide[] = selectedSlides.map((slide, index) => {
        const cloned = structuredClone(slide);
        // Strip legacy slide-level audioScopes so relational db.audioScopes is the single source of truth
        if ('audioScopes' in cloned) {
            delete (cloned as ISlide & { audioScopes?: IAudioScope[] }).audioScopes;
        }
        if (options.regenerateSlideIds) {
            const newSlideId = crypto.randomUUID();
            slideIdMap.set(slide.id, newSlideId);
            cloned.id = newSlideId;
            if (cloned.type === 'normal') {
                const canvasSlide = cloned as ICanvasSlide;
                if (canvasSlide.content?.canvasItems) {
                    canvasSlide.content.canvasItems = canvasSlide.content.canvasItems.map((item: ICanvasItem) => ({
                        ...item,
                        id: crypto.randomUUID(),
                    }));
                }
            }
        } else {
            slideIdMap.set(slide.id, slide.id);
        }
        cloned.order = index;
        return cloned;
    });

    const baseClone = structuredClone(original);
    // Clear machine/archive-specific metadata unless explicitly overridden
    delete baseClone.ektpHash;
    delete baseClone.fileHandle;
    delete baseClone.audioScopes;

    const clonedPresentation: IPresentationFile = {
        ...baseClone,
        createdAt: now,
        updatedAt: now,
        lastOpened: now,
        ...overrides,
        id: newId,
        slides: clonedSlides,
        audioScopes: undefined,
    };

    let copiedScopes: IAudioScope[] = [];

    const executeWrite = async () => {
        await db.presentationFiles.add(clonedPresentation);
        copiedScopes = await cloneAudioScopesForPresentation(sourcePresId, newId, {
            slideIdMap: options.regenerateSlideIds || filterSet ? slideIdMap : undefined,
            sourceSlides,
            selectedSourceSlideIds: filterSet,
        });
    };

    if (typeof db.transaction === 'function' && db.audioScopes) {
        await db.transaction('rw', [db.presentationFiles, db.audioScopes], executeWrite);
    } else {
        await executeWrite();
    }

    return {
        id: newId,
        presentation: clonedPresentation,
        slideIdMap,
        copiedScopesCount: copiedScopes.length,
    };
}
