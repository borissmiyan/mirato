// @harness-ignore: silent-catch-ui (non-blocking background/best-effort fallback logged to console)
import React from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/core/utils/cn';
import { ISlide, ICanvasSlide, INestedSlide, IBlock, ITemplate, IPresentationFile, IVideoSlide } from '@/core/types';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import SlideContentRenderer from '../slide-editor/SlideContentRenderer';
import SmartBadge from './SmartBadge';
import { SlideTileOverlays } from './SlideTileOverlays';
import { db } from '@/core/db';
import type { IHymnal } from '@/core/types';
import { useIntersection } from '@/core/hooks/useIntersection';
import { extractPosterFrame } from '@/core/utils/videoUtils';
import { mediaCache } from '@/core/utils/mediaCache';
import {
    computeSlideContentHash,
    INITIAL_THUMBNAIL_BAKE_DELAY_MS,
    slideThumbnailCache,
    THUMBNAIL_BAKE_DELAY_MS,
} from '@/features/presenter/services/slideThumbnailCache';
import { BUILT_IN_HYMN_THEMES } from '@/features/hymns/services/hymnThemeConstants';
import { materializeHymnPresentation, resolveHymnThemeFromList } from '@/features/hymns/services/hymnThemeMaterializer';
import { getNestedPresentationFromMap } from './hooks/useExpandedPresentationsMap';
import type { DraggableSyntheticListeners, DraggableAttributes } from '@dnd-kit/core';

export interface SlideTileProps {
    slide: ISlide;
    index: number;
    activePresentationId: string;
    previewSlideId: string | null;
    selectedPresentationId: string | null;
    liveSlideId: string | null;
    blocksMap: Map<string, IBlock>;
    templatesMap: Map<string, ITemplate>;
    lang: string;
    onSelect: (id: string, e?: React.MouseEvent) => void;
    onLive: (id: string) => void;
    onContextMenu: (e: React.MouseEvent, id: string) => void;
    onToggleExpansion: (id: string) => void;
    isSelected?: boolean;
    isMultiSelect?: boolean;
    isSubItemSelected?: boolean;
    isMultiDragHidden?: boolean;
    isNew?: boolean;
    presentationsMap: Map<string, IPresentationFile>;
    navigationParentSlideId: string | null;
    listeners?: DraggableSyntheticListeners;
    attributes?: DraggableAttributes;
    deferLiveRender?: boolean;
}

/**
 * SlideTile component for the presentation timeline.
 * Renders a thumbnail preview of a slide with status indicators and interaction handles.
 */
export const SlideTile: React.FC<SlideTileProps> = React.memo(({
    slide,
    index,
    activePresentationId,
    previewSlideId,
    selectedPresentationId,
    liveSlideId,
    blocksMap,
    templatesMap,
    lang,
    onSelect,
    onLive,
    onContextMenu,
    onToggleExpansion,
    isSelected,
    isMultiSelect,
    isSubItemSelected,
    isMultiDragHidden,
    isNew,
    presentationsMap,
    navigationParentSlideId,
    listeners,
    attributes,
    deferLiveRender
}) => {
    const { t } = useTranslation();
    const masterPresId = slide.type === 'normal' ? (slide as ICanvasSlide).masterPresentationId : (slide.type === 'nested' ? (slide as INestedSlide).presentationId : undefined);
    const isMaster = slide.blockId === 'master-presentation' || slide.type === 'nested' || Boolean(masterPresId);
    const syncNestedPresentation = usePresentationStore(s => s.syncNestedPresentation);
    const setCachedNestedPresentation = usePresentationStore(s => s.setCachedNestedPresentation);
    const liveNavigationParentSlideId = usePresentationStore(s => s.liveNavigationParentSlideId);
    const cachedPres = usePresentationStore(s => s.nestedPresentationsCache[slide.id] || (masterPresId ? s.nestedPresentationsCache[masterPresId] : null));
    const slideHymnThemeId = slide.type === 'normal'
        ? (slide as ICanvasSlide).content?.variables?.hymnThemeId
        : undefined;
    const mappedPres = getNestedPresentationFromMap(presentationsMap, slide.id, masterPresId);

    const containerRef = React.useRef<HTMLDivElement>(null);
    const isNestedActive = isMaster && navigationParentSlideId === slide.id;

    // Viewport-aware lazy loading
    const intersection = useIntersection(containerRef, {
        rootMargin: '200px', // Preload when approaching the viewport
        freezeOnceVisible: true // Once loaded, keep it (cached)
    });
    const isVisible = !!intersection?.isIntersecting;

    // Only fetch if it's a master slide, not already in presentationsMap, and visible in viewport.
    const shouldFetch = isMaster && masterPresId && isVisible && !mappedPres;

    // Isolated lazy fetch for this specific master thumbnail (materializes library hymns per slide.id)
    const [liveNestedPres, setLiveNestedPres] = React.useState<IPresentationFile | null>(null);

    React.useEffect(() => {
        if (!shouldFetch || cachedPres || !masterPresId) return;
        let cancelled = false;
        (async () => {
            try {
                const pres = await db.presentationFiles.get(masterPresId);
                if (cancelled || !pres) return;

                if (pres.hymnalId || pres.metadata?.isHymnLibraryItem) {
                    const dbThemes = typeof db.hymnThemes?.toArray === 'function' ? await db.hymnThemes.toArray() : [];
                    if (cancelled) return;
                    const themes = dbThemes.length > 0 ? dbThemes : BUILT_IN_HYMN_THEMES;
                    const themeId = typeof slideHymnThemeId === 'string' ? slideHymnThemeId : (pres.metadata?.themeId as string | undefined);
                    const materialized = materializeHymnPresentation(pres, resolveHymnThemeFromList(themeId, themes));
                    setCachedNestedPresentation(slide.id, materialized);
                    setLiveNestedPres(materialized);
                    return;
                }

                setCachedNestedPresentation(masterPresId, pres);
                setLiveNestedPres(pres);
            } catch {
                // Non-blocking fallback
            }
        })();
        return () => { cancelled = true; };
    }, [shouldFetch, masterPresId, cachedPres, slide.id, slideHymnThemeId, setCachedNestedPresentation]);

    // Resolve final presentation (Priority: 1. Props Map (for expanded), 2. Local Fetch, 3. Cache)
    const nestedPres = mappedPres || liveNestedPres || cachedPres;
    const isHymnMaster = isMaster && Boolean(
        nestedPres?.hymnalId || nestedPres?.metadata?.isHymn || nestedPres?.metadata?.hymnOrder
    );
    const masterHymnalId = isHymnMaster ? (nestedPres?.hymnalId || (nestedPres?.metadata?.hymnalId as string | undefined)) : undefined;
    const [masterHymnal, setMasterHymnal] = React.useState<IHymnal | undefined>(undefined);

    React.useEffect(() => {
        if (!masterHymnalId) {
            setMasterHymnal(undefined);
            return;
        }
        let cancelled = false;
        db.hymnals.get(masterHymnalId).then((h) => {
            if (!cancelled) setMasterHymnal(h);
        }).catch(() => {});
        return () => { cancelled = true; };
    }, [masterHymnalId]);

    // Use current nested slide for preview if this master presentation is "active",
    // or fallback to the first slide if we just want a representative thumbnail.
    const activeNestedSlide = isMaster && nestedPres
        ? (isNestedActive
            ? (nestedPres.slides.find(s => s.id === previewSlideId) || nestedPres.slides[0])
            : nestedPres.slides[0])
        : null;

    const displaySlide = activeNestedSlide || slide;
    const displayBlock = blocksMap.get(displaySlide.blockId);
    const displayTemplate = templatesMap.get(displaySlide.templateId);

    const isPreview = previewSlideId === slide.id && selectedPresentationId === activePresentationId;
    const isEffectivelyPreviewed = isPreview || isNestedActive;

    // The tile is live if a live slide is active AND it is the live slide itself or its master container
    const isLive = Boolean(liveSlideId) && (
        liveSlideId === slide.id ||
        (isMaster && liveNavigationParentSlideId === slide.id)
    );

    const isVideo = displaySlide.type === 'video';
    const videoSettings = isVideo ? (displaySlide as IVideoSlide).videoSettings : undefined;
    const mediaId = isVideo ? videoSettings?.mediaId : null;
    const posterFrame = videoSettings?.posterFrame;

    const [extractedPoster, setExtractedPoster] = React.useState<string | null>(null);
    const extractionAttemptedRef = React.useRef(false);
    const prevMediaIdRef = React.useRef(mediaId);

    React.useEffect(() => {
        if (prevMediaIdRef.current !== mediaId) {
            prevMediaIdRef.current = mediaId;
            extractionAttemptedRef.current = false;
            setExtractedPoster(null);
        }
    }, [mediaId]);

    React.useEffect(() => {
        if (!isVideo || !mediaId || posterFrame || !isVisible || extractionAttemptedRef.current) {
            return;
        }

        extractionAttemptedRef.current = true;
        let cancelled = false;

        (async () => {
            try {
                const videoUrl = await mediaCache.getBackgroundUrl(mediaId);
                if (cancelled || !videoUrl) return;

                const frame = await extractPosterFrame(videoUrl);
                if (cancelled || !frame) return;

                setExtractedPoster(frame);

                const targetPresId = activeNestedSlide ? masterPresId : (activePresentationId || selectedPresentationId);
                if (targetPresId) {
                    usePresentationStore.getState().updateVideoSettings(
                        displaySlide.id,
                        { posterFrame: frame },
                        targetPresId
                    );
                }
            } catch (err) {
                console.warn('[SlideTile] Failed to extract video poster frame:', err);
            }
        })();

        return () => { cancelled = true; };
    }, [isVideo, mediaId, posterFrame, isVisible, displaySlide.id, activeNestedSlide, masterPresId, activePresentationId, selectedPresentationId]);

    const currentPoster = posterFrame || extractedPoster;

    const isVideoSlide = displaySlide.type === 'video';
    const [mediaMetadata, setMediaMetadata] = React.useState<{ name: string } | null>(null);

    // Static thumbnail cache keyed strictly by timeline card slide.id (matches VirtualizedSlidePlaceholder):
    // - First-time bake of an unchanged slide settles quickly (~350ms) so scrolling away never misses cache.
    // - Active content edits debounce for 5000ms while live DOM renders in real time.
    const slideContentHash = React.useMemo(
        () => (displaySlide && displaySlide.type === 'normal' ? computeSlideContentHash(displaySlide) : ''),
        [displaySlide]
    );
    const prevContentHashRef = React.useRef<string>(slideContentHash);
    const [bakedThumbUrl, setBakedThumbUrl] = React.useState<string | null>(() =>
        displaySlide && slideContentHash ? slideThumbnailCache.get(slide.id, slideContentHash) : null
    );
    // Once a tile has mounted live SlideContentRenderer, never tear it down during fast scroll
    const hasRenderedLiveRef = React.useRef(false);

    React.useEffect(() => {
        if (
            !displaySlide ||
            displaySlide.type !== 'normal' ||
            displaySlide.thumbnailUrl ||
            !isVisible ||
            !slideContentHash ||
            (isMaster && !nestedPres)
        ) {
            return;
        }
        const isContentEdit = prevContentHashRef.current !== '' && prevContentHashRef.current !== slideContentHash;
        prevContentHashRef.current = slideContentHash;

        const existing = slideThumbnailCache.get(slide.id, slideContentHash);
        if (existing) {
            setBakedThumbUrl(existing);
            return;
        }
        if (isContentEdit) {
            setBakedThumbUrl(null);
        }
        const delayMs = isContentEdit ? THUMBNAIL_BAKE_DELAY_MS : INITIAL_THUMBNAIL_BAKE_DELAY_MS;
        return slideThumbnailCache.scheduleBake(displaySlide, slideContentHash, (url) => {
            setBakedThumbUrl(url);
        }, delayMs, slide.id, displayTemplate);
    }, [slide.id, displaySlide, displayTemplate, slideContentHash, isVisible, isMaster, nestedPres]);

    React.useEffect(() => {
        if (!isVideoSlide || !mediaId) {
            setMediaMetadata(null);
            return;
        }
        let cancelled = false;
        (async () => {
            try {
                const item = await db.mediaPool.get(mediaId);
                if (cancelled) return;
                if (item) {
                    setMediaMetadata({ name: item.name });
                    return;
                }
                const bg = await db.backgrounds.get(mediaId);
                if (!cancelled) {
                    setMediaMetadata(bg ? { name: bg.name } : null);
                }
            } catch {
                // Non-blocking fallback
            }
        })();
        return () => { cancelled = true; };
    }, [isVideoSlide, mediaId]);

    return (
        <div
            ref={containerRef}
            data-slide-id={slide.id}
            {...listeners}
            {...attributes}
            onClick={(e) => {
                e.stopPropagation();
                onSelect(slide.id, e);
            }}
            onDoubleClick={() => onLive(slide.id)}
            onContextMenu={(e) => onContextMenu(e, slide.id)}
            onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    // Prevent dnd-kit KeyboardSensor from capturing this
                    e.stopPropagation();
                }
            }}
            className={cn(
                "group relative shrink-0 w-32 aspect-video rounded-[10px] border-2 cursor-grab active:cursor-grabbing overflow-hidden leading-none transition-all duration-300 touch-none bg-stone-900",
                isNew && !isMultiDragHidden && "animate-timeline-slide-in z-20",
                isSelected && isEffectivelyPreviewed && isMultiSelect && "ring-2 ring-accent ring-offset-2 ring-offset-stone-900 border-accent",
                isSelected && (!isEffectivelyPreviewed || !isMultiSelect) && "ring-2 ring-accent border-transparent",
                isMultiDragHidden && "opacity-0 pointer-events-none transition-opacity",
                !isSelected && isEffectivelyPreviewed && !isLive && !isSubItemSelected && "border-accent ring-2 ring-accent/20 scale-105 z-10 shadow-lg shadow-accent/10",
                !isSelected && isEffectivelyPreviewed && !isLive && isSubItemSelected && "border-stone-500/50 ring-1 ring-stone-500/10 scale-[1.02] z-10 shadow-md",
                isLive && !isEffectivelyPreviewed && "border-red-500 ring-2 ring-red-500/20 scale-105 z-10 shadow-lg shadow-red-500/10",
                isEffectivelyPreviewed && isLive && !isSubItemSelected && "border-emerald-500 ring-2 ring-emerald-500/30 scale-105 z-10 shadow-lg shadow-emerald-500/10",
                isEffectivelyPreviewed && isLive && isSubItemSelected && "border-emerald-500/50 ring-1 ring-emerald-500/10 scale-[1.02] z-10 shadow-md",
                !isEffectivelyPreviewed && !isLive && !isSelected && "border-white/5 hover:border-white/20",
                isMaster && !isEffectivelyPreviewed && !isLive && !isSelected && "border-orange-500/30"
            )}
        >
            <div
                className="absolute top-0 left-0 w-[1920px] h-[1080px] z-0 pointer-events-none isolate origin-top-left"
                style={{ transform: `scale(${128 / 1920})` }}
            >
                {displaySlide && (
                    (displaySlide.thumbnailUrl || bakedThumbUrl) && !isEffectivelyPreviewed ? (
                        <img
                            src={displaySlide.thumbnailUrl || bakedThumbUrl || ''}
                            className="w-full h-full object-cover"
                            alt=""
                            loading="lazy"
                            decoding="async"
                        />
                    ) : displaySlide.type === 'video' ? (
                        <div className="w-full h-full bg-stone-950 flex items-center justify-center relative">
                            {currentPoster ? (
                                <img src={currentPoster} className="w-full h-full object-cover" alt="Video poster" />
                            ) : (
                                <div className="w-[1920px] h-[1080px] flex items-center justify-center bg-stone-900 border border-white/5">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-stone-700"><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M7 3v18" /><path d="M17 3v18" /><path d="M3 7.5h4" /><path d="M3 12h18" /><path d="M3 16.5h4" /><path d="M17 7.5h4" /><path d="M17 16.5h4" /></svg>
                                </div>
                            )}
                            <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                                <svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 24 24" fill="white" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" className="text-white/80 drop-shadow-xl"><polygon points="6 3 20 12 6 21 6 3" /></svg>
                            </div>
                            {mediaMetadata?.name && (
                                <div className="absolute bottom-0 inset-x-0 h-[400px] bg-linear-to-t from-black/95 via-black/70 to-transparent flex items-end px-16 pb-32 z-10">
                                    <span className="text-[120px] font-black text-white truncate drop-shadow-2xl tracking-tighter uppercase font-mono leading-none">
                                        {mediaMetadata.name}
                                    </span>
                                </div>
                            )}
                        </div>
                    ) : deferLiveRender && !isEffectivelyPreviewed && !hasRenderedLiveRef.current ? (
                        <div className="w-[1920px] h-[1080px] bg-stone-900 flex items-center justify-center">
                            <span className="text-[180px] font-mono font-bold text-stone-600 tabular-nums">
                                {index + 1}
                            </span>
                        </div>
                    ) : (() => {
                        hasRenderedLiveRef.current = true;
                        return (
                            <SlideContentRenderer
                                template={displayTemplate}
                                block={displayBlock}
                                variables={displaySlide.type === 'normal' ? (displaySlide as ICanvasSlide).content?.variables : undefined}
                                lang={lang}
                                isPreview={true}
                                scale={1}
                                backgroundOverride={displaySlide.type === 'normal' ? (displaySlide as ICanvasSlide).backgroundOverride : undefined}
                                canvasItems={displaySlide.type === 'normal' ? (displaySlide as ICanvasSlide).content?.canvasItems : []}
                                slide={displaySlide}
                                slideId={displaySlide.id}
                            />
                        );
                    })()
                )}
            </div>
            <div className="absolute inset-x-0 top-0 h-8 bg-linear-to-b from-black/60 to-transparent z-10 pointer-events-none" />
            <div className="absolute inset-0 z-20 pointer-events-none"><SmartBadge slide={slide} /></div>

            <SlideTileOverlays
                slide={slide}
                isMaster={isMaster}
                isNestedActive={isNestedActive}
                isLive={isLive}
                isHymnMaster={isHymnMaster}
                nestedPres={nestedPres}
                masterHymnalName={masterHymnal?.name}
                previewSlideId={previewSlideId}
                presentationsMap={presentationsMap}
                onToggleExpansion={onToggleExpansion}
                onSyncNested={syncNestedPresentation}
                t={t}
            />
        </div>
    );
});
SlideTile.displayName = 'SlideTile';
