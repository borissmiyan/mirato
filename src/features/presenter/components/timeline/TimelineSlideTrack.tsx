import React from 'react';
import type { DragStartEvent, DragOverEvent, DragEndEvent } from '@dnd-kit/core';
import {
    SortableContext,
    horizontalListSortingStrategy
} from '@dnd-kit/sortable';
import { ISlide, IBlock, ITemplate, IPresentationFile, IMediaItem } from '@/core/types';
import { TimelineDroppableZone } from './TimelineDroppableZone';
import { TimelineTrackSkeleton, SkeletonOverlay } from '@/app/components/ModeScreenSkeletons';
import { SortableSlideBlock } from './SortableSlideBlock';
import { TimelineItem } from './hooks/useTimelineLayout';
import TrackContainer, { TrackContainerHandle } from './TrackContainer';
import { getHorizontalTransform } from './utils/horizontalCollisionDetection';
import { cn } from '@/core/utils/cn';
import { isLowPerformanceMode } from '@/core/utils/performanceMode';

const VIRTUALIZE_THRESHOLD = 24;
const VIRTUAL_OVERSCAN_PX = 640;

const EMPTY_PRESENTATIONS_MAP = new Map<string, IPresentationFile>();

interface TimelineSlideTrackProps {
    localSlides: ISlide[];
    visualTimeline: TimelineItem[];
    // Handlers (DndContext now in parent)
    handleDragStart: (event: DragStartEvent) => void;
    handleDragOver: (event: DragOverEvent) => void;
    handleDragEnd: (event: DragEndEvent) => Promise<void>;
    handleDragCancel: () => void;
    handleAddSlide: (blockId: string, e?: React.MouseEvent) => void;
    addPresentationToTimeline: (pid: string, idx?: number) => Promise<void>;
    onAddMediaSlides?: (items: IMediaItem[], index?: number) => void;
    setNativeDropIndex: (idx: number | null) => void;
    trackRef: React.RefObject<TrackContainerHandle | null>;
    activePresentationId: string;
    previewSlideId: string | null;
    liveSlideId: string | null;
    selectedSlideIds: string[];
    selectedPresentationId: string | null;
    isDetached: boolean;
    templatesMap: Map<string, ITemplate>;
    blocksMap: Map<string, IBlock>;
    presentationsMap: Map<string, IPresentationFile>;
    navigationParentSlideId: string | null;
    lang: string;
    setPreviewSlide: (id: string | null, pid?: string, rootId?: string, parentId?: string | null) => void;
    setLiveSlide: (id: string | null, pid?: string, rootId?: string, parentId?: string | null) => void;
    toggleSlideSelection: (id: string, multi?: boolean, range?: boolean, deselect?: boolean, slides?: ISlide[]) => void;
    clearSelection?: () => void;
    toggleSlideExpansion: (id: string) => void;
    setContextMenu: (menu: { x: number; y: number; slideId: string; presentationId: string } | null) => void;
    isSubItemSelected: boolean;
    dragActiveId: string | null;
    audioTrack?: React.ReactNode;
    children?: React.ReactNode;
    onUserScroll?: () => void;
    disabled?: boolean;
    isLoading?: boolean;
}

/**
 * TimelineSlideTrack - Pure layout component for the slide track.
 * The DndContext and DragOverlay are managed by the parent SlideTimeline.
 */
export const TimelineSlideTrack: React.FC<TimelineSlideTrackProps> = React.memo(({
    localSlides,
    visualTimeline,
    handleDragStart,
    handleDragOver,
    handleDragEnd,
    handleDragCancel,
    handleAddSlide,
    addPresentationToTimeline,
    onAddMediaSlides,
    setNativeDropIndex,
    trackRef,
    activePresentationId,
    previewSlideId,
    liveSlideId,
    selectedSlideIds,
    selectedPresentationId,
    isDetached,
    templatesMap,
    blocksMap,
    presentationsMap,
    navigationParentSlideId,
    lang,
    setPreviewSlide,
    setLiveSlide,
    toggleSlideSelection,
    clearSelection,
    toggleSlideExpansion,
    setContextMenu,
    isSubItemSelected,
    dragActiveId,
    audioTrack,
    children,
    onUserScroll,
    disabled,
    isLoading = false,
}) => {
    const handleSelect = React.useCallback((id: string, e?: React.MouseEvent) => {
        const isMod = !!(e?.metaKey || e?.ctrlKey);
        const isAlt = !!e?.altKey;
        const isShift = !!e?.shiftKey;
        const isDeselect = isMod && isAlt;
        toggleSlideSelection(id, isMod && !isAlt, isShift, isDeselect, localSlides);
    }, [toggleSlideSelection, localSlides]);

    const handleTrackClick = React.useCallback((e: React.MouseEvent) => {
        const isNotOnSlide = !(e.target as HTMLElement).closest?.('[data-slide-id]');

        if (isNotOnSlide) {
            if (clearSelection) {
                clearSelection();
            } else {
                toggleSlideSelection('', false, false, true);
            }
        }
    }, [clearSelection, toggleSlideSelection]);

    const selectedSlideIdsRef = React.useRef(selectedSlideIds);
    selectedSlideIdsRef.current = selectedSlideIds;

    const handleContextMenu = React.useCallback((e: React.MouseEvent, id: string) => {
        e.preventDefault();
        if (selectedSlideIdsRef.current && !selectedSlideIdsRef.current.includes(id)) {
            toggleSlideSelection(id, false, false);
        }
        setContextMenu({
            x: e.clientX,
            y: e.clientY,
            slideId: id,
            presentationId: activePresentationId
        });
    }, [setContextMenu, activePresentationId, toggleSlideSelection]);

    const handleAddPresentation = React.useCallback((pid: string, idx?: number) => {
        addPresentationToTimeline(pid, idx);
        setNativeDropIndex(null);
    }, [addPresentationToTimeline, setNativeDropIndex]);

    const sortableIds = React.useMemo(() => localSlides.map(s => s.id), [localSlides]);

    // Horizontal viewport windowing for large timelines (keeps @dnd-kit & audio lane alignment exact)
    const [viewportWindow, setViewportWindow] = React.useState<{ left: number; width: number }>({
        left: 0,
        width: 1600,
    });

    React.useEffect(() => {
        const scrollEl = trackRef.current?.getScrollElement?.();
        if (!scrollEl) return;

        let rafId = 0;
        const updateWindow = () => {
            rafId = 0;
            const nextLeft = scrollEl.scrollLeft;
            const nextWidth = scrollEl.clientWidth || 1600;
            setViewportWindow((prev) =>
                Math.abs(prev.left - nextLeft) < 48 && Math.abs(prev.width - nextWidth) < 48
                    ? prev
                    : { left: nextLeft, width: nextWidth }
            );
        };
        const scheduleUpdate = () => {
            if (!rafId) rafId = window.requestAnimationFrame(updateWindow);
        };

        updateWindow();
        scrollEl.addEventListener('scroll', scheduleUpdate, { passive: true });
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleUpdate) : null;
        ro?.observe(scrollEl);

        return () => {
            if (rafId) window.cancelAnimationFrame(rafId);
            scrollEl.removeEventListener('scroll', scheduleUpdate);
            ro?.disconnect();
        };
    }, [trackRef, localSlides.length]);

    const itemLayoutById = React.useMemo(() => {
        const map = new Map<string, { x: number; width: number }>();
        for (const item of visualTimeline) {
            if (item.id && !map.has(item.id)) {
                map.set(item.id, { x: item.x, width: item.width });
            }
        }
        return map;
    }, [visualTimeline]);

    const slidesContainerRef = React.useRef<HTMLDivElement>(null);
    const prevPositionsRef = React.useRef<Map<string, number>>(new Map());
    const prevExpandedCountRef = React.useRef<number>(localSlides.filter(s => s.isExpanded).length);
    const activeAnimationsRef = React.useRef<Map<string, Animation>>(new Map());
    const mountedSlideIdsRef = React.useRef<Set<string>>(new Set());
    const currentPresIdRef = React.useRef<string>(activePresentationId);

    // Initialize or reset tracking when presentation changes so initial render doesn't animate
    if (currentPresIdRef.current !== activePresentationId) {
        currentPresIdRef.current = activePresentationId;
        mountedSlideIdsRef.current = new Set(localSlides.map(s => s.id));
        prevExpandedCountRef.current = localSlides.filter(s => s.isExpanded).length;
        prevPositionsRef.current.clear();
        activeAnimationsRef.current.forEach(anim => anim.cancel());
        activeAnimationsRef.current.clear();
    } else if (mountedSlideIdsRef.current.size === 0 && localSlides.length > 0) {
        mountedSlideIdsRef.current = new Set(localSlides.map(s => s.id));
        prevExpandedCountRef.current = localSlides.filter(s => s.isExpanded).length;
    }

    // 120Hz ProMotion FLIP animation for slides shifting during drag reordering or add/remove
    // Reads precalculated mathematical positions from visualTimeline to prevent synchronous layout thrashing (forced reflow)
    React.useLayoutEffect(() => {
        const container = slidesContainerRef.current;
        if (!container) return;

        const currentPositions = new Map<string, number>();
        for (const item of visualTimeline) {
            if (item.id) {
                currentPositions.set(item.id, item.x);
            }
        }

        const currentExpandedCount = localSlides.filter(s => s.isExpanded).length;
        const justExpandedNested = currentExpandedCount > prevExpandedCountRef.current;
        prevExpandedCountRef.current = currentExpandedCount;

        const prefersReducedMotion = isLowPerformanceMode() || (typeof window !== 'undefined' &&
            window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

        // Skip FLIP fly-over when expanding a nested presentation/hymn so following expanded blocks
        // never fly across the newly unfolded nested slides; keep smooth FLIP for collapse, drag, add/remove.
        if (prevPositionsRef.current.size === 0 || prefersReducedMotion || justExpandedNested) {
            prevPositionsRef.current = currentPositions;
            return;
        }

        const isDragging = Boolean(dragActiveId);

        // FLIP: Animate slides that shifted position smoothly to the right/left
        for (const [id, currX] of currentPositions.entries()) {
            // Newly added slide animates with its own keyframe (grows up from the bottom)
            const isNew = !mountedSlideIdsRef.current.has(id);
            if (isNew) continue;

            const prevX = prevPositionsRef.current.get(id);
            if (prevX !== undefined && prevX !== currX) {
                const el = container.querySelector<HTMLElement>(`[data-slide-block-id="${id}"]`);
                if (!el) continue;

                const existingAnim = activeAnimationsRef.current.get(id);
                let startVisualX = prevX;

                // Continuous Retargeting: If an animation is already running mid-flight,
                // extract its live in-flight horizontal translation offset before cancelling
                // so the slide smoothly glides from its current visual coordinate without any jump.
                if (existingAnim && existingAnim.playState === 'running') {
                    const currentTx = getHorizontalTransform(el);
                    existingAnim.cancel();
                    activeAnimationsRef.current.delete(id);
                    startVisualX = prevX + currentTx;
                }

                const deltaX = startVisualX - currX;

                // Only animate meaningful shifts (ignore subpixel rounding)
                if (Math.abs(deltaX) > 2) {
                    // Dynamic ProMotion duration scaled to travel distance:
                    // 160ms for small neighbor adjustments, up to 260ms for full-slot moves
                    const duration = isDragging
                        ? Math.max(160, Math.min(260, Math.round(Math.abs(deltaX) * 1.5)))
                        : 380;

                    const anim = el.animate([
                        { transform: `translateX(${deltaX}px)` },
                        { transform: 'translateX(0px)' }
                    ], {
                        duration,
                        easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
                        fill: 'none'
                    });

                    activeAnimationsRef.current.set(id, anim);
                    anim.onfinish = () => {
                        if (activeAnimationsRef.current.get(id) === anim) {
                            activeAnimationsRef.current.delete(id);
                        }
                    };
                }
            }
        }

        prevPositionsRef.current = currentPositions;
    }, [localSlides, visualTimeline, dragActiveId]);

    React.useEffect(() => {
        mountedSlideIdsRef.current = new Set(localSlides.map(s => s.id));
    }, [localSlides]);

    return (
        <div className="flex-1 flex flex-col overflow-hidden relative min-w-0">
            <TrackContainer ref={trackRef} onUserScroll={onUserScroll}>
                <div className="flex flex-col h-full min-w-full">
                    {/* Lane 1: Slides */}
                    <div
                        className={cn(
                            "flex items-center px-4 min-w-full relative",
                            audioTrack ? "flex-1 min-h-0 py-2" : "h-[104px] pt-4 pb-4"
                        )}
                        onClick={handleTrackClick}
                    >
                        <TimelineDroppableZone
                            disabled={!!dragActiveId && dragActiveId !== 'presentation-item-drag'}
                            onAddSlide={handleAddSlide}
                            onAddPresentation={handleAddPresentation}
                            onAddMediaSlides={onAddMediaSlides}
                            visualTimeline={visualTimeline}
                            onNativeDragOver={setNativeDropIndex}
                        />

                        <div ref={slidesContainerRef} className="flex items-center gap-3 relative z-10">
                            <SortableContext
                                items={sortableIds}
                                strategy={horizontalListSortingStrategy}
                            >
                                {localSlides.map((slide, index) => {
                                    const isNew = !mountedSlideIdsRef.current.has(slide.id);
                                    const isThisSelected = selectedSlideIds.includes(slide.id);
                                    const isThisPreview = previewSlideId === slide.id;
                                    const isThisLive = liveSlideId === slide.id;
                                    const isThisNavParent = navigationParentSlideId === slide.id;
                                    const needsExpandedState = Boolean(slide.isExpanded || isThisNavParent);

                                    // Virtualize offscreen slide cards on large timelines while preserving exact layout width
                                    if (
                                        localSlides.length >= VIRTUALIZE_THRESHOLD &&
                                        !isThisSelected &&
                                        !isThisPreview &&
                                        !isThisLive &&
                                        !needsExpandedState &&
                                        dragActiveId !== slide.id
                                    ) {
                                        const layout = itemLayoutById.get(slide.id);
                                        if (layout) {
                                            const minX = viewportWindow.left - VIRTUAL_OVERSCAN_PX;
                                            const maxX = viewportWindow.left + viewportWindow.width + VIRTUAL_OVERSCAN_PX;
                                            if (layout.x + layout.width < minX || layout.x > maxX) {
                                                return (
                                                    <div
                                                        key={slide.id}
                                                        data-slide-block-id={slide.id}
                                                        data-slide-id={slide.id}
                                                        style={{ width: layout.width, height: 72, flexShrink: 0 }}
                                                        aria-hidden="true"
                                                    />
                                                );
                                            }
                                        }
                                    }

                                    return (
                                        <SortableSlideBlock
                                            key={slide.id}
                                            slide={slide}
                                            index={index}
                                            activePresentationId={activePresentationId}
                                            previewSlideId={needsExpandedState ? previewSlideId : (isThisPreview ? slide.id : null)}
                                            selectedPresentationId={needsExpandedState || isThisPreview ? selectedPresentationId : null}
                                            liveSlideId={needsExpandedState ? liveSlideId : (isThisLive ? slide.id : null)}
                                            blocksMap={blocksMap}
                                            templatesMap={templatesMap}
                                            presentationsMap={needsExpandedState ? presentationsMap : EMPTY_PRESENTATIONS_MAP}
                                            navigationParentSlideId={isThisNavParent ? slide.id : null}
                                            lang={lang}
                                            onSelect={handleSelect}
                                            onLive={setLiveSlide}
                                            onContextMenu={handleContextMenu}
                                            onToggleExpansion={toggleSlideExpansion}
                                            isSelected={isThisSelected}
                                            isMultiSelect={selectedSlideIds.length > 1}
                                            isSubItemSelected={isSubItemSelected}
                                            isMultiDragHidden={!!dragActiveId && selectedSlideIds.length > 1 && isThisSelected && slide.id !== dragActiveId}
                                            isNew={isNew}
                                            dragActiveId={dragActiveId === slide.id ? dragActiveId : null}
                                            setContextMenu={setContextMenu}
                                            disabled={disabled}
                                        />
                                    );
                                })}
                            </SortableContext>

                            {/* DragOverlay is now in SlideTimeline */}
                            {children}
                        </div>
                    </div>

                    {/* Lane 2: Audio */}
                    {audioTrack && (
                        <div className="shrink-0 h-[88px] border-t border-white/5 bg-stone-950/20 relative min-w-full px-4 py-2">
                            {audioTrack}
                        </div>
                    )}
                </div>
            </TrackContainer>
            <SkeletonOverlay show={isLoading} className="flex flex-col">
                <TimelineTrackSkeleton expanded={Boolean(audioTrack)} />
            </SkeletonOverlay>
        </div>
    );
});

TimelineSlideTrack.displayName = 'TimelineSlideTrack';
