import { getDefaultStore } from 'jotai';
import { IpcService } from '@/core/services/ipcService';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { appModeAtom, OverrideType } from '@/core/store/uiAtoms';
import { liveBroadcastModeAtom } from '@/core/store/liveSyncAtoms';
import {
    handleRemoteBibleParallelSelect,
    handleRemoteBibleQueryCommand,
    handleRemoteBibleSelect,
    handleRemoteMediaCommand,
    handleRemoteSlideSelect,
} from './remoteCommandHelpers';

interface RemoteCommandsProps {
    handleNext: (detached?: boolean, preferLiveAnchor?: boolean, targetModeOverride?: 'scripture' | 'presentation' | 'hymns') => Promise<void>;
    handlePrev: (detached?: boolean, preferLiveAnchor?: boolean, targetModeOverride?: 'scripture' | 'presentation' | 'hymns') => Promise<void>;
    toggleOverride: (type: OverrideType) => void;
    openProjector: () => Promise<void>;
    closeProjector: () => void;
    previewSlideId: string | null;
    setLiveSlide: (id: string | null) => void;
    onRequestRemoteUpdate: () => void;
}

/**
 * Handles incoming remote IPC commands (mobile controller, remote sync, etc.).
 */
export function registerRemoteCommands({
    handleNext,
    handlePrev,
    toggleOverride,
    openProjector,
    closeProjector,
    previewSlideId,
    setLiveSlide,
    onRequestRemoteUpdate
}: RemoteCommandsProps): (() => void) | undefined {
    if (!IpcService.isElectron()) return undefined;

    return IpcService.on('remote:command-received', async (command: string, payload: unknown) => {
        if (command === 'NEXT' || command === 'PREV') {
            const store = getDefaultStore();
            const liveMode = store.get(liveBroadcastModeAtom);
            const currentAppMode = store.get(appModeAtom);
            const isDesynced = liveMode !== null && liveMode !== currentAppMode;
            if (command === 'NEXT') {
                await handleNext(isDesynced, true, liveMode ?? undefined);
            } else {
                await handlePrev(isDesynced, true, liveMode ?? undefined);
            }
        } else if (command === 'OVERRIDE_BLACK') {
            toggleOverride('blackout');
        } else if (command === 'OVERRIDE_WHITE') {
            toggleOverride('whiteout');
        } else if (command === 'OVERRIDE_LOGO') {
            toggleOverride('logo');
        } else if (handleRemoteMediaCommand(command)) {
            return;
        } else if (command === 'BIBLE_QUERY') {
            await handleRemoteBibleQueryCommand(payload);
        } else if (command === 'APP_MODE') {
            const modePayload = payload as { mode?: unknown } | undefined;
            const targetMode = modePayload?.mode;
            if (targetMode === 'scripture' || targetMode === 'presentation' || targetMode === 'hymns') {
                getDefaultStore().set(appModeAtom, targetMode);
            }
        } else if (command === 'BIBLE_PARALLEL_SELECT') {
            handleRemoteBibleParallelSelect(payload);
        } else if (command === 'BIBLE_SELECT') {
            handleRemoteBibleSelect(payload, openProjector);
        } else if (command === 'SLIDE_SELECT') {
            handleRemoteSlideSelect(payload, openProjector);
        } else if (command === 'PROJECTOR_START') {
            const presState = usePresentationStore.getState();
            let target = previewSlideId;
            if (!target) {
                const pres = presState.selectedPresentation || presState.activePresentation;
                if (pres?.slides?.length) target = pres.slides[0].id;
            }
            if (target) {
                getDefaultStore().set(liveBroadcastModeAtom, 'presentation');
                setLiveSlide(target);
                openProjector();
            }
        } else if (command === 'PROJECTOR_STOP') {
            closeProjector();
        } else if (command === 'GET_STATE') {
            onRequestRemoteUpdate();
        }
    });
}
