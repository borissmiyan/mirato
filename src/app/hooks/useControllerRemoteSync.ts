import { useCallback, useEffect } from 'react';
import { db } from '@/core/db';
import { IpcService } from '@/core/services/ipcService';
import { remoteSyncService } from '@/core/services/remoteSyncService';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { Verse, ILogo, PresenterSettings } from '@/core/types';
import { OverrideType } from '@/core/store/uiAtoms';

interface ControllerRemoteSyncProps {
    appMode: 'scripture' | 'presentation' | 'hymns';
    activeVerse: Verse | null;
    projectorIsLive: boolean;
    liveSlideId: string | null;
    previewSlideId: string | null;
    lang: string;
    themeAccent: string;
    isPlaying: boolean;
    activeOverride: OverrideType | null;
    activeLogo: ILogo | null;
    activeLogoUrl: string | null;
    presenterSettings: PresenterSettings;
}

/**
 * Manages bi-directional synchronization of controller state with the remote server.
 */
export function useControllerRemoteSync({
    appMode,
    activeVerse,
    projectorIsLive,
    liveSlideId,
    previewSlideId,
    lang,
    themeAccent,
    isPlaying,
    activeOverride,
    activeLogo,
    activeLogoUrl,
    presenterSettings
}: ControllerRemoteSyncProps): () => Promise<void> {
    const updateRemoteState = useCallback(async () => {
        const { 
            activePresentation: aPres, 
            selectedPresentation: sPres, 
            presentationStack: pStack,
            liveRootPresentationId,
            nestedPresentationsCache,
        } = usePresentationStore.getState();

        // If a different presentation (or hymn) is LIVE than the one currently in preview,
        // send the LIVE presentation to the mobile remote so it always reflects the live broadcast.
        let remoteActivePres = aPres;
        let remoteSelectedPres = sPres;
        if (liveSlideId && liveRootPresentationId && liveRootPresentationId !== aPres?.id) {
            const livePres = nestedPresentationsCache[liveRootPresentationId]
                || (await db.presentationFiles.get(liveRootPresentationId))
                || null;
            if (livePres) {
                remoteActivePres = livePres;
                remoteSelectedPres = livePres;
            }
        }

        await remoteSyncService.updateRemoteState({
            appMode,
            activeVerse,
            activePresentation: remoteActivePres,
            selectedPresentation: remoteSelectedPres,
            presentationStack: pStack,
            projectorIsLive,
            liveSlideId,
            previewSlideId,
            lang,
            themeAccent,
            isPlaying,
            activeOverride,
            activeLogo,
            activeLogoUrl,
            settings: presenterSettings
        });
    }, [appMode, activeVerse, projectorIsLive, liveSlideId, previewSlideId, lang, themeAccent, isPlaying, activeOverride, activeLogoUrl, activeLogo, presenterSettings]);

    useEffect(() => {
        // Coalesce rapid arrow-key navigation so remote sync never blocks slide switching
        const timer = setTimeout(() => {
            updateRemoteState();
        }, 50);
        return () => clearTimeout(timer);
    }, [updateRemoteState]);

    useEffect(() => {
        if (!IpcService.isElectron()) return;
        const unsub = IpcService.on('remote:request-state', () => updateRemoteState());
        return () => unsub();
    }, [updateRemoteState]);

    return updateRemoteState;
}
