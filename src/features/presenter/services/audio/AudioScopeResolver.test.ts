import { describe, it, expect, vi } from 'vitest';
import { findActiveScope } from './AudioScopeResolver';
import { cleanupMediaElement } from './AudioFadeUtils';
import { IAudioScope, ISlide } from '@/core/types';

vi.mock('../hymnAudioResolver', () => ({
    resolveHymnAudioScopes: vi.fn(async () => null),
}));

const makeSlide = (id: string, order: number): ISlide => ({
    id,
    type: 'normal',
    order,
    blockId: 'default',
    templateId: 'default',
    content: { variables: {}, canvasItems: [] },
} as ISlide);

describe('AudioScopeResolver & AudioFadeUtils', () => {
    const slides: ISlide[] = [makeSlide('s0', 0), makeSlide('s1', 1), makeSlide('s2', 2), makeSlide('s3', 3)];

    const scope12: IAudioScope = {
        id: 'scope-1-2',
        presentationId: 'pres-1',
        fileId: 'audio-1',
        fileName: 'Worship.ogg',
        startSlideId: 's1',
        endSlideId: 's2',
        volume: 0.75,
        loop: true,
        crossfadeSettings: { fadeInDuration: 1, fadeOutDuration: 1 },
    };

    it('resolves the active audio scope for slides inside [startSlideId..endSlideId] and returns null outside', async () => {
        expect(await findActiveScope('s0', slides, [scope12])).toBeNull();
        expect((await findActiveScope('s1', slides, [scope12]))?.id).toBe('scope-1-2');
        expect((await findActiveScope('s2', slides, [scope12]))?.id).toBe('scope-1-2');
        expect(await findActiveScope('s3', slides, [scope12])).toBeNull();
    });

    it('returns null safely for unknown slide IDs', async () => {
        expect(await findActiveScope('missing-slide', slides, [scope12])).toBeNull();
    });

    it('cleans up HTMLAudioElement resources safely without throwing', () => {
        const audio = document.createElement('audio');
        audio.pause = vi.fn();
        audio.load = vi.fn();
        audio.src = 'blob:http://localhost/test-audio';

        cleanupMediaElement(audio);
        expect(audio.pause).toHaveBeenCalled();
        expect(audio.getAttribute('src')).toBe('');
    });
});
