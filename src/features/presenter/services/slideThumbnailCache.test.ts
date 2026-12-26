import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
    computeSlideContentHash,
    slideThumbnailCache,
    THUMBNAIL_BAKE_DELAY_MS,
} from './slideThumbnailCache';
import { ThumbnailService } from './ThumbnailService';
import type { ICanvasSlide } from '@/core/types';

function makeSlide(title: string): ICanvasSlide {
    return {
        id: 'slide-1',
        type: 'normal',
        order: 0,
        blockId: 'block-1',
        templateId: 'tpl-1',
        content: {
            variables: { title },
            canvasItems: [],
        },
    };
}

describe('slideThumbnailCache', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        slideThumbnailCache.clear();
    });

    afterEach(() => {
        slideThumbnailCache.clear();
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('produces stable hashes for identical slides and different hashes when content changes', () => {
        const a = computeSlideContentHash(makeSlide('Hello'));
        const b = computeSlideContentHash(makeSlide('Hello'));
        const c = computeSlideContentHash(makeSlide('World'));

        expect(a).toBe(b);
        expect(a).not.toBe(c);
    });

    it('debounces thumbnail baking by 5 seconds and only bakes once changes stop', async () => {
        const fakeBlob = new Blob(['webp'], { type: 'image/webp' });
        const genSpy = vi.spyOn(ThumbnailService, 'generateForSlide').mockResolvedValue(fakeBlob);
        const onReady = vi.fn();

        const slideV1 = makeSlide('Edit 1');
        const slideV2 = makeSlide('Edit 2');

        slideThumbnailCache.scheduleBake(slideV1, computeSlideContentHash(slideV1), onReady);
        await vi.advanceTimersByTimeAsync(3000);
        expect(genSpy).not.toHaveBeenCalled();

        // User keeps editing — resets the 5s debounce timer
        slideThumbnailCache.scheduleBake(slideV2, computeSlideContentHash(slideV2), onReady);
        await vi.advanceTimersByTimeAsync(3000);
        expect(genSpy).not.toHaveBeenCalled();

        // 5s since last edit elapses — bakes once for final version
        await vi.advanceTimersByTimeAsync(THUMBNAIL_BAKE_DELAY_MS - 3000);
        expect(genSpy).toHaveBeenCalledTimes(1);
        expect(genSpy).toHaveBeenCalledWith(slideV2, 256, 144);
        expect(onReady).toHaveBeenCalledTimes(1);

        // Subsequent lookup with same hash hits cache immediately without re-baking
        const cached = slideThumbnailCache.get(slideV2.id, computeSlideContentHash(slideV2));
        expect(cached).toBeTruthy();
    });
});
