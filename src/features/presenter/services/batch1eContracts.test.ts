import { describe, it, expect, vi, beforeEach } from 'vitest';
import { db } from '@/core/db';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { useBibleStore } from '@/features/bible-browser/store/bibleStore';
import { BibleService } from '@/core/services/bibleService';

describe('Batch 1E Contracts (Cascade Deletes, Bin Persistence & Nav Race Guards)', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.restoreAllMocks();
    });

    it('persists media bins to localStorage on addMediaBin / removeMediaBin', async () => {
        usePresentationStore.setState({ graceLibMediaBins: [] });
        await usePresentationStore.getState().addMediaBin('Worship Loops');

        const raw = localStorage.getItem('mirato-grace-lib-media-bins');
        expect(raw).toBeTruthy();
        const parsed = JSON.parse(raw!);
        expect(parsed).toHaveLength(1);
        expect(parsed[0].name).toBe('Worship Loops');

        await usePresentationStore.getState().removeMediaBin(parsed[0].id);
        const afterRemove = JSON.parse(localStorage.getItem('mirato-grace-lib-media-bins') || '[]');
        expect(afterRemove).toHaveLength(0);
    });

    it('reparents child presentationBins using filter() without SchemaError on removePresentationBin', async () => {
        const modifyMock = vi.fn().mockResolvedValue(1);
        const filterMock = vi.fn().mockReturnValue({ modify: modifyMock });
        const deleteBinMock = vi.fn().mockResolvedValue(undefined);
        const getBinMock = vi.fn().mockResolvedValue({ id: 'bin-child', name: 'Child', parentId: 'bin-root', createdAt: 1 });
        const presModifyMock = vi.fn().mockResolvedValue(0);
        const presWhereMock = vi.fn().mockReturnValue({ equals: vi.fn().mockReturnValue({ modify: presModifyMock }) });

        vi.spyOn(db, 'transaction').mockImplementation((async (...args: unknown[]) => {
            const cb = args[args.length - 1] as () => Promise<unknown>;
            return cb();
        }) as unknown as typeof db.transaction);
        vi.spyOn(db.presentationBins, 'get').mockImplementation(getBinMock);
        vi.spyOn(db.presentationBins, 'filter').mockImplementation(filterMock);
        vi.spyOn(db.presentationBins, 'delete').mockImplementation(deleteBinMock);
        vi.spyOn(db.presentationFiles, 'where').mockImplementation(presWhereMock as unknown as typeof db.presentationFiles.where);

        await usePresentationStore.getState().removePresentationBin('bin-child');

        expect(filterMock).toHaveBeenCalledTimes(1);
        expect(modifyMock).toHaveBeenCalledWith({ parentId: 'bin-root' });
        expect(deleteBinMock).toHaveBeenCalledWith('bin-child');
    });

    it('ignores stale out-of-order navigateNext resolution in useBibleStore', async () => {
        const verse1 = { id: 1, translationId: 'KJV', bookId: 'GEN', chapter: 1, verseNumber: 1, text: 'In the beginning' };
        const verse2 = { id: 2, translationId: 'KJV', bookId: 'GEN', chapter: 1, verseNumber: 2, text: 'And the earth' };
        const verse3 = { id: 3, translationId: 'KJV', bookId: 'GEN', chapter: 1, verseNumber: 3, text: 'And God said' };

        useBibleStore.setState({ activeVerse: verse1, liveVerse: verse1, projectorIsLive: false });

        let resolveFirst!: (v: typeof verse2) => void;
        let resolveSecond!: (v: typeof verse3) => void;

        vi.spyOn(BibleService, 'getNextVerse')
            .mockImplementationOnce(() => new Promise(r => { resolveFirst = r; }))
            .mockImplementationOnce(() => new Promise(r => { resolveSecond = r; }));

        const firstCall = useBibleStore.getState().navigateNext(true, false);
        const secondCall = useBibleStore.getState().navigateNext(true, false);

        resolveSecond(verse3);
        await secondCall;
        expect(useBibleStore.getState().activeVerse?.id).toBe(3);

        // Stale first promise resolves later — must NOT overwrite verse3
        resolveFirst(verse2);
        await firstCall;
        expect(useBibleStore.getState().activeVerse?.id).toBe(3);
    });
});
