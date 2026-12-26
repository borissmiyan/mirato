import { useEffect } from 'react';
import { getDefaultStore } from 'jotai';
import { IpcService } from '@/core/services/ipcService';
import { LiveSyncService } from '@/core/services/liveSyncService';
import { useBibleStore } from '@/features/bible-browser/store/bibleStore';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { toast } from '@/core/utils/toast';
import { ILogo, IStyleLayer } from '@/core/types';
import { liveBroadcastModeAtom, OverrideType } from '@/core/store/uiAtoms';
import { TFunction } from 'i18next';
import { handleRemoteMediaRequest, syncInitialProjectorState } from './projectorLifecycleHelpers';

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
        const unsub = IpcService.on('projector-ready', (payload?: { ratio: number; isResize?: boolean }) => {
            syncInitialProjectorState({
                payload,
                themeAccent,
                activeOverride,
                activeLogo,
                appMode,
                setProjectorOpen,
            });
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
            } else if (action === 'change_bg') {
                const bgPayload = payload as { slideId?: string; background?: IStyleLayer[] } | undefined;
                if (bgPayload?.slideId && Array.isArray(bgPayload.background)) {
                    void usePresentationStore.getState().updateSlideBackground(bgPayload.slideId, bgPayload.background);
                }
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
        const unsub = IpcService.on('remote:request-media', handleRemoteMediaRequest);
        return () => unsub();
    }, []);
}
