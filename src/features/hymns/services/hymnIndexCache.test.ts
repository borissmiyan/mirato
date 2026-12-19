import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockDb = vi.hoisted(() => ({
    presentationFiles: {
        where: vi.fn(),
        toArray: vi.fn(),
    },
    settings: {
        get: vi.fn(),
        put: vi.fn(async () => undefined),
    },
}));

vi.mock('@/core/db', () => ({ db: mockDb }));

import { ensureHymnIndexLoaded, invalidateHymnIndexCache } from './hymnIndexCache';

describe('hymnIndexCache (fast snapshot hydration & slow cursor rebuild)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        invalidateHymnIndexCache();
    });

    it('hydrates instantaneously from persisted snapshot when hymn count matches', async () => {
        const snapshotEntries = [
            {
                id: 'h1',
                presentationId: 'h1',
                hymnalId: 'hope-ru',
                number: '1',
                order: 1,
                title: 'Великий Бог',
                titleLower: 'великий бог',
                verseCount: 2,
                rawTexts: ['Великий Бог'],
                lowerTexts: ['великий бог'],
            },
        ];

        mockDb.presentationFiles.where.mockReturnValue({
            notEqual: () => ({
                count: async () => 1,
                each: vi.fn(),
            }),
        });
        mockDb.settings.get.mockResolvedValue({
            key: 'hymn_index_snapshot_v1',
            value: { count: 1, entries: snapshotEntries },
        });

        const loaded = await ensureHymnIndexLoaded();
        expect(loaded).toEqual(snapshotEntries);
        expect(mockDb.settings.put).not.toHaveBeenCalled();
    });

    it('rebuilds from IndexedDB cursor and persists fresh snapshot when count mismatches', async () => {
        const records = [
            {
                id: 'h2',
                name: '25 — Хвалите Господа',
                hymnalId: 'hope-ru',
                metadata: { hymnOrder: 25 },
                slides: [
                    {
                        type: 'normal',
                        content: {
                            canvasItems: [{ type: 'text', text: { content: 'Хвалите Господа с небес' } }],
                        },
                    },
                ],
            },
        ];

        mockDb.presentationFiles.where.mockReturnValue({
            notEqual: () => ({
                count: async () => 1,
                each: async (cb: (r: (typeof records)[number]) => void) => {
                    for (const r of records) cb(r);
                },
            }),
        });
        mockDb.settings.get.mockResolvedValue(undefined);

        const loaded = await ensureHymnIndexLoaded(true);
        expect(loaded).toHaveLength(1);
        expect(loaded[0]).toMatchObject({
            id: 'h2',
            number: '25',
            title: 'Хвалите Господа',
            lowerTexts: ['хвалите господа с небес'],
        });
        expect(mockDb.settings.put).toHaveBeenCalledWith(
            expect.objectContaining({
                key: 'hymn_index_snapshot_v1',
                value: expect.objectContaining({ count: 1 }),
            }),
        );
    });
});
