import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
    normalizeHymnTitleForAudioFallback,
    resolveEffectiveHymnAudioTrack,
    synthesizeVirtualHymnScope,
} from './hymnVirtualAudioHelper';
import { IpcService } from '@/core/services/ipcService';
import { db } from '@/core/db';

describe('hymnVirtualAudioHelper', () => {
    const getAvailableVariantsMock = vi.fn();

    beforeEach(() => {
        vi.clearAllMocks();
        vi.restoreAllMocks();
        vi.spyOn(IpcService, 'isElectron').mockReturnValue(true);
        (window as unknown as { electron?: unknown }).electron = {
            ipcRenderer: {
                hymnalAudio: {
                    getAvailableVariants: getAvailableVariantsMock,
                },
            },
        };
    });

    afterEach(() => {
        delete (window as unknown as { electron?: unknown }).electron;
    });

    it('normalizes hymn titles by stripping leading numbers, punctuation, ё->е, and collapsing whitespace', () => {
        expect(normalizeHymnTitleForAudioFallback('  207. Коль славен наш Господь в Сионе!  '))
            .toBe('коль славен наш господь в сионе');
        expect(normalizeHymnTitleForAudioFallback('№55 Всё, что дышит — да хвалит'))
            .toBe('все что дышит да хвалит');
    });

    it('returns native track immediately when present on disk in the requested hymnal', async () => {
        vi.spyOn(db.hymnals, 'get').mockResolvedValue({ id: 'psalmy-siona-ru', name: 'Псалмы Сиона' } as never);
        getAvailableVariantsMock.mockResolvedValueOnce({ minus: true, plus: true });

        const result = await resolveEffectiveHymnAudioTrack('psalmy-siona-ru', 55, 'Я умер за тебя', 'minus');
        expect(result).toEqual({
            fileId: 'hymnal-audio://psalmy-siona-ru/055.ogg',
            variant: 'minus',
            sourceHymnalId: 'psalmy-siona-ru',
            sourceHymnNumber: 55,
            availableVariants: { minus: true, plus: true },
        });
    });

    it('falls back across hymnals by title (prioritizing hymns-of-hope-ru) when native track is missing', async () => {
        vi.spyOn(db.hymnals, 'get').mockResolvedValue({ id: 'psalmy-siona-ru', name: 'Псалмы Сиона' } as never);
        vi.spyOn(db.hymnals, 'toArray').mockResolvedValue([
            { id: 'psalmy-siona-ru', name: 'Псалмы Сиона' },
            { id: 'hymns-of-hope-ru', name: 'Гимны Надежды' },
        ] as never);
        vi.spyOn(db.presentationFiles, 'filter').mockReturnValue({
            toArray: vi.fn().mockResolvedValue([
                {
                    id: 'hop-21',
                    name: '21. Коль славен наш Господь в Сионе!',
                    hymnalId: 'hymns-of-hope-ru',
                    metadata: { hymnOrder: 21 },
                },
            ]),
        } as never);

        getAvailableVariantsMock.mockImplementation(async (hymnalId: string, num: number) => {
            if (hymnalId === 'hymns-of-hope-ru' && num === 21) {
                return { minus: true, plus: false };
            }
            return { minus: false, plus: false };
        });

        const result = await resolveEffectiveHymnAudioTrack(
            'psalmy-siona-ru',
            207,
            'Коль славен наш Господь в Сионе',
            'minus'
        );

        expect(result).toEqual({
            fileId: 'hymnal-audio://hymns-of-hope-ru/021.ogg',
            variant: 'minus',
            sourceHymnalId: 'hymns-of-hope-ru',
            sourceHymnNumber: 21,
            availableVariants: { minus: true, plus: false },
        });
    });

    it('synthesizes a virtual IAudioScope covering all slides of a hymn presentation', async () => {
        vi.spyOn(db.hymnals, 'get').mockResolvedValue({ id: 'psalmy-siona-ru', name: 'Псалмы Сиона' } as never);
        getAvailableVariantsMock.mockResolvedValueOnce({ minus: true, plus: true });

        const scope = await synthesizeVirtualHymnScope(
            {
                id: 'pres-55',
                name: '55. Я умер за тебя',
                hymnalId: 'psalmy-siona-ru',
                metadata: { hymnOrder: 55 },
            },
            [{ id: 's1' }, { id: 's2' }, { id: 's3' }] as never,
            { idPrefix: 'hymn-direct', variant: 'plus' }
        );

        expect(scope).toMatchObject({
            id: 'hymn-direct:pres-55:plus',
            presentationId: 'pres-55',
            startSlideId: 's1',
            endSlideId: 's3',
            fileId: 'hymnal-audio://psalmy-siona-ru/plus/055.ogg',
            fileName: '55. Я умер за тебя (+).ogg',
            audioVariant: 'plus',
        });
    });
});
