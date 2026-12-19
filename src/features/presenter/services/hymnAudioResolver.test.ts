import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { IHymnSlide } from '@/core/types';

const mockDb = vi.hoisted(() => ({
    presentationFiles: { get: vi.fn() },
    audioScopes: { where: vi.fn() },
    hymnals: { get: vi.fn() },
}));

vi.mock('@/core/db', () => ({ db: mockDb }));

import { resolveHymnAudioScopes } from './hymnAudioResolver';

describe('hymnAudioResolver', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('returns null when includeAudio is explicitly false', async () => {
        const slide = {
            id: 'hs-1',
            type: 'hymn',
            hymnPresentationId: 'hp-1',
            sourceSlideId: 's0',
            includeAudio: false,
        } as unknown as IHymnSlide;

        expect(await resolveHymnAudioScopes(slide)).toBeNull();
        expect(mockDb.presentationFiles.get).not.toHaveBeenCalled();
    });

    it('synthesizes virtual hymnal-audio:// scope for text-only hymn packs with chosen variant', async () => {
        mockDb.presentationFiles.get.mockResolvedValue({
            id: 'hp-1',
            name: 'Великий Бог',
            hymnalId: 'hymns-of-hope-ru',
            metadata: { hymnOrder: 12 },
            slides: [
                { id: 's0', type: 'normal', order: 0 },
                { id: 's1', type: 'normal', order: 1 },
            ],
        });
        mockDb.audioScopes.where.mockReturnValue({
            equals: () => ({ toArray: async () => [] }),
        });
        mockDb.hymnals.get.mockResolvedValue({ id: 'hymns-of-hope-ru', name: 'Гимны Надежды' });

        const slide = {
            id: 'hs-1',
            type: 'hymn',
            hymnPresentationId: 'hp-1',
            sourceSlideId: 's1',
            audioVariant: 'plus',
        } as unknown as IHymnSlide;

        const result = await resolveHymnAudioScopes(slide);
        expect(result).not.toBeNull();
        expect(result!.sourceIndex).toBe(1);
        expect(result!.scopes).toHaveLength(1);
        expect(result!.scopes[0].audioVariant).toBe('plus');
        expect(result!.scopes[0].fileId).toBe('hymnal-audio://hymns-of-hope-ru/plus/012.ogg');
    });

    it('prioritizes range-specific audio scopes over global scopes', async () => {
        mockDb.presentationFiles.get.mockResolvedValue({
            id: 'hp-2',
            name: 'Гимн 2',
            slides: [
                { id: 's0', type: 'normal', order: 0 },
                { id: 's1', type: 'normal', order: 1 },
            ],
        });
        mockDb.audioScopes.where.mockReturnValue({
            equals: () => ({
                toArray: async () => [
                    { id: 'global-sc', isGlobal: true, fileId: 'f-global', startSlideId: 's0', endSlideId: 's1' },
                    { id: 'range-sc', isGlobal: false, fileId: 'f-range', startSlideId: 's0', endSlideId: 's1' },
                ],
            }),
        });

        const slide = {
            id: 'hs-2',
            type: 'hymn',
            hymnPresentationId: 'hp-2',
            sourceSlideId: 's0',
        } as unknown as IHymnSlide;

        const result = await resolveHymnAudioScopes(slide);
        expect(result!.scopes.map((s) => s.id)).toEqual(['range-sc', 'global-sc']);
    });
});
