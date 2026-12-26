import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render } from '@testing-library/react';
import { VirtualizedSlidePlaceholder } from './VirtualizedSlidePlaceholder';
import { computeSlideContentHash, slideThumbnailCache } from '@/features/presenter/services/slideThumbnailCache';
import { ThumbnailService } from '@/features/presenter/services/ThumbnailService';
import type { ICanvasSlide, IVideoSlide } from '@/core/types';

function makeCanvasSlide(id: string, title: string): ICanvasSlide {
    return {
        id,
        type: 'normal',
        order: 0,
        blockId: 'block-1',
        templateId: 'tpl-1',
        content: { variables: { title }, canvasItems: [] },
    };
}

describe('VirtualizedSlidePlaceholder cache-key contract', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        slideThumbnailCache.clear();
    });

    afterEach(() => {
        slideThumbnailCache.clear();
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('hits cached WebP thumbnail for master slides baked under timeline slide.id even when displaySlide.id differs', async () => {
        const fakeBlob = new Blob(['webp'], { type: 'image/webp' });
        vi.spyOn(ThumbnailService, 'generateForSlide').mockResolvedValue(fakeBlob);

        const masterCardSlide = makeCanvasSlide('master-card-1', 'Hymn Card');
        const nestedFirstSlide = makeCanvasSlide('nested-inner-slide-1', 'Verse 1');
        const hash = computeSlideContentHash(nestedFirstSlide);

        // Writer (SlideTile) bakes nestedFirstSlide under masterCardSlide.id
        slideThumbnailCache.scheduleBake(nestedFirstSlide, hash, () => {}, 50, masterCardSlide.id);
        await vi.advanceTimersByTimeAsync(60);

        const { container } = render(
            <VirtualizedSlidePlaceholder slide={masterCardSlide} index={3} width={140} />
        );

        const img = container.querySelector('img');
        expect(img).not.toBeNull();
        expect(img?.getAttribute('src')).toBeTruthy();
    });

    it('renders video posterFrame immediately without falling back to slide index number', () => {
        const videoSlide: IVideoSlide = {
            id: 'vid-1',
            type: 'video',
            order: 1,
            blockId: 'video',
            templateId: '',
            videoSettings: {
                mediaId: 'media-1',
                scaling: 'cover',
                strategy: 'auto',
                speed: 1,
                volume: 1,
                loop: false,
                muted: false,
                posterFrame: 'data:image/jpeg;base64,abc123',
            },
        };

        const { container } = render(
            <VirtualizedSlidePlaceholder slide={videoSlide} index={5} width={140} />
        );

        const img = container.querySelector('img');
        expect(img?.getAttribute('src')).toBe('data:image/jpeg;base64,abc123');
    });
});
