import React from 'react';
import { ISlide, IVideoSlide } from '@/core/types';
import { slideThumbnailCache } from '@/features/presenter/services/slideThumbnailCache';

export interface VirtualizedSlidePlaceholderProps {
    slide: ISlide;
    index: number;
    width: number;
}

/**
 * Lightweight matte card shell rendered for offscreen virtualized timeline slots.
 * Keeps zero @dnd-kit hooks, zero IntersectionObservers, and zero 1920x1080 DOM trees,
 * while displaying either a cached static WebP thumbnail (keyed by slide.id), a video
 * posterFrame, or a solid matte card shell so fast scrolling never exposes blank gaps.
 */
export const VirtualizedSlidePlaceholder = React.memo<VirtualizedSlidePlaceholderProps>(({
    slide,
    index,
    width,
}) => {
    const videoPoster = slide.type === 'video' ? (slide as IVideoSlide).videoSettings?.posterFrame : undefined;
    const thumbUrl = slide.thumbnailUrl || videoPoster || slideThumbnailCache.peek(slide.id);

    return (
        <div
            data-slide-block-id={slide.id}
            data-slide-id={slide.id}
            style={{ width, height: 72, flexShrink: 0 }}
            className="flex items-center justify-end pointer-events-none select-none"
            aria-hidden="true"
        >
            <div className="relative w-32 max-w-full aspect-video rounded-[10px] border-2 border-white/5 bg-stone-900 overflow-hidden">
                {thumbUrl ? (
                    <img
                        src={thumbUrl}
                        alt=""
                        className="w-full h-full object-cover"
                        decoding="async"
                    />
                ) : (
                    <div className="w-full h-full bg-stone-900 flex items-center justify-center">
                        <span className="text-[11px] font-mono font-semibold text-stone-600 tabular-nums">
                            {index + 1}
                        </span>
                    </div>
                )}
            </div>
        </div>
    );
});

VirtualizedSlidePlaceholder.displayName = 'VirtualizedSlidePlaceholder';
