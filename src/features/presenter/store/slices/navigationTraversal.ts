import { db } from '@/core/db';
import { ICanvasSlide, INestedSlide, IPresentationFile } from '@/core/types';
import { materializeHymnPresentation, resolveHymnThemeFromList } from '@/features/hymns/services/hymnThemeMaterializer';
import { PresentationState } from '../types';

type GetFn = () => PresentationState;
type SetFn = (partial: Partial<PresentationState> | ((state: PresentationState) => Partial<PresentationState>)) => void;

export interface PresentationStackEntry {
    presentationId: string;
    parentNestedSlideId: string;
}

// Prevents overlapping async key-repeat calls from racing on presentationStack / previewSlideId
let isTraversing = false;
const MAX_NESTED_DEPTH = 6;

async function resolvePresentation(state: PresentationState, presId: string | null | undefined): Promise<IPresentationFile | null> {
    if (!presId) return null;
    if (state.activePresentation && state.activePresentation.id === presId) return state.activePresentation;
    if (state.selectedPresentation && state.selectedPresentation.id === presId) return state.selectedPresentation;
    if (state.nestedPresentationsCache[presId]) return state.nestedPresentationsCache[presId];
    return (await db.presentationFiles.get(presId)) || null;
}

/**
 * Builds the full ancestor presentationStack from rootPres down to targetParentSlideId
 * (supporting nested-in-nested presentations up to MAX_NESTED_DEPTH with cycle protection).
 */
export function buildAncestorStack(
    rootPres: IPresentationFile | null | undefined,
    cache: Record<string, IPresentationFile>,
    targetParentSlideId: string | null | undefined
): PresentationStackEntry[] {
    if (!rootPres || !targetParentSlideId) return [];
    const walk = (
        pres: IPresentationFile,
        visited: Set<string>,
        depth: number
    ): PresentationStackEntry[] | null => {
        if (depth >= MAX_NESTED_DEPTH || !pres.slides?.length) return null;
        for (const s of pres.slides) {
            if (s.id === targetParentSlideId) {
                return [{ presentationId: pres.id, parentNestedSlideId: s.id }];
            }
            const childId = s.type === 'nested'
                ? (s as INestedSlide).presentationId
                : (s.type === 'normal' ? (s as ICanvasSlide).masterPresentationId : undefined);
            const childPres = cache[s.id] || (childId ? cache[childId] : undefined);
            if (childPres && !visited.has(childPres.id)) {
                const nextVisited = new Set(visited);
                nextVisited.add(childPres.id);
                const sub = walk(childPres, nextVisited, depth + 1);
                if (sub) return [{ presentationId: pres.id, parentNestedSlideId: s.id }, ...sub];
            }
        }
        return null;
    };
    return walk(rootPres, new Set([rootPres.id]), 0)
        ?? [{ presentationId: rootPres.id, parentNestedSlideId: targetParentSlideId }];
}

interface FlatSlideEntry {
    slideId: string;
    presentationId: string;
    parentSlideId: string | null;
    parentPresentationId: string | null;
    presentation: IPresentationFile;
    stack: PresentationStackEntry[];
}

async function flattenPresentationTree(
    state: PresentationState,
    pres: IPresentationFile,
    stack: PresentationStackEntry[],
    depth: number,
    visitedPresIds: Set<string>,
    out: FlatSlideEntry[],
    collectedCache: Record<string, IPresentationFile>
): Promise<void> {
    if (depth >= MAX_NESTED_DEPTH || !pres.slides?.length) return;
    for (const slide of pres.slides) {
        const masterId = slide.type === 'nested'
            ? (slide as INestedSlide).presentationId
            : (slide.type === 'normal' ? (slide as ICanvasSlide).masterPresentationId : undefined);
        if (slide.blockId === 'master-presentation' || slide.type === 'nested' || masterId) {
            let nestedPres = state.nestedPresentationsCache[slide.id]
                || (masterId ? await resolvePresentation(state, masterId) : null);

            if (nestedPres && !state.nestedPresentationsCache[slide.id] && (nestedPres.hymnalId || nestedPres.metadata?.isHymnLibraryItem)) {
                const themeId = slide.type === 'normal'
                    ? String((slide as ICanvasSlide).content?.variables?.hymnThemeId || 'default')
                    : 'default';
                const themes = typeof db.hymnThemes?.toArray === 'function' ? await db.hymnThemes.toArray() : [];
                nestedPres = materializeHymnPresentation(nestedPres, resolveHymnThemeFromList(themeId, themes));
            }

            if (nestedPres?.slides?.length && !visitedPresIds.has(nestedPres.id)) {
                collectedCache[slide.id] = nestedPres;
                collectedCache[nestedPres.id] = nestedPres;
                const nextVisited = new Set(visitedPresIds);
                nextVisited.add(nestedPres.id);
                const nextStack: PresentationStackEntry[] = [
                    ...stack,
                    { presentationId: pres.id, parentNestedSlideId: slide.id },
                ];
                await flattenPresentationTree(state, nestedPres, nextStack, depth + 1, nextVisited, out, collectedCache);
                continue;
            }
        }
        const top = stack.length > 0 ? stack[stack.length - 1] : null;
        out.push({
            slideId: slide.id,
            presentationId: pres.id,
            parentSlideId: top ? top.parentNestedSlideId : null,
            parentPresentationId: top ? top.presentationId : null,
            presentation: pres,
            stack,
        });
    }
}

function findAnchorIndex(
    flat: FlatSlideEntry[],
    anchorId: string | null,
    anchorParentSlideId: string | null,
    direction: 'next' | 'prev'
): number {
    if (!anchorId) return direction === 'next' ? 0 : flat.length - 1;

    // 1. Strict match: same slideId AND same parent container (prevents root vs nested ID collisions)
    const exactIdx = flat.findIndex(
        e => e.slideId === anchorId && e.parentSlideId === anchorParentSlideId
    );
    if (exactIdx !== -1) return exactIdx;

    // 2. Anchor is a collapsed nested container tile (already previews child slide 0):
    //    Next advances to child 1 (or slide after container); Prev steps to slide before container.
    const containerFirstChildIdx = flat.findIndex(
        e => e.stack.some(entry => entry.parentNestedSlideId === anchorId)
    );
    if (containerFirstChildIdx !== -1) return containerFirstChildIdx;

    // 3. Fallback: match by slideId alone
    const looseIdx = flat.findIndex(e => e.slideId === anchorId);
    if (looseIdx !== -1) return looseIdx;

    return -1;
}

async function performTraverse(
    get: GetFn,
    set: SetFn,
    direction: 'next' | 'prev',
    detached: boolean,
    preferLiveAnchor: boolean
): Promise<void> {
    if (isTraversing) return;
    isTraversing = true;
    try {
        const state = get();
        const useLiveAnchor = preferLiveAnchor && Boolean(state.liveSlideId);
        const rootPresId = useLiveAnchor
            ? (state.liveRootPresentationId || state.activePresentationId)
            : state.activePresentationId;

        if (!rootPresId) return;

        const rootPres = await resolvePresentation(state, rootPresId);
        if (!rootPres || !rootPres.slides?.length) return;

        const flat: FlatSlideEntry[] = [];
        const collectedCache: Record<string, IPresentationFile> = { [rootPres.id]: rootPres };
        await flattenPresentationTree(state, rootPres, [], 0, new Set([rootPres.id]), flat, collectedCache);
        if (flat.length === 0) return;

        const anchorId = useLiveAnchor ? state.liveSlideId : state.previewSlideId;
        const anchorParentSlideId = useLiveAnchor
            ? state.liveNavigationParentSlideId
            : state.navigationParentSlideId;

        let idx = findAnchorIndex(flat, anchorId, anchorParentSlideId, direction);
        if (idx === -1) {
            if (useLiveAnchor && rootPres.id !== state.activePresentationId) return;
            idx = direction === 'next' ? 0 : flat.length - 1;
        }

        const targetIdx = direction === 'next' ? idx + 1 : idx - 1;
        if (targetIdx < 0 || targetIdx >= flat.length) {
            // Absolute boundary of root presentation: stop cleanly, never wrap
            return;
        }

        const target = flat[targetIdx];
        const navDir = direction === 'next' ? 'forward' : 'backward';
        const isActiveRoot = rootPres.id === state.activePresentationId;
        const isSyncedLiveAndPreview = state.liveSlideId === state.previewSlideId;
        const shouldUpdatePreview = !useLiveAnchor || (!detached && isActiveRoot && isSyncedLiveAndPreview);

        const previewPatch: Partial<PresentationState> = {
            previewSlideId: target.slideId,
            selectedSlideIds: [target.slideId],
            selectedPresentationId: target.presentationId,
            selectedPresentation: target.presentation,
            navigationParentSlideId: target.parentSlideId,
            navigationParentPresentationId: target.parentPresentationId,
            presentationStack: target.stack,
        };

        set((s) => ({
            navigationDirection: navDir,
            nestedPresentationsCache: {
                ...s.nestedPresentationsCache,
                ...collectedCache,
                [target.presentationId]: target.presentation,
                ...(target.parentSlideId ? { [target.parentSlideId]: target.presentation } : {}),
            },
            ...(shouldUpdatePreview ? previewPatch : {}),
        }));

        if (useLiveAnchor || (!detached && state.liveSlideId && isActiveRoot)) {
            state.setLiveSlide(
                target.slideId,
                target.presentationId,
                rootPres.id,
                target.parentSlideId,
                target.parentPresentationId
            );
        }
    } finally {
        isTraversing = false;
    }
}

/**
 * Traverses forward to the next slide, handling arbitrary nested stacks and parent returns.
 * Stops cleanly at the absolute end of the root timeline (never wraps around).
 */
export async function performNavigateNext(
    get: GetFn,
    set: SetFn,
    detached = false,
    preferLiveAnchor = false
): Promise<void> {
    await performTraverse(get, set, 'next', detached, preferLiveAnchor);
}

/**
 * Traverses backward to the previous slide, handling arbitrary nested stacks and parent returns.
 * Stops cleanly at the absolute start of the root timeline (never wraps around).
 */
export async function performNavigatePrev(
    get: GetFn,
    set: SetFn,
    detached = false,
    preferLiveAnchor = false
): Promise<void> {
    await performTraverse(get, set, 'prev', detached, preferLiveAnchor);
}
