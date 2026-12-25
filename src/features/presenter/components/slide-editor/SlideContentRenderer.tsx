import React from 'react';
import { ISlide, IBlock, ICanvasSlide, IHymnSlide, IVideoSlide } from '@/core/types/presentation';
import { ITemplate } from '@/core/types/template';
import { ICanvasItem } from '@/core/types/canvas';
import { IStyleLayer } from '@/core/types/style';
import { PresenterSettings } from '@/core/types/settings';
import { Lock } from 'lucide-react';
import { Verse } from '@/core/types/bible';
import { cn } from '@/core/utils/cn';
import { resolveFontFamily } from '@/core/utils/fontResolver';
import { SlideBackground } from '@/features/presenter/components/display/SlideBackground';
import HymnSlideRenderer from '@/features/presenter/components/display/HymnSlideRenderer';
import TimerSlideRenderer from '@/features/presenter/components/display/TimerSlideRenderer';
import VideoSlideRenderer from '@/features/presenter/components/display/VideoSlideRenderer';
import { usePresenterStore } from '@/features/presenter/store/presenterStore';
import { PresentationDataService } from '@/features/presenter/services/PresentationDataService';
import { useLiveQuery } from 'dexie-react-hooks';
import { SlideBibleOverlay, SlideCanvasItemsOverlay } from './SlideContentOverlays';

const formatFontFamily = (family?: string) => {
    if (!family) return 'sans-serif';
    return resolveFontFamily(family).cssFontStack;
};

interface SlideContentRendererProps {
    template?: ITemplate;
    block?: IBlock;
    variables?: Record<string, string | number>;
    lang?: string;
    isPreview?: boolean;
    isPreloading?: boolean;
    className?: string;
    showLockBadge?: boolean;
    backgroundOverride?: IStyleLayer[] | null;
    canvasItems?: ICanvasItem[];
    scale?: number;
    hideOverlays?: boolean;
    slideId?: string;
    slide?: ISlide | null;
    hideCanvasItems?: boolean;
    isMuted?: boolean;
    isProjector?: boolean;
    settings?: PresenterSettings;
    bibleVerses?: Verse[] | null;
    bibleSecondVerse?: Verse | null;
    isTransitioning?: boolean;
    blocksMap?: Map<string, IBlock>;
    templatesMap?: Map<string, ITemplate>;
    isRemote?: boolean;
}

const BASE_WIDTH = 1920;
const BASE_HEIGHT = 1080;

const SlideContentRenderer: React.FC<SlideContentRendererProps> = ({
    template: propTemplate,
    block: propBlock,
    variables = {},
    isPreview = false,
    className,
    showLockBadge = false,
    backgroundOverride,
    canvasItems = [],
    scale = 1,
    hideOverlays = false,
    slideId,
    slide: propSlide,
    hideCanvasItems = false,
    isPreloading = false,
    settings: propSettings,
    isRemote = false,
    isProjector = false,
    isMuted = false
}) => {
    const globalSettings = usePresenterStore(state => state.settings);
    const settings = propSettings || globalSettings;
    const slide = propSlide;

    useLiveQuery(
        () => (!propBlock && slide?.blockId) ? PresentationDataService.getBlock(slide.blockId) : undefined,
        [propBlock, slide?.blockId]
    );
    const dbTemplate = useLiveQuery(
        () => (!propTemplate && slide?.templateId) ? PresentationDataService.getTemplate(slide.templateId) : undefined,
        [propTemplate, slide?.templateId]
    );

    const template = propTemplate || dbTemplate;

    if (slide?.type === 'hymn') {
        return (
            <HymnSlideRenderer
                slide={slide as IHymnSlide}
                scale={scale}
                className={className}
            />
        );
    }

    const ts = template?.textStyle;
    const bg = backgroundOverride || (slide && 'backgroundOverride' in slide ? slide.backgroundOverride : undefined) || template?.background;
    const items = (canvasItems && canvasItems.length > 0)
        ? canvasItems
        : (slide?.type === 'normal' ? (slide as ICanvasSlide).content?.canvasItems : []);

    const isTimer = slide?.type === 'timer' || (slide?.type === 'normal' && Boolean((slide as ICanvasSlide).timerSettings));

    const title = variables.title || (slide?.type === 'normal' ? (slide as ICanvasSlide).content?.variables?.title : undefined) || '';
    const subtitle = variables.subtitle ? String(variables.subtitle) : (slide?.type === 'normal' ? String((slide as ICanvasSlide).content?.variables?.subtitle || '') : '');
    const content = variables.content ? String(variables.content) : (slide?.type === 'normal' ? String((slide as ICanvasSlide).content?.variables?.content || '') : '');

    return (
        <div
            className={cn('relative overflow-hidden origin-top-left', className)}
            style={{
                width: BASE_WIDTH,
                height: BASE_HEIGHT,
                transform: `scale(${scale})`
            }}
        >
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
                {bg ? (
                    <SlideBackground background={bg} isPreview={isPreview} />
                ) : (
                    <div className="absolute inset-0 bg-black transition-colors duration-500" />
                )}
            </div>

            {template?.structure?.layout !== 'blank' && (!items || items.length === 0) && !isTimer && !hideOverlays && slide?.blockId !== 'bible' && (title || subtitle || content) && (
                <div className="relative z-10 w-full h-full flex flex-col items-center justify-center text-center gap-3 p-8">
                    {title && (
                        <h2
                            className="text-3xl leading-tight max-w-2xl font-black tracking-tight line-clamp-2"
                            style={{
                                fontFamily: formatFontFamily(ts?.fontFamily),
                                color: ts?.color || 'white',
                                textShadow: ts?.shadow,
                                textTransform: (ts?.titleTransform || 'uppercase') as React.CSSProperties['textTransform'],
                                fontWeight: ts?.titleWeight || '900',
                            }}
                        >
                            {title}
                        </h2>
                    )}
                    {subtitle && (
                        <p
                            className="text-lg leading-relaxed font-medium tracking-wider uppercase line-clamp-1"
                            style={{
                                fontFamily: formatFontFamily(ts?.fontFamily),
                                color: ts?.subtitleColor || 'var(--color-stone-400)',
                                textShadow: ts?.shadow,
                            }}
                        >
                            {subtitle}
                        </p>
                    )}
                    {content && (
                        <p
                            className="text-base leading-relaxed max-w-xl line-clamp-3"
                            style={{
                                fontFamily: formatFontFamily(ts?.fontFamily),
                                color: ts?.contentColor || 'var(--color-stone-500)',
                            }}
                        >
                            {content}
                        </p>
                    )}
                </div>
            )}

            {slide?.blockId === 'bible' && !hideOverlays && (
                <SlideBibleOverlay slide={slide} slideId={slideId} variables={variables} settings={settings} />
            )}

            {slide?.type === 'normal' && (slide as ICanvasSlide).timerSettings && (
                <div className="absolute inset-0 z-12">
                    <TimerSlideRenderer
                        id={slide.id}
                        settings={(slide as ICanvasSlide).timerSettings!}
                        isPreview={isPreview}
                        isLive={!isPreview && !!slideId && !isPreloading}
                        isProjector={isProjector}
                        isPreloading={isPreloading}
                    />
                </div>
            )}

            {slide?.type === 'video' && (
                <div className="absolute inset-0 z-12">
                    <VideoSlideRenderer
                        slideId={slide.id}
                        settings={(slide as IVideoSlide).videoSettings}
                        isPreview={isPreview}
                        isLive={!isPreview && !isPreloading}
                        isPreloading={isPreloading}
                        isRemote={isRemote}
                        isMuted={isMuted}
                    />
                </div>
            )}

            {showLockBadge && (
                <div className="absolute top-4 right-4 z-20 p-2 bg-black/40 backdrop-blur rounded-xl">
                    <Lock className="w-4 h-4 text-white/50" />
                </div>
            )}

            {!hideCanvasItems && items && items.length > 0 && (
                <SlideCanvasItemsOverlay items={items} isPreview={isPreview} />
            )}
        </div>
    );
};

export default React.memo(SlideContentRenderer);
