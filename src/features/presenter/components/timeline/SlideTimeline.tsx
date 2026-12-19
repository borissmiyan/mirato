import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { useShallow } from 'zustand/react/shallow';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db';
import { CustomHymnStackIcon, CustomSlideStackIcon } from '@/shared/ui/SlideIcons';
import { ICanvasSlide, INestedSlide, ISlide, IPresentationFile } from '@/core/types';
import { useModalStore } from '@/core/store/modalStore';
import { useAtom, useSetAtom } from 'jotai';
import { appModeAtom, isTimelineHoveredAtom, latestInteractionAreaAtom, selectedCanvasItemIdsAtom, selectedTransitionSlideIdAtom, slideDesignPanelOpenAtom } from '@/core/store/uiAtoms';
import { liveBroadcastModeAtom } from '@/core/store/liveSyncAtoms';
import { DndContext, DragOverlay, MeasuringStrategy, DropAnimation } from '@dnd-kit/core';
import { TrackContainerHandle } from './TrackContainer';

// Modularized Components & Hooks
import { useTimelineLayout } from './hooks/useTimelineLayout';
import { useTimelineOperations } from './hooks/useTimelineOperations';
import { useMetadata } from '@/features/presenter/hooks/useMetadata';
import { useExpandedPresentationsMap, getNestedPresentationFromMap } from './hooks/useExpandedPresentationsMap';
import { useTimelineDragAndDrop } from './hooks/useTimelineDragAndDrop';
import { useTimelineShortcuts } from './hooks/useTimelineShortcuts';
import { useTimelineLiveSync } from './hooks/useTimelineLiveSync';
import { TimelineContextMenu } from './TimelineContextMenu';
import { TimelineToolbar } from './TimelineToolbar';
import { TimelineTrackHeaders } from './TimelineTrackHeaders';
import { TimelineSlideTrack } from './TimelineSlideTrack';
import { TimelineDragOverlayContent } from './TimelineDragOverlayContent';
import AudioTrack from './AudioTrack';
import { LiveMediaToolbar } from '../display/LiveMediaToolbar';

import { horizontalCollisionDetection } from './utils/horizontalCollisionDetection';
import { isForceSkeletonMode } from '@/app/components/ModeScreenSkeletons';
import { cn } from '@/core/utils/cn';

const EMPTY_SLIDES: ISlide[] = [];

interface SlideTimelineProps {
    openProjector?: () => Promise<void>;
    isOpen?: boolean;
    timelineMode?: 'hidden' | 'compact' | 'expanded';
}

const SlideTimeline: React.FC<SlideTimelineProps> = ({ openProjector, isOpen = true, timelineMode = 'expanded' }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language?.substring(0, 2) || 'en';
    
    // Store State & Actions (Single shallow subscription)
    const {
        setPreviewSlide, setLiveSlide, updatePresentationSlides, updateSlideBackground,
        toggleSlideExpansion, duplicateSlide, duplicateSlides, removeSlide, removeSlides,
        addPresentationToTimeline, setSelectedSlideIds, toggleSlideSelection, clearSelection,
        copySlides, pasteSlides, selectAudioScope, takeSnapshot,
        activePresentationId, previewSlideId, liveSlideId, selectedSlideIds,
        selectedPresentationId, selectedPresentation, navigationParentSlideId,
        activePresentation, pasteAudioScope, selectedAudioId,
        copyAudioScope, duplicateAudioScope,
    } = usePresentationStore(useShallow(s => ({
        setPreviewSlide: s.setPreviewSlide, setLiveSlide: s.setLiveSlide,
        updatePresentationSlides: s.updatePresentationSlides, updateSlideBackground: s.updateSlideBackground,
        toggleSlideExpansion: s.toggleSlideExpansion, duplicateSlide: s.duplicateSlide,
        duplicateSlides: s.duplicateSlides, removeSlide: s.removeSlide, removeSlides: s.removeSlides,
        addPresentationToTimeline: s.addPresentationToTimeline, setSelectedSlideIds: s.setSelectedSlideIds,
        toggleSlideSelection: s.toggleSlideSelection, clearSelection: s.clearSelection,
        copySlides: s.copySlides, pasteSlides: s.pasteSlides, selectAudioScope: s.selectAudioScope,
        takeSnapshot: s.takeSnapshot, activePresentationId: s.activePresentationId,
        previewSlideId: s.previewSlideId, liveSlideId: s.liveSlideId,
        selectedSlideIds: s.selectedSlideIds, selectedPresentationId: s.selectedPresentationId,
        selectedPresentation: s.selectedPresentation, navigationParentSlideId: s.navigationParentSlideId,
        activePresentation: s.activePresentation, pasteAudioScope: s.pasteAudioScope,
        selectedAudioId: s.selectedAudioScopeId, copyAudioScope: s.copyAudioScope,
        duplicateAudioScope: s.duplicateAudioScope,
    })));

    const openModal = useModalStore(s => s.openModal);
    const trackRef = useRef<TrackContainerHandle>(null);

    // UI State Atoms
    const [appMode] = useAtom(appModeAtom);
    const setLiveBroadcastMode = useSetAtom(liveBroadcastModeAtom);
    const [isTimelineHovered, setIsHovered] = useAtom(isTimelineHoveredAtom);
    const isTimelineHoveredRef = useRef(false);
    const [selectedTransId, setTransEditId] = useAtom(selectedTransitionSlideIdAtom);
    const [designPanelOpen] = useAtom(slideDesignPanelOpenAtom);
    const setLatestArea = useSetAtom(latestInteractionAreaAtom);
    const setSelectedCanvasItemIds = useSetAtom(selectedCanvasItemIdsAtom);

    const blurDesignPanelInput = useCallback(() => {
        const active = document.activeElement;
        if (active instanceof HTMLElement && active.closest('[data-slide-design-panel="true"]')) {
            active.blur();
        }
    }, []);

    // Local State
    const [contextMenu, setContextMenu] = useState<{ x: number; y: number; slideId: string; presentationId: string } | null>(null);
    const [nativeDropIndex, setNativeDropIndex] = useState<number | null>(null);
    const [localSlides, setLocalSlides] = useState<ISlide[]>(() => activePresentation?.slides || []);
    const localSlidesRef = useRef(localSlides);
    useEffect(() => {
        localSlidesRef.current = localSlides;
    }, [localSlides]);
    const [autoFollow, setAutoFollow] = useState(true);
    
    // Refs for optimization
    const dragActiveRef = useRef(false);

    useEffect(() => {
        isTimelineHoveredRef.current = isTimelineHovered;
    }, [isTimelineHovered]);

    const isSubItemSelected = !!selectedTransId || !!selectedAudioId;
    const isDetached = previewSlideId !== null && liveSlideId !== null && previewSlideId !== liveSlideId;

    // Database Queries
    const dbPresentation = useLiveQuery(
        () => activePresentationId ? db.presentationFiles.get(activePresentationId) : undefined,
        [activePresentationId]
    );
    const rawPresentation = useMemo(
        () => (activePresentation?.id === activePresentationId ? activePresentation : dbPresentation),
        [activePresentation, dbPresentation, activePresentationId]
    );
    // Keep presentation & hymns timelines isolated when switching modes
    const presentation = useMemo(() => {
        if (!rawPresentation) return undefined;
        const isHymnPres = Boolean(rawPresentation.hymnalId || rawPresentation.metadata?.isHymnLibraryItem);
        const isLibraryOnlyHymn = isHymnPres && !rawPresentation.serviceId;
        if (appMode === 'hymns' && !isHymnPres) return undefined;
        if (appMode === 'presentation' && isLibraryOnlyHymn && !navigationParentSlideId) return undefined;
        return rawPresentation;
    }, [rawPresentation, appMode, navigationParentSlideId]);
    const presentationHymnal = useLiveQuery(() => (presentation?.hymnalId ? db.hymnals.get(presentation.hymnalId) : undefined), [presentation?.hymnalId]);
    const isBuiltInHymnReadOnly = Boolean(
        !presentation?.serviceId &&
        (presentation?.hymnalId || presentation?.metadata?.isHymnLibraryItem) &&
        presentationHymnal?.isBuiltIn !== false
    );
    const presentationSlides = presentation?.slides ?? EMPTY_SLIDES;
    useEffect(() => {
        if (!dragActiveRef.current) setLocalSlides(presentationSlides);
    }, [presentationSlides]);

    const presentationsMap = useExpandedPresentationsMap(
        presentationSlides,
        navigationParentSlideId
    );

    // Metadata
    const { blocksMap, templatesMap, templates } = useMetadata();

    // Custom Hooks Logic Extraction
    const { visualTimeline } = useTimelineLayout({
        slides: presentationSlides,
        activePresentationId,
        presentationsMap
    });

    const {
        handleAddSlide,
        handleAddTimer,
        handleAddVideo,
        handleAddMediaSlides,
        handleRestoreTemplateBg,
        handleApplyBgToAll
    } = useTimelineOperations({
        activePresentationId,
        presentation,
        slides: presentationSlides,
        previewSlideId,
        templatesMap,
        blocksMap,
        templates,
        t,
        updatePresentationSlides,
        setPreviewSlide,
        updateSlideBackground,
        openModal
    });

    const {
        activeId,
        droppingId,
        handleDropComplete,
        sensors,
        handleDragStart,
        handleDragOver,
        handleDragEnd,
        handleDragCancel
    } = useTimelineDragAndDrop({
        activePresentationId,
        slides: presentation?.slides || [],
        localSlides,
        setLocalSlides,
        selectedSlideIds,
        trackRef,
        dragActiveRef,
        updatePresentationSlides,
        addPresentationToTimeline,
        takeSnapshot,
        disabled: isBuiltInHymnReadOnly
    });

    const timelineDropAnimation: DropAnimation = React.useMemo(() => ({
        duration: 220,
        easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
        sideEffects: () => () => { handleDropComplete(); },
    }), [handleDropComplete]);

    const noop = useCallback(() => {}, []);
    const asyncNoopVoid = useCallback(async () => {}, []);
    const asyncNoopStr = useCallback(async () => undefined, []);

    useTimelineShortcuts({
        activePresentationId,
        slides: presentation?.slides || [],
        selectedSlideIds,
        selectedAudioScopeId: selectedAudioId,
        previewSlideId,
        isTimelineHoveredRef,
        copySlides,
        pasteSlides: isBuiltInHymnReadOnly ? noop : pasteSlides,
        duplicateSlides: isBuiltInHymnReadOnly ? noop : duplicateSlides,
        duplicateSlide: isBuiltInHymnReadOnly ? noop : duplicateSlide,
        removeSlides: isBuiltInHymnReadOnly ? noop : removeSlides,
        removeSlide: isBuiltInHymnReadOnly ? noop : removeSlide,
        copyAudioScope,
        pasteAudioScope: isBuiltInHymnReadOnly ? asyncNoopVoid : pasteAudioScope,
        duplicateAudioScope: isBuiltInHymnReadOnly ? asyncNoopStr : duplicateAudioScope,
        setSelectedSlideIds,
        setLiveSlide,
        clearSelection
    });

    // Synchronization Effects
    useEffect(() => {
        if (appMode === 'presentation') {
            setAutoFollow(true);
        }
    }, [appMode]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            const active = document.activeElement;
            if (active && (
                active.tagName === 'INPUT' ||
                active.tagName === 'TEXTAREA' ||
                active.getAttribute('contenteditable') === 'true'
            )) return;

            if (['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
                setAutoFollow(true);
            }
        };
        window.addEventListener('keydown', handleKeyDown, true);
        return () => window.removeEventListener('keydown', handleKeyDown, true);
    }, []);

    // Encapsulated Live & Preview Synchronization to Secondary Display / Projector
    useTimelineLiveSync({
        appMode,
        liveSlideId,
        previewSlideId,
        activePresentationId,
        selectedPresentationId,
        activePresentation,
        selectedPresentation,
        visualTimeline,
        navigationParentSlideId,
    });

    const lastScrolledPreviewIdRef = useRef<string | null>(null);

    useEffect(() => {
        // Critical: Never auto-scroll timeline while dragging or dropping slides, and only scroll
        // when previewSlideId or navigationParentSlideId actually changes.
        if (activeId || droppingId) return;
        if (!previewSlideId) return;
        const scrollKey = `${previewSlideId}:${navigationParentSlideId || ''}`;
        if (lastScrolledPreviewIdRef.current === scrollKey) return;
        lastScrolledPreviewIdRef.current = scrollKey;

        let targetId = previewSlideId;
        
        if (navigationParentSlideId) {
            const parentSlide = localSlidesRef.current.find(s => s.id === navigationParentSlideId);
            const masterId = parentSlide?.type === 'normal' 
                ? (parentSlide as ICanvasSlide).masterPresentationId 
                : (parentSlide?.type === 'nested' ? (parentSlide as INestedSlide).presentationId : undefined);
            
            if (masterId && parentSlide) {
                const nestedPres = getNestedPresentationFromMap(presentationsMap, parentSlide.id, masterId);
                if (nestedPres && nestedPres.slides.length > 0 && nestedPres.slides[0].id === previewSlideId) {
                    targetId = navigationParentSlideId;
                }
            }
        }
        
        trackRef.current?.scrollToSlide(targetId, navigationParentSlideId || undefined);
    }, [autoFollow, previewSlideId, activeId, droppingId, navigationParentSlideId, presentationsMap]);

    const handleSelect = useCallback((id: string, multi?: boolean, range?: boolean, deselect?: boolean, slides?: ISlide[]) => {
        if (deselect) {
            toggleSlideSelection(id, false, false, true);
        } else if (multi || range) {
            toggleSlideSelection(id, multi, range, false, slides || localSlidesRef.current);
        } else {
            setPreviewSlide(id, activePresentationId || undefined, undefined, undefined, undefined, true);
        }
        setTransEditId(null);
        selectAudioScope(null);
        setSelectedCanvasItemIds([]);
        setAutoFollow(true);
    }, [toggleSlideSelection, setPreviewSlide, activePresentationId, setTransEditId, selectAudioScope, setSelectedCanvasItemIds]);

    const handleLive = useCallback(async (id: string | null, pid?: string, rootId?: string, parentId?: string | null) => {
        if (!id) {
            setLiveSlide(null);
            return;
        }
        setLiveBroadcastMode('presentation');
        const item = visualTimeline.find(i => i.id === id);
        if (item?.slide?.blockId === 'master-presentation') {
            const masterPresId = item.slide.type === 'normal'
                ? (item.slide as ICanvasSlide).masterPresentationId
                : (item.slide.type === 'nested' ? (item.slide as INestedSlide).presentationId : undefined);
            const nestedPres = getNestedPresentationFromMap(presentationsMap, item.slide.id, masterPresId);
            if (nestedPres && nestedPres.slides.length > 0) {
                const firstNestedId = nestedPres.slides[0].id;
                usePresentationStore.getState().setCachedNestedPresentation(item.slide.id, nestedPres);
                await setPreviewSlide(firstNestedId, nestedPres.id, activePresentationId || undefined, item.slide.id);
                setLiveSlide(firstNestedId, nestedPres.id, activePresentationId || undefined, item.slide.id, activePresentationId || undefined);
                if (openProjector) await openProjector();
                return;
            }
        }
        if (item) {
             setLiveSlide(id, item.presentationId, activePresentationId || undefined, item.parentSlideId || null, activePresentationId || undefined);
        } else {
             setLiveSlide(id, pid, rootId, parentId);
        }
        if (openProjector) await openProjector();
    }, [setPreviewSlide, setLiveSlide, setLiveBroadcastMode, openProjector, visualTimeline, activePresentationId, presentationsMap]);

    // Height calculation: compact mode is 168px (64px header + 16px top + 72px slide + 16px bottom), expanded is 308px
    const timelineHeight = timelineMode === 'compact' ? 168 : 308;

    const isVisible = isOpen && timelineMode !== 'hidden';
    // When hidden, completely unmount from DOM to eliminate all background CPU, timers, and listener load
    if (!isVisible) return null;

    return (
        <div
            data-timeline-root
 className="absolute bottom-0 left-0 right-0 bg-stone-900 border-t border-white/5 flex flex-col z-30 transition-[height,padding] duration-250 ease-out will-change-transform animate-in slide-in-from-bottom pointer-events-auto"
            style={{ height: timelineHeight, paddingRight: designPanelOpen ? 320 : 0 }}
            onPointerDown={() => {
                blurDesignPanelInput();
                setLatestArea('timeline');
                setAutoFollow(false);
            }}
            onMouseEnter={() => {
                blurDesignPanelInput();
                setIsHovered(true);
            }}
            onMouseLeave={() => setIsHovered(false)}
        >
            <TimelineToolbar
                t={t}
                slideCount={localSlides.length}
                isDetached={isDetached}
                appMode={appMode}
                handleAddSlide={handleAddSlide}
                handleAddTimer={handleAddTimer}
                handleAddVideo={handleAddVideo}
                openModal={openModal}
            />

            <div className="flex bg-stone-950/20 overflow-hidden flex-1 relative min-w-0">
                <TimelineTrackHeaders t={t} hasSlides={localSlides.length > 0} type={timelineMode === 'compact' ? 'slides' : 'both'} />
                
                <DndContext
                    sensors={sensors}
                    collisionDetection={horizontalCollisionDetection}
                    autoScroll={false}
                    measuring={{
                        droppable: {
                            strategy: MeasuringStrategy.WhileDragging,
                        },
                    }}
                    onDragStart={handleDragStart}
                    onDragOver={handleDragOver}
                    onDragEnd={handleDragEnd}
                    onDragCancel={handleDragCancel}
                >
                    <TimelineSlideTrack
                        disabled={!activePresentationId || isBuiltInHymnReadOnly}
                        isLoading={Boolean(activePresentationId && !rawPresentation) || isForceSkeletonMode()}
                        localSlides={localSlides}
                        visualTimeline={visualTimeline}
                        handleDragStart={handleDragStart}
                        handleDragOver={handleDragOver}
                        handleDragEnd={handleDragEnd}
                        handleDragCancel={handleDragCancel}
                        handleAddSlide={handleAddSlide}
                        addPresentationToTimeline={addPresentationToTimeline}
                        onAddMediaSlides={handleAddMediaSlides}
                        setNativeDropIndex={setNativeDropIndex}
                        trackRef={trackRef}
                        onUserScroll={() => setAutoFollow(false)}
                        activePresentationId={activePresentationId}
                        previewSlideId={previewSlideId}
                        liveSlideId={liveSlideId}
                        selectedSlideIds={selectedSlideIds}
                        selectedPresentationId={selectedPresentationId}
                        isDetached={isDetached}
                        templatesMap={templatesMap}
                        blocksMap={blocksMap}
                        presentationsMap={presentationsMap}
                        navigationParentSlideId={navigationParentSlideId}
                        lang={lang}
                        setPreviewSlide={setPreviewSlide}
                        setLiveSlide={handleLive}
                        toggleSlideSelection={handleSelect}
                        clearSelection={clearSelection}
                        toggleSlideExpansion={toggleSlideExpansion}
                        setContextMenu={setContextMenu}
                        isSubItemSelected={isSubItemSelected}
                        dragActiveId={activeId || droppingId}
                        audioTrack={timelineMode === 'expanded' && localSlides.length > 0 ? <AudioTrack visualTimeline={visualTimeline} readOnly={isBuiltInHymnReadOnly} /> : null}
                    >
                        {nativeDropIndex === localSlides.length && (
                            <div className="w-32 h-[72px] shrink-0 rounded-xl relative overflow-hidden transition-all duration-300 transform animate-in zoom-in-95 opacity-80 outline-dashed outline-2 outline-accent outline-offset-1 flex items-center justify-center bg-accent/20 shadow-[0_0_15px_rgba(var(--accent-rgb, 147, 51, 234),0.2)]">
                                <CustomSlideStackIcon className="w-8 h-8 text-accent animate-pulse" />
                            </div>
                        )}
                    </TimelineSlideTrack>

                    {createPortal(
                        <DragOverlay 
                            zIndex={9999}
                            dropAnimation={timelineDropAnimation}
                        >
                            <TimelineDragOverlayContent
                                activeId={activeId}
                                selectedSlideIds={selectedSlideIds}
                                localSlides={localSlides}
                                templatesMap={templatesMap}
                                blocksMap={blocksMap}
                                lang={lang}
                            />
                        </DragOverlay>,
                        document.body
                    )}
                </DndContext>
            </div>

            {/* Lane 3: Live Media Toolbar (Only in expanded mode when video is live) */}
            {timelineMode === 'expanded' && (() => {
                const liveItem = liveSlideId ? visualTimeline.find(item => item.id === liveSlideId) : null;
                return (
                    <LiveMediaToolbar 
                        liveSlide={liveItem?.slide} 
                        presentationId={liveItem?.presentationId} 
                    />
                );
            })()}

            {localSlides.length === 0 && (
                <div className="absolute inset-0 top-10 flex items-center justify-center gap-3 text-stone-500 pointer-events-none select-none">
                    {appMode === 'hymns' ? <CustomHymnStackIcon className="w-5 h-5 opacity-40" /> : <CustomSlideStackIcon className="w-5 h-5 opacity-40" />}
                    <span className="text-xs font-medium tracking-tight">
                        {!presentation
                            ? (appMode === 'hymns'
                                ? t('select_hymn_to_preview', 'Select a hymn to preview')
                                : t('select_presentation_hint', 'Select a presentation'))
                            : t('timeline_empty_hint', 'Add slides from the toolbar or drag blocks here.')}
                    </span>
                </div>
            )}

            {/* Context Menu Overlay (disabled for built-in read-only hymns) */}
            {!isBuiltInHymnReadOnly && (
                <TimelineContextMenu
                    contextMenu={contextMenu}
                    onClose={() => setContextMenu(null)}
                    presentationsMap={presentationsMap}
                    activePresentationId={activePresentationId}
                />
            )}
        </div>
    );
};

export default React.memo(SlideTimeline);
