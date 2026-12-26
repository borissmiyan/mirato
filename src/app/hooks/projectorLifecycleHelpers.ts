import { getDefaultStore } from 'jotai';
import { IpcService } from '@/core/services/ipcService';
import { LiveSyncService } from '@/core/services/liveSyncService';
import { useBibleStore } from '@/features/bible-browser/store/bibleStore';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
// eslint-disable-next-line no-restricted-imports
import { usePresenterStore } from '@/features/presenter/store/presenterStore';
import { db } from '@/core/db';
import { ILogo } from '@/core/types';
import { liveBroadcastModeAtom, OverrideType } from '@/core/store/uiAtoms';

interface SyncInitialProjectorParams {
    payload?: { ratio: number; isResize?: boolean };
    themeAccent: string;
    activeOverride: OverrideType | null;
    activeLogo: ILogo | null;
    appMode: 'scripture' | 'presentation' | 'hymns';
    setProjectorOpen: (open: boolean) => void;
}

export function syncInitialProjectorState({
    payload,
    themeAccent,
    activeOverride,
    activeLogo,
    appMode,
    setProjectorOpen,
}: SyncInitialProjectorParams): void {
    if (payload?.ratio) usePresenterStore.getState().updateDisplay({ aspectRatio: payload.ratio });
    // Window resize on projector only updates aspect ratio; never re-send slides or restart video
    if (payload?.isResize) return;

    IpcService.send('projector-command', 'update-theme', themeAccent);
    LiveSyncService.syncSettings(usePresenterStore.getState().settings);
    setProjectorOpen(true);

    // Send initial state immediately (0ms delay) respecting active liveBroadcastMode
    const targetLiveMode = getDefaultStore().get(liveBroadcastModeAtom) || (appMode === 'scripture' ? 'scripture' : 'presentation');
    LiveSyncService.showAppMode(targetLiveMode === 'scripture' ? 'scripture' : 'presentation');
    LiveSyncService.setOverride(activeOverride, activeOverride === 'logo' ? activeLogo : null);

    if (targetLiveMode === 'scripture') {
        const bibleState = useBibleStore.getState();
        const verseToShow = bibleState.liveVerse || bibleState.activeVerse;
        if (bibleState.isMultiVerseMode && bibleState.selectedVerses.length >= 2) {
            LiveSyncService.showMultiVerses(bibleState.selectedVerses, bibleState.secondTranslationId);
        } else if (verseToShow) {
            LiveSyncService.showVerse(verseToShow, bibleState.secondTranslationId);
        }
        return;
    }

    const presStore = usePresentationStore.getState();
    const targetSlideId = presStore.liveSlideId || presStore.previewSlideId;

    if (!targetSlideId && presStore.activePresentationId) {
        db.presentationFiles.get(presStore.activePresentationId).then(dbPres => {
            if (dbPres?.slides?.length) {
                const firstSlide = dbPres.slides[0];
                usePresentationStore.getState().setLiveSlide(
                    firstSlide.id,
                    dbPres.id,
                    presStore.activePresentationId || undefined,
                    presStore.liveNavigationParentSlideId || null
                );
                LiveSyncService.showSlide(
                    firstSlide,
                    dbPres.id,
                    presStore.activePresentationId || undefined,
                    presStore.liveNavigationParentSlideId || null
                );
            }
        });
        return;
    }

    if (!targetSlideId) return;

    let slide = presStore.selectedPresentation?.slides?.find(s => s.id === targetSlideId);
    let resolvedPresId = slide ? presStore.selectedPresentation?.id : undefined;

    if (!slide) {
        slide = presStore.activePresentation?.slides?.find(s => s.id === targetSlideId);
        if (slide) resolvedPresId = presStore.activePresentation?.id;
    }
    if (!slide && presStore.liveNavigationParentSlideId) {
        const parentCached = presStore.nestedPresentationsCache[presStore.liveNavigationParentSlideId];
        const s = parentCached?.slides?.find((sl) => sl.id === targetSlideId);
        if (s && parentCached) {
            slide = s;
            resolvedPresId = parentCached.id;
        }
    }
    if (!slide) {
        for (const p of Object.values(presStore.nestedPresentationsCache)) {
            const s = p.slides?.find((sl) => sl.id === targetSlideId);
            if (s) {
                slide = s;
                resolvedPresId = p.id;
                break;
            }
        }
    }

    if (!slide) return;

    // Never project a master-presentation / nested container shell; unwrap to its first child slide
    let resolvedParentId = presStore.liveNavigationParentSlideId || null;
    const isContainerShell = slide.blockId === 'master-presentation'
        || slide.type === 'nested'
        || (slide.type === 'normal' && Boolean((slide as { masterPresentationId?: string }).masterPresentationId));
    if (isContainerShell) {
        const containerId = slide.id;
        const masterPresId = slide.type === 'normal'
            ? (slide as { masterPresentationId?: string }).masterPresentationId
            : (slide.type === 'nested' ? (slide as { presentationId?: string }).presentationId : undefined);
        const cachedNested = presStore.nestedPresentationsCache[containerId]
            || (masterPresId ? presStore.nestedPresentationsCache[masterPresId] : undefined);
        if (cachedNested?.slides?.length) {
            slide = cachedNested.slides[0];
            resolvedPresId = cachedNested.id;
            resolvedParentId = containerId;
        } else {
            return;
        }
    }

    const resolvedRootId = presStore.liveRootPresentationId || presStore.activePresentationId || undefined;
    if (!presStore.liveSlideId) {
        usePresentationStore.getState().setLiveSlide(slide.id, resolvedPresId, resolvedRootId, resolvedParentId);
    }

    LiveSyncService.showSlide(
        slide,
        resolvedPresId,
        resolvedRootId,
        resolvedParentId
    );
}

export async function handleRemoteMediaRequest({ id, requestId }: { id: string; requestId: string }): Promise<void> {
    try {
        let entry: { data?: Blob; mimeType?: string } | undefined = await db.backgrounds.get(id);
        if (!entry) entry = await db.mediaPool.get(id);

        if (entry?.data) {
            const buffer = await entry.data.arrayBuffer();
            IpcService.send('remote:media-response', {
                requestId,
                data: buffer,
                mimeType: entry.mimeType || 'image/jpeg',
            });
        } else {
            IpcService.send('remote:media-response', { requestId, error: 'Media not found' });
        }
    } catch {
        IpcService.send('remote:media-response', { requestId, error: 'Database access error' });
    }
}
