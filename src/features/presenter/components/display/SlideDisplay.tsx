import React from 'react';
import { useAtomValue, useSetAtom } from 'jotai';
import { useTranslation } from 'react-i18next';
import { RefreshCw } from 'lucide-react';

import { usePresentationStore } from '../../store/presentationStore';
import {
  sidebarOpenAtom,
  historyOpenAtom,
  slideDesignPanelOpenAtom,
  clipSlideContentAtom,
  timelineModeAtom,
} from '@/core/store/uiAtoms';
import { hasPendingLiveUpdateAtom, liveUpdateTriggerAtom } from '@/core/store/liveSyncAtoms';
import { Tooltip } from '@/shared/ui';

import { LiveSyncService } from '@/core/services/liveSyncService';
import { useSlideDisplayData } from '../../hooks/useSlideDisplayData';
import { useSlideTransitionManager } from '../../hooks/useSlideTransitionManager';
import { SlideExitingContext } from '../../hooks/video/useVideoVolumeSync';

import { cn } from '@/core/utils/cn';
import { SlideDisplayProps, ICanvasSlide } from '@/core/types';

import { SlideBackground } from './SlideBackground';
import LogicalCanvas from '../slide-editor/LogicalCanvas';
import SlideEditorToolbar from '../slide-editor/SlideEditorToolbar';
import TimelineModeToggle from '../timeline/TimelineModeToggle';
import { SlideContentOrchestrator } from './SlideContentOrchestrator';
import { StageSlideSkeleton, SkeletonOverlay, isForceSkeletonMode } from '@/app/components/ModeScreenSkeletons';
import { computeSlideViewportPadding } from './slideDisplayHelpers';
import { useSlideCanvasPanZoom } from './useSlideCanvasPanZoom';

const SlideDisplay: React.FC<SlideDisplayProps> = (props) => {
  const { isProjector = false, isPreview = false } = props;
  const { t, i18n } = useTranslation();
  const lang = i18n.language?.substring(0, 2) || 'en';

  const clipContent = useAtomValue(clipSlideContentAtom);
  const hasPendingLiveUpdate = useAtomValue(hasPendingLiveUpdateAtom);
  const setLiveUpdateTrigger = useSetAtom(liveUpdateTriggerAtom);

  // 1. Data Orchestration
  const data = useSlideDisplayData(props);
  const {
    appMode,
    settings,
    activeVerse,
    isMultiVerseMode,
    multiVerses,
    parallelVerse,
    presentation,
    selectedSlide,
    showRef,
    previewFontSize,
    presentationStore,
    bibleVerses,
    bibleSecondVerse,
    blocksMap,
    templatesMap,
  } = data;

  const currentKey = `${appMode}-${appMode === 'scripture' ? activeVerse?.id : selectedSlide?.id}-${presentationStore.lastTransitionTrigger}`;

  // 2. Transition Management
  const {
    prevSlideState,
    isTransitioning,
    prevContentRef,
  } = useSlideTransitionManager(currentKey, selectedSlide, presentationStore.lastTransitionTrigger, isProjector);

  // 3. Side Effects (Mode Sync; projector-ready is handled exclusively by useProjectorLifecycleSync)
  React.useEffect(() => {
    if (isProjector) return;
    LiveSyncService.showAppMode(appMode);
  }, [appMode, isProjector]);

  // 4. Render Content
  const content = React.useMemo(() => (
    <SlideContentOrchestrator
      appMode={appMode}
      isMultiVerseMode={isMultiVerseMode}
      multiVerses={multiVerses}
      activeVerse={activeVerse}
      parallelVerse={parallelVerse}
      selectedSlide={selectedSlide ?? null}
      hasActiveService={!!presentationStore.activeServiceId}
      hasActivePresentation={!!presentation && (!presentation.hymnalId || !!presentation.serviceId || !!presentationStore.navigationParentSlideId) && !!presentationStore.activeServiceId}
      hasSlides={!!presentation && (!presentation.hymnalId || !!presentation.serviceId || !!presentationStore.navigationParentSlideId) && !!presentationStore.activeServiceId && (presentation.slides?.length ?? 0) > 0}
      showRef={showRef}
      previewFontSize={previewFontSize}
      settings={settings}
      isProjector={isProjector}
      isPreloading={props.isPreloading}
      isMuted={props.isMuted}
      isPreview={isPreview}
      lang={lang}
      isTransitioning={isTransitioning}
      lastTransitionTrigger={presentationStore.lastTransitionTrigger}
      navigationDirection={presentationStore.navigationDirection}
      bibleVerses={bibleVerses}
      bibleSecondVerse={bibleSecondVerse}
      blocksMap={blocksMap}
      templatesMap={templatesMap}
    />
  ), [
    appMode,
    isMultiVerseMode,
    multiVerses,
    activeVerse,
    parallelVerse,
    selectedSlide,
    presentation,
    presentationStore.activeServiceId,
    presentationStore.navigationParentSlideId,
    showRef,
    previewFontSize,
    settings,
    isProjector,
    props.isPreloading,
    props.isMuted,
    isPreview,
    lang,
    isTransitioning,
    presentationStore.lastTransitionTrigger,
    presentationStore.navigationDirection,
    bibleVerses,
    bibleSecondVerse,
    blocksMap,
    templatesMap,
  ]);

  React.useEffect(() => {
    prevContentRef.current = content;
  }, [content, prevContentRef]);

  const sidebarOpen = useAtomValue(sidebarOpenAtom);
  const historyOpen = useAtomValue(historyOpenAtom);
  const designPanelOpen = useAtomValue(slideDesignPanelOpenAtom);
  const timelineMode = useAtomValue(timelineModeAtom);

  const viewportPadding = React.useMemo(
    () => computeSlideViewportPadding({
      isProjector,
      appMode,
      sidebarOpen,
      historyOpen,
      designPanelOpen,
      timelineMode,
    }),
    [appMode, isProjector, sidebarOpen, historyOpen, designPanelOpen, timelineMode]
  );

  const {
    zoom,
    offset,
    isSpacePressed,
    isSpacePanning,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handleWheel,
    handleMouseEnter,
    handleMouseLeave,
  } = useSlideCanvasPanZoom(isProjector, appMode);

  const transition = (selectedSlide as ICanvasSlide)?.transition || { type: 'none', duration: 0.5 };
  const hasTransition = transition.type !== 'none';

  const liveSlideId = usePresentationStore((s) => s.liveSlideId);
  const previewSlideId = presentationStore.previewSlideId;
  const isPreviewDetachedFromLive = !isProjector && appMode === 'presentation' && Boolean(liveSlideId) && previewSlideId !== liveSlideId;
  const bottomBarOffset = timelineMode === 'expanded'
    ? 'bottom-[316px]'
    : timelineMode === 'compact'
      ? 'bottom-[176px]'
      : 'bottom-4';

  return (
    <div
      className={cn(
        'h-full w-full relative group',
        isProjector ? 'bg-black overflow-hidden' : 'bg-transparent',
        isSpacePressed && (isSpacePanning ? 'cursor-grabbing' : 'cursor-grab')
      )}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
    >
      <LogicalCanvas
        aspectRatioOverride={(appMode === 'presentation' || appMode === 'hymns') ? (16 / 9) : undefined}
        autoFill={isProjector}
        viewportPadding={viewportPadding}
        containerClassName={cn(
          'relative',
          !isProjector && (isPreviewDetachedFromLive
            ? 'ring-2 ring-amber-500/45 border border-amber-500/30 shadow-2xl'
            : 'ring-1 ring-white/10 border border-white/5 shadow-2xl')
        )}
        zoom={zoom}
        offset={offset}
        style={{
          borderRadius: settings?.display?.cornerRadius ? `${settings.display.cornerRadius}px` : undefined,
        }}
      >
        <SlideBackground background={settings?.background} />
        <div className="relative z-10 w-full h-full">
          {[
            ...(prevSlideState && (hasTransition || prevSlideState.isAudioFadeOutOnly)
              ? [{
                  key: prevSlideState.key,
                  content: prevSlideState.content,
                  isExiting: true,
                  isAudioFadeOutOnly: Boolean(prevSlideState.isAudioFadeOutOnly),
                }]
              : []),
            {
              key: currentKey,
              content,
              isExiting: false,
              isAudioFadeOutOnly: false,
            },
          ].map((slot) => (
            <SlideExitingContext.Provider key={slot.key} value={slot.isExiting}>
              <div
                className={cn(
                  'absolute inset-0',
                  slot.isExiting ? 'z-0 pointer-events-none' : 'z-10 pointer-events-auto',
                  slot.isAudioFadeOutOnly && 'opacity-0',
                  (slot.isExiting ? (isProjector || clipContent) : isProjector) ? 'overflow-hidden' : 'overflow-visible'
                )}
              >
                {slot.content}
              </div>
            </SlideExitingContext.Provider>
          ))}
          {!isProjector && (
            <SkeletonOverlay
              show={
                isForceSkeletonMode() ||
                (appMode !== 'scripture' && Boolean(presentationStore.activePresentationId) && !presentation)
              }
            >
              <StageSlideSkeleton />
            </SkeletonOverlay>
          )}
        </div>
      </LogicalCanvas>

      {/* Bottom-left Staged Live Update Button — aligned with TimelineModeToggle & SlideEditorToolbar */}
      {!isProjector && appMode === 'presentation' && Boolean(liveSlideId) && hasPendingLiveUpdate && (
        <div
          className={cn(
            'absolute left-4 z-40 pointer-events-auto transition-all duration-300 ease-in-out animate-in fade-in zoom-in-95',
            bottomBarOffset
          )}
        >
          <Tooltip content={t('push_to_live_hint', 'Apply edited changes to the live projector')} position="top">
            <div
              className={cn(
                'flex items-center justify-center p-1.5 h-14 rounded-xl shadow-2xl transition-all duration-300',
                'bg-stone-900/40 backdrop-blur-2xl border border-white/10 ring-1 ring-white/5',
                'hover:bg-stone-900/60 hover:border-white/20'
              )}
            >
              <button
                type="button"
                onClick={() => setLiveUpdateTrigger((v) => v + 1)}
                aria-label={t('push_to_live', 'Update Live')}
                className="flex items-center justify-center gap-2 h-10 px-3 rounded-lg cursor-pointer transition-all duration-200 apple-press bg-accent text-accent-foreground font-semibold text-xs shadow-md whitespace-nowrap"
              >
                <RefreshCw className="w-4 h-4 shrink-0" />
                <span>{t('push_to_live', 'Update Live')}</span>
              </button>
            </div>
          </Tooltip>
        </div>
      )}

      {/* 5. Editor Toolbar */}
      {appMode === 'presentation' && !isProjector && selectedSlide && (
        <SlideEditorToolbar />
      )}

      {/* 6. Floating Timeline Mode Toggle */}
      {(appMode === 'presentation' || appMode === 'hymns') && !isProjector && (
        <TimelineModeToggle />
      )}
    </div>
  );
};

export default SlideDisplay;
