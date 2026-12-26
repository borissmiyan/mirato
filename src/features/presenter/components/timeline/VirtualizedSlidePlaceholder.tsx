import React from 'react';
import { ChevronRight } from 'lucide-react';
import { ICanvasSlide, INestedSlide, ISlide, IVideoSlide } from '@/core/types';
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
 * posterFrame, or a solid matte card shell (with master presentation badge & chevron)
 * so fast scrolling never exposes blank gaps or loses nested presentation identity.
 */
export const VirtualizedSlidePlaceholder = React.memo<VirtualizedSlidePlaceholderProps>(({
    slide,
    index,
    width,
}) => {
    const videoPoster = slide.type === 'video' ? (slide as IVideoSlide).videoSettings?.posterFrame : undefined;
    const thumbUrl = slide.thumbnailUrl || videoPoster || slideThumbnailCache.peek(slide.id);
    const masterPresId = slide.type === 'normal'
        ? (slide as ICanvasSlide).masterPresentationId
        : (slide.type === 'nested' ? (slide as INestedSlide).presentationId : undefined);
    const isMaster = slide.blockId === 'master-presentation' || slide.type === 'nested' || Boolean(masterPresId);
    const masterTitle = slide.type === 'normal'
        ? String((slide as ICanvasSlide).content?.variables?.title || slide.name || '')
        : (slide.name || '');

    return (
        <div
            data-slide-block-id={slide.id}
            data-slide-id={slide.id}
            style={{ width, height: 72, flexShrink: 0 }}
            className="flex items-center justify-end pointer-events-none select-none"
            aria-hidden="true"
        >
            <div className={
                isMaster
                    ? 'relative w-32 max-w-full aspect-video rounded-[10px] border-2 border-orange-500/30 bg-stone-900 overflow-hidden'
                    : 'relative w-32 max-w-full aspect-video rounded-[10px] border-2 border-white/5 bg-stone-900 overflow-hidden'
            }>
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

                {isMaster && (
                    <>
                        <div className="absolute top-1 left-1 right-1 flex items-center justify-between gap-1">
                            <div className="px-1.5 py-0.5 rounded-[5px] bg-stone-950 border border-white/10 text-[8px] font-black text-stone-400 tabular-nums leading-none">
                                {slide.order + 1}
                            </div>
                            <div className="w-5 h-5 flex items-center justify-center bg-stone-950 text-stone-300 rounded-[5px] border border-white/15">
                                <ChevronRight className="w-3 h-3" />
                            </div>
                        </div>
                        {masterTitle && (
                            <div className="absolute bottom-1 left-1 right-1 px-1.5 py-0.5 rounded-[5px] bg-orange-950 border border-orange-500/40 text-[7px] font-bold text-orange-300 tracking-tight truncate leading-tight">
                                {masterTitle}
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
});

VirtualizedSlidePlaceholder.displayName = 'VirtualizedSlidePlaceholder';
