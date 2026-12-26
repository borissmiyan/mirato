import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
    computeDirectionalBounds,
    useTimelineViewportWindow,
    LEADING_OVERSCAN_PX,
    TRAILING_OVERSCAN_PX,
    SYMMETRIC_OVERSCAN_PX,
    SCROLL_SETTLE_MS,
} from './useTimelineViewportWindow';
import { slideThumbnailCache } from '@/features/presenter/services/slideThumbnailCache';
import { ThumbnailService } from '@/features/presenter/services/ThumbnailService';
import type { ICanvasSlide } from '@/core/types';

function makeSlide(id: string): ICanvasSlide {
    return {
        id,
        type: 'normal',
        order: 0,
        blockId: 'block-1',
        templateId: 'tpl-1',
        content: { variables: { title: id }, canvasItems: [] },
    };
}

describe('computeDirectionalBounds', () => {
    it('uses symmetric overscan when stationary (direction = 0)', () => {
        const bounds = computeDirectionalBounds(1000, 800, 0);
        expect(bounds).toEqual({
            minX: 1000 - SYMMETRIC_OVERSCAN_PX,
            maxX: 1800 + SYMMETRIC_OVERSCAN_PX,
        });
    });

    it('extends overscan ahead when scrolling right (direction = 1)', () => {
        const bounds = computeDirectionalBounds(1000, 800, 1);
        expect(bounds).toEqual({
            minX: 1000 - TRAILING_OVERSCAN_PX,
            maxX: 1800 + LEADING_OVERSCAN_PX,
        });
    });

    it('extends overscan ahead when scrolling left (direction = -1)', () => {
        const bounds = computeDirectionalBounds(2000, 800, -1);
        expect(bounds).toEqual({
            minX: 2000 - LEADING_OVERSCAN_PX,
            maxX: 2800 + TRAILING_OVERSCAN_PX,
        });
    });
});

describe('useTimelineViewportWindow', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('detects fast scroll direction and clears isFastScrolling after settle delay', () => {
        const el = document.createElement('div');
        Object.defineProperty(el, 'clientWidth', { value: 1000, configurable: true });
        el.scrollLeft = 0;

        vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
            cb(0);
            return 1;
        });
        vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

        const trackRef = { current: { getScrollElement: () => el } };
        const { result, unmount } = renderHook(() => useTimelineViewportWindow(trackRef, 40));

        expect(result.current.isFastScrolling).toBe(false);
        expect(result.current.direction).toBe(0);

        act(() => {
            el.scrollLeft = 400;
            el.dispatchEvent(new Event('scroll'));
        });

        expect(result.current.left).toBe(400);
        expect(result.current.direction).toBe(1);
        expect(result.current.isFastScrolling).toBe(true);

        act(() => {
            vi.advanceTimersByTime(SCROLL_SETTLE_MS + 10);
        });

        expect(result.current.isFastScrolling).toBe(false);
        unmount();
    });
});

describe('slideThumbnailCache.prewarmIdle & peek', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        slideThumbnailCache.clear();
    });

    afterEach(() => {
        slideThumbnailCache.clear();
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('prewarms uncached slides in idle slices and exposes them via peek()', async () => {
        const fakeBlob = new Blob(['webp'], { type: 'image/webp' });
        const genSpy = vi.spyOn(ThumbnailService, 'generateForSlide').mockResolvedValue(fakeBlob);

        const slides = [makeSlide('s-1'), makeSlide('s-2')];
        const cancel = slideThumbnailCache.prewarmIdle(slides, { maxCount: 2, stepDelayMs: 50 });

        expect(slideThumbnailCache.peek('s-1')).toBeNull();

        await vi.advanceTimersByTimeAsync(60);
        expect(genSpy).toHaveBeenCalledTimes(1);
        expect(slideThumbnailCache.peek('s-1')).toBeTruthy();

        await vi.advanceTimersByTimeAsync(60);
        expect(genSpy).toHaveBeenCalledTimes(2);
        expect(slideThumbnailCache.peek('s-2')).toBeTruthy();

        cancel();
    });
});
