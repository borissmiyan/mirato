import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getDefaultStore } from 'jotai';
import { registerRemoteCommands } from './useRemoteCommands';
import { appModeAtom } from '@/core/store/uiAtoms';
import { liveBroadcastModeAtom } from '@/core/store/liveSyncAtoms';
import { useBibleStore } from '@/features/bible-browser/store/bibleStore';

type Listener = (command: string, payload: unknown) => Promise<void> | void;

const listeners: Record<string, Listener> = {};

vi.mock('@/core/services/ipcService', () => ({
    IpcService: {
        isElectron: vi.fn(() => true),
        on: vi.fn((channel: string, cb: Listener) => {
            listeners[channel] = cb;
            return () => {
                delete listeners[channel];
            };
        }),
        send: vi.fn(),
    },
}));

vi.mock('@/core/services/liveSyncService', () => ({
    LiveSyncService: {
        sendVideoCommand: vi.fn(),
        showVerse: vi.fn(),
        showMultiVerses: vi.fn(),
    },
}));

describe('registerRemoteCommands — APP_MODE and BIBLE_PARALLEL_SELECT', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        const store = getDefaultStore();
        store.set(appModeAtom, 'presentation');
        store.set(liveBroadcastModeAtom, null);
        useBibleStore.setState({
            secondTranslationId: null,
            projectorIsLive: false,
            isMultiVerseMode: false,
            activeVerse: null,
            selectedVerses: [],
        });

        registerRemoteCommands({
            handleNext: vi.fn().mockResolvedValue(undefined),
            handlePrev: vi.fn().mockResolvedValue(undefined),
            toggleOverride: vi.fn(),
            openProjector: vi.fn().mockResolvedValue(undefined),
            closeProjector: vi.fn(),
            previewSlideId: null,
            setLiveSlide: vi.fn(),
            onRequestRemoteUpdate: vi.fn(),
        });
    });

    it('switches appModeAtom when receiving valid APP_MODE command', async () => {
        const handler = listeners['remote:command-received'];
        expect(handler).toBeDefined();

        await handler('APP_MODE', { mode: 'scripture' });
        expect(getDefaultStore().get(appModeAtom)).toBe('scripture');

        await handler('APP_MODE', { mode: 'presentation' });
        expect(getDefaultStore().get(appModeAtom)).toBe('presentation');
    });

    it('ignores invalid APP_MODE values without corrupting state', async () => {
        const handler = listeners['remote:command-received'];
        await handler('APP_MODE', { mode: 'invalid-mode' });
        expect(getDefaultStore().get(appModeAtom)).toBe('presentation');
    });

    it('updates secondTranslationId on BIBLE_PARALLEL_SELECT and commits when scripture is live', async () => {
        const commitSpy = vi.fn();
        useBibleStore.setState({
            projectorIsLive: true,
            commitToProjector: commitSpy,
        });
        getDefaultStore().set(liveBroadcastModeAtom, 'scripture');

        const handler = listeners['remote:command-received'];
        await handler('BIBLE_PARALLEL_SELECT', { translationId: 'KJV' });

        expect(useBibleStore.getState().secondTranslationId).toBe('KJV');
        expect(commitSpy).toHaveBeenCalledTimes(1);

        await handler('BIBLE_PARALLEL_SELECT', { translationId: null });
        expect(useBibleStore.getState().secondTranslationId).toBeNull();
        expect(commitSpy).toHaveBeenCalledTimes(2);
    });

    it('does not override presentation broadcast when BIBLE_PARALLEL_SELECT arrives while presentation is live', async () => {
        const commitSpy = vi.fn();
        useBibleStore.setState({
            projectorIsLive: true,
            commitToProjector: commitSpy,
        });
        getDefaultStore().set(liveBroadcastModeAtom, 'presentation');

        const handler = listeners['remote:command-received'];
        await handler('BIBLE_PARALLEL_SELECT', { translationId: 'NIV' });

        expect(useBibleStore.getState().secondTranslationId).toBe('NIV');
        expect(commitSpy).not.toHaveBeenCalled();
    });
});
