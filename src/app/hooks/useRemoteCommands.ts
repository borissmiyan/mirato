import { getDefaultStore } from 'jotai';
import { IpcService } from '@/core/services/ipcService';
import { useBibleStore } from '@/features/bible-browser/store/bibleStore';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { LiveSyncService } from '@/core/services/liveSyncService';
import { presentationService } from '@/core/services/presentationService';
import { db } from '@/core/db';
import { Verse } from '@/core/types';
import { executeRemoteSmartBibleSearch } from '@/features/search/services/remoteBibleSearchService';
import { appModeAtom, OverrideType } from '@/core/store/uiAtoms';
import { liveBroadcastModeAtom } from '@/core/store/liveSyncAtoms';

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
        }
        else if (command === 'OVERRIDE_BLACK') toggleOverride('blackout');
        else if (command === 'OVERRIDE_WHITE') toggleOverride('whiteout');
        else if (command === 'OVERRIDE_LOGO') toggleOverride('logo');
        else if (command === 'MEDIA_PLAY') {
            const liveSlideId = usePresentationStore.getState().liveSlideId;
            if (liveSlideId) LiveSyncService.sendVideoCommand(liveSlideId, 'play');
        } else if (command === 'MEDIA_PAUSE') {
            const liveSlideId = usePresentationStore.getState().liveSlideId;
            if (liveSlideId) LiveSyncService.sendVideoCommand(liveSlideId, 'pause');
        } else if (command === 'MEDIA_TOGGLE') {
            presentationService.toggleLiveMedia();
        } else if (command === 'MEDIA_STOP') {
            const liveSlideId = usePresentationStore.getState().liveSlideId;
            if (liveSlideId) {
                LiveSyncService.sendVideoCommand(liveSlideId, 'pause');
                LiveSyncService.sendVideoCommand(liveSlideId, 'seek', 0);
            }
        } else if (command === 'BIBLE_QUERY') {
            const queryPayload = payload as Record<string, unknown>;
            const { type, ...query } = queryPayload;
            let results: unknown[] = [];

            try {
                if (type === 'GET_TRANSLATIONS') {
                    results = await db.translations.toArray();
                } else if (type === 'GET_BOOKS') {
                    results = await db.books.where('translationId').equals(query.translationId as string).toArray();
                } else if (type === 'GET_VERSES') {
                    results = await db.verses
                        .where('[translationId+bookId+chapter]')
                        .equals([query.translationId as string, query.bookId as string, query.chapter as number])
                        .toArray();
                } else if (type === 'SMART_SEARCH') {
                    const bibleState = useBibleStore.getState();
                    results = await executeRemoteSmartBibleSearch({
                        query: String(query.text || query.query || ''),
                        translationId: (query.translationId as string | undefined) || bibleState.currentTranslationId || undefined,
                        currentBookId: query.currentBookId as string | undefined,
                        lang: query.lang as string | undefined,
                        limit: typeof query.limit === 'number' ? query.limit : 30,
                    });
                } else if (type === 'SEARCH') {
                    results = await db.verses
                        .where('text')
                        .startsWithIgnoreCase(query.text as string)
                        .limit(50)
                        .toArray();
                }

            } catch (err) {
                console.error('Remote Bible Query failed:', err);
            } finally {
                IpcService.send('remote:bible-results', { requestId: queryPayload.requestId, results });
            }
        } else if (command === 'APP_MODE') {
            const modePayload = payload as { mode?: unknown } | undefined;
            const targetMode = modePayload?.mode;
            if (targetMode === 'scripture' || targetMode === 'presentation' || targetMode === 'hymns') {
                getDefaultStore().set(appModeAtom, targetMode);
            }
        } else if (command === 'BIBLE_PARALLEL_SELECT') {
            const parallelPayload = payload as { translationId?: unknown } | undefined;
            const translationId =
                typeof parallelPayload?.translationId === 'string' && parallelPayload.translationId.length > 0
                    ? parallelPayload.translationId
                    : null;
            const bibleState = useBibleStore.getState();
            bibleState.setSecondTranslation(translationId);

            const liveMode = getDefaultStore().get(liveBroadcastModeAtom);
            if (liveMode === 'scripture' && (bibleState.projectorIsLive || bibleState.isMultiVerseMode)) {
                bibleState.commitToProjector();
            }
        } else if (command === 'BIBLE_SELECT') {
            const selectPayload = payload as Record<string, unknown>;
            const bibleState = useBibleStore.getState();

            if (Array.isArray(selectPayload.verses)) {
                bibleState.setSelectedVerses(selectPayload.verses as Verse[]);
                bibleState.commitToProjector();
                openProjector();
            } else if (selectPayload.verse) {
                bibleState.setActiveVerse(selectPayload.verse as Verse);
                bibleState.commitToProjector();
                openProjector();
            }
        } else if (command === 'SLIDE_SELECT') {
            const selectPayload = payload as { id?: string };
            if (selectPayload.id) {
                const store = usePresentationStore.getState();
                const isDifferentLivePres = Boolean(
                    store.liveSlideId &&
                    store.liveRootPresentationId &&
                    store.liveRootPresentationId !== store.activePresentationId
                );
                if (isDifferentLivePres) {
                    store.setLiveSlide(
                        selectPayload.id,
                        store.liveRootPresentationId || undefined,
                        store.liveRootPresentationId || undefined,
                        null,
                        null
                    );
                } else {
                    getDefaultStore().set(liveBroadcastModeAtom, 'presentation');
                    store.setPreviewSlide(selectPayload.id);
                    store.setLiveSlide(selectPayload.id);
                }
                openProjector();
            }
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
