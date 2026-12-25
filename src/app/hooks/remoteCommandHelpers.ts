import { getDefaultStore } from 'jotai';
import { IpcService } from '@/core/services/ipcService';
import { useBibleStore } from '@/features/bible-browser/store/bibleStore';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { LiveSyncService } from '@/core/services/liveSyncService';
import { presentationService } from '@/core/services/presentationService';
import { db } from '@/core/db';
import { Verse } from '@/core/types';
import { executeRemoteSmartBibleSearch } from '@/features/search/services/remoteBibleSearchService';
import { liveBroadcastModeAtom } from '@/core/store/liveSyncAtoms';

export function handleRemoteMediaCommand(command: string): boolean {
    if (command === 'MEDIA_PLAY') {
        const liveSlideId = usePresentationStore.getState().liveSlideId;
        if (liveSlideId) LiveSyncService.sendVideoCommand(liveSlideId, 'play');
        return true;
    }
    if (command === 'MEDIA_PAUSE') {
        const liveSlideId = usePresentationStore.getState().liveSlideId;
        if (liveSlideId) LiveSyncService.sendVideoCommand(liveSlideId, 'pause');
        return true;
    }
    if (command === 'MEDIA_TOGGLE') {
        presentationService.toggleLiveMedia();
        return true;
    }
    if (command === 'MEDIA_STOP') {
        const liveSlideId = usePresentationStore.getState().liveSlideId;
        if (liveSlideId) {
            LiveSyncService.sendVideoCommand(liveSlideId, 'pause');
            LiveSyncService.sendVideoCommand(liveSlideId, 'seek', 0);
        }
        return true;
    }
    return false;
}

export async function handleRemoteBibleQueryCommand(payload: unknown): Promise<void> {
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
}

export function handleRemoteBibleParallelSelect(payload: unknown): void {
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
}

export function handleRemoteBibleSelect(payload: unknown, openProjector: () => Promise<void>): void {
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
}

export function handleRemoteSlideSelect(payload: unknown, openProjector: () => Promise<void>): void {
    const selectPayload = payload as { id?: string };
    if (!selectPayload.id) return;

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
