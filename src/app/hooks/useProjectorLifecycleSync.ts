import { useEffect } from 'react';
import { getDefaultStore } from 'jotai';
import { IpcService } from '@/core/services/ipcService';
import { LiveSyncService } from '@/core/services/liveSyncService';
import { useBibleStore } from '@/features/bible-browser/store/bibleStore';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
// eslint-disable-next-line no-restricted-imports
import { usePresenterStore } from '@/features/presenter/store/presenterStore';
import { db } from '@/core/db';
import { toast } from '@/core/utils/toast';
import { ILogo } from '@/core/types';
import { liveBroadcastModeAtom, OverrideType } from '@/core/store/uiAtoms';
import { TFunction } from 'i18next';

interface ProjectorLifecycleSyncProps {
    themeAccent: string;
    activeOverride: OverrideType | null;
    activeLogo: ILogo | null;
    appMode: 'scripture' | 'presentation' | 'hymns';
    setProjectorOpen: (open: boolean) => void;
    handleNext: (detached?: boolean, preferLiveAnchor?: boolean, targetModeOverride?: 'scripture' | 'presentation' | 'hymns') => Promise<void>;
    handlePrev: (detached?: boolean, preferLiveAnchor?: boolean, targetModeOverride?: 'scripture' | 'presentation' | 'hymns') => Promise<void>;
    setLiveSlide: (id: string | null) => void;
    toggleOverride: (type: OverrideType) => void;
    setIsPlaying: (playing: boolean) => void;
    t: TFunction;
}

/**
 * Handles projector window IPC handshakes, render errors, timer events, and media requests.
 */
export function useProjectorLifecycleSync({
    themeAccent,
    activeOverride,
    activeLogo,
    appMode,
    setProjectorOpen,
    handleNext,
    handlePrev,
    setLiveSlide,
    toggleOverride,
    setIsPlaying,
    t
}: ProjectorLifecycleSyncProps): void {
    useEffect(() => {
        if (!IpcService.isElectron()) return;
        const unsub = IpcService.on('projector:render-error', (payload: unknown) => {
            const data = (payload ?? {}) as { message?: string };
            toast.error(t('projector_render_error', 'Сбой вывода на проекторе: {{error}}', { error: data.message || 'Ошибка рендеринга' }));
        });
        return unsub;
    }, [t]);

    useEffect(() => {
        if (!IpcService.isElectron()) return;
        const unsub = IpcService.on('projector-ready', (p?: { ratio: number; isResize?: boolean }) => {
            if (p?.ratio) usePresenterStore.getState().updateDisplay({ aspectRatio: p.ratio });
            // Window resize on projector only updates aspect ratio; never re-send slides or restart video
            if (p?.isResize) return;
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
            } else {
                const presStore = usePresentationStore.getState();
                let targetSlideId = presStore.liveSlideId || presStore.previewSlideId;

                if (!targetSlideId && presStore.activePresentationId) {
                    db.presentationFiles.get(presStore.activePresentationId).then(dbPres => {
                        if (dbPres?.slides?.length) {
                            LiveSyncService.showSlide(
                                dbPres.slides[0],
                                dbPres.id,
                                presStore.activePresentationId || undefined,
                                presStore.liveNavigationParentSlideId || null
                            );
                        }
                    });
                    return;
                }

                if (targetSlideId) {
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
                    if (slide) {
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
                        LiveSyncService.showSlide(
                            slide,
                            resolvedPresId,
                            presStore.liveRootPresentationId || presStore.activePresentationId || undefined,
                            resolvedParentId
                        );
                    }
                }
            }
        });

        const unsubClosed = IpcService.on('projector-closed', () => {
            setProjectorOpen(false);
            getDefaultStore().set(liveBroadcastModeAtom, null);
            usePresentationStore.getState().setLiveSlide(null);
            useBibleStore.setState({ projectorIsLive: false });
        });

        return () => {
            unsub();
            unsubClosed();
        };
    }, [themeAccent, activeOverride, activeLogo, appMode, setProjectorOpen]);

    useEffect(() => {
        if (!IpcService.isElectron()) return;
        const unsub = LiveSyncService.onTimerAction(({ action, payload }) => {
            const liveMode = getDefaultStore().get(liveBroadcastModeAtom);
            const targetMode = liveMode ?? 'presentation';
            const isDesynced = appMode !== targetMode;
            if (action === 'next_slide') {
                handleNext(isDesynced, true, targetMode);
            } else if (action === 'prev_slide') {
                handlePrev(isDesynced, true, targetMode);
            } else if (action === 'navigate_to' && (payload as { slideId?: string })?.slideId) {
                setLiveSlide((payload as { slideId: string }).slideId);
            } else if (action === 'override') {
                toggleOverride(payload as OverrideType);
            }
        });
        return () => unsub();
    }, [appMode, handleNext, handlePrev, setLiveSlide, toggleOverride]);

    useEffect(() => {
        if (!IpcService.isElectron()) return;
        const unsub = LiveSyncService.onVideoStatus(({ isPlaying: vPlaying }) => {
            setIsPlaying(vPlaying);
        });
        return () => unsub();
    }, [setIsPlaying]);

    useEffect(() => {
        if (!IpcService.isElectron()) return;
        const unsub = IpcService.on('remote:request-media', async ({ id, requestId }) => {
            try {
                let entry: { data?: Blob; mimeType?: string } | undefined = await db.backgrounds.get(id);
                if (!entry) entry = await db.mediaPool.get(id);

                if (entry?.data) {
                    const buffer = await entry.data.arrayBuffer();
                    IpcService.send('remote:media-response', { 
                        requestId, 
                        data: buffer, 
                        mimeType: entry.mimeType || 'image/jpeg' 
                    });
                } else {
                    IpcService.send('remote:media-response', { requestId, error: 'Media not found' });
                }
            } catch (err) {
                IpcService.send('remote:media-response', { requestId, error: 'Database access error' });
            }
        });
        return () => unsub();
    }, []);
}
