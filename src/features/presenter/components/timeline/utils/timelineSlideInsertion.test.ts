import { describe, it, expect } from 'vitest';
import type { ISlide, IMediaItem } from '@/core/types';
import {
    calculateSlideInsertionIndex,
    insertSlidesIntoTimeline,
    createTimerSlide,
    createVideoSlide,
} from './timelineSlideInsertion';

function stubSlide(id: string, order: number): ISlide {
    return {
        id,
        type: 'normal',
        blockId: 'b1',
        templateId: 'blank',
        order,
        content: { variables: {}, canvasItems: [] },
    };
}

describe('timelineSlideInsertion utilities', () => {
    it('calculateSlideInsertionIndex handles customIndex, before/after preview, and append fallback', () => {
        const slides = [stubSlide('s0', 0), stubSlide('s1', 1), stubSlide('s2', 2)];

        expect(calculateSlideInsertionIndex({ slides, customIndex: 1 })).toBe(1);
        expect(calculateSlideInsertionIndex({ slides, previewSlideId: 's1', insertBefore: false })).toBe(2);
        expect(calculateSlideInsertionIndex({ slides, previewSlideId: 's1', insertBefore: true })).toBe(1);
        expect(calculateSlideInsertionIndex({ slides, previewSlideId: 'unknown' })).toBe(3);
    });

    it('insertSlidesIntoTimeline splices slides at target index and normalizes sequential order', () => {
        const base = [stubSlide('a', 0), stubSlide('b', 1)];
        const inserted = insertSlidesIntoTimeline(base, [stubSlide('x', 99), stubSlide('y', 100)], 1);

        expect(inserted.map((s) => s.id)).toEqual(['a', 'x', 'y', 'b']);
        expect(inserted.map((s) => s.order)).toEqual([0, 1, 2, 3]);
    });

    it('createTimerSlide and createVideoSlide build valid default slide structures', () => {
        const timer = createTimerSlide();
        expect(timer.type).toBe('normal');
        if (timer.type === 'normal') {
            expect(timer.timerSettings?.duration).toBe(300);
        }

        const emptyVideo = createVideoSlide(null);
        expect(emptyVideo.type).toBe('video');
        if (emptyVideo.type === 'video') {
            expect(emptyVideo.backgroundOverride).toBeUndefined();
        }

        const media: IMediaItem = {
            id: 'vid-1',
            name: 'Intro.mp4',
            type: 'video',
            path: '/videos/intro.mp4',
            createdAt: 1,
            data: new Blob(['mp4']),
        };
        const boundVideo = createVideoSlide(media);
        expect(boundVideo.type).toBe('video');
        if (boundVideo.type === 'video') {
            expect(boundVideo.videoSettings?.mediaId).toBe('vid-1');
            expect(boundVideo.backgroundOverride?.[0].video?.isFromDb).toBe(true);
        }
    });
});
