import React from 'react';
import { Layers } from 'lucide-react';
import type { TFunction } from 'i18next';
import type { DragEndEvent, SensorDescriptor, SensorOptions } from '@dnd-kit/core';
import {
  ICanvasItem,
  IStyleLayer,
  ISlide,
  IVideoSlide,
  IAudioScope,
  IMediaItem,
  IPresentationFile,
  ITimerSettings,
  ISlideTransition,
  IVideoSettings,
} from '@/core/types';
import type { ModalType } from '@/core/store/modalStore';
import {
  TimerTabContent,
  AudioTabContent,
  TransitionTabContent,
  VideoTabContent,
} from './slide-properties';
import { SlideDesignLayersTab } from './slide-properties/SlideDesignLayersTab';
import { SlideDesignPropertiesTab } from './slide-properties/SlideDesignPropertiesTab';
import { SlideDesignBackgroundTab } from './slide-properties/SlideDesignBackgroundTab';

export interface SlideDesignPanelContentProps {
  safeTab: string;
  selectedSlide: ISlide | undefined;
  hasTimer: boolean;
  isVideoSlide: boolean;
  selectedIds: string[];
  setSelectedIds: React.Dispatch<React.SetStateAction<string[]>>;
  localItems: ICanvasItem[];
  setLocalItems: React.Dispatch<React.SetStateAction<ICanvasItem[]>>;
  displayItems: ICanvasItem[];
  selectionStyles: IStyleLayer[];
  previewSlideId: string | null;
  slideBg: IStyleLayer[] | undefined;
  sensors: SensorDescriptor<SensorOptions>[];
  scope: IAudioScope | undefined;
  mediaItem: IMediaItem | undefined;
  selectedAudioScopeId: string | null;
  selectedTransId: string | null;
  presentation: IPresentationFile | undefined;
  batchUpdateCanvasItems: (slideId: string, updates: Array<{ id: string; updates: Partial<ICanvasItem> }>) => void;
  handleBatchUpdateByArray: (updates: Array<{ id: string; updates: Partial<ICanvasItem> }>) => Promise<void>;
  handleSelectionStyleUpdate: (oldLayer: IStyleLayer, updates: Partial<IStyleLayer>) => void;
  handleSlideColorClick: (layer: IStyleLayer) => void;
  handleBgChange: (bg: IStyleLayer[]) => void;
  applyBackgroundToAll: (bg: IStyleLayer[]) => Promise<void>;
  onDragStart: () => void;
  onDragEnd: (event: DragEndEvent) => void;
  onDragCancel: () => void;
  onLayerSelect: (id: string, e: React.MouseEvent) => void;
  onUpdateItem: (id: string, updates: Partial<ICanvasItem>) => void;
  onRemoveItem: (itemId: string) => void;
  updateTimerSettings: (slideId: string, settings: Partial<ITimerSettings>) => Promise<void>;
  openModal: (type: ModalType, props?: Record<string, unknown>) => void;
  updateAudioScope: (scopeId: string, updates: Partial<IAudioScope>) => Promise<void>;
  removeAudioScope: (scopeId: string) => Promise<void>;
  selectAudioScope: (scopeId: string | null) => void;
  updatePresentationEndTransition: (trans: ISlideTransition | undefined) => Promise<void>;
  updateSlideTransition: (slideId: string, trans: ISlideTransition | undefined) => Promise<void>;
  triggerTransitionPreview: () => void;
  updateVideoSettings: (slideId: string, updates: Partial<IVideoSettings>) => Promise<void>;
  t: TFunction;
}

export const SlideDesignPanelContent: React.FC<SlideDesignPanelContentProps> = ({
  safeTab,
  selectedSlide,
  hasTimer,
  isVideoSlide,
  selectedIds,
  setSelectedIds,
  localItems,
  setLocalItems,
  displayItems,
  selectionStyles,
  previewSlideId,
  slideBg,
  sensors,
  scope,
  mediaItem,
  selectedAudioScopeId,
  selectedTransId,
  presentation,
  batchUpdateCanvasItems,
  handleBatchUpdateByArray,
  handleSelectionStyleUpdate,
  handleSlideColorClick,
  handleBgChange,
  applyBackgroundToAll,
  onDragStart,
  onDragEnd,
  onDragCancel,
  onLayerSelect,
  onUpdateItem,
  onRemoveItem,
  updateTimerSettings,
  openModal,
  updateAudioScope,
  removeAudioScope,
  selectAudioScope,
  updatePresentationEndTransition,
  updateSlideTransition,
  triggerTransitionPreview,
  updateVideoSettings,
  t,
}) => {
  if (!selectedSlide && safeTab !== 'audio') {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-3 py-16">
        <Layers className="w-8 h-8 text-stone-800" strokeWidth={1} />
        <p className="text-[10px] text-stone-600 font-bold uppercase tracking-widest">
          {t('select_slide_to_edit', 'Select a slide')}
        </p>
      </div>
    );
  }

  return (
    <>
      {safeTab === 'properties' && (
        <SlideDesignPropertiesTab
          selectedIds={selectedIds}
          localItems={localItems}
          setLocalItems={setLocalItems}
          selectionStyles={selectionStyles}
          previewSlideId={previewSlideId ?? undefined}
          batchUpdateCanvasItems={batchUpdateCanvasItems}
          handleBatchUpdateByArray={handleBatchUpdateByArray}
          handleSelectionStyleUpdate={handleSelectionStyleUpdate}
          handleSlideColorClick={handleSlideColorClick}
          t={t as never}
        />
      )}

      {safeTab === 'background' && (
        <SlideDesignBackgroundTab
          slideBg={slideBg}
          onChange={handleBgChange}
          applyBackgroundToAll={applyBackgroundToAll}
          t={t as never}
        />
      )}

      {safeTab === 'layers' && (
        <SlideDesignLayersTab
          localItems={localItems}
          displayItems={displayItems}
          selectedIds={selectedIds}
          sensors={sensors}
          onDragStart={onDragStart}
          onDragEnd={onDragEnd}
          onDragCancel={onDragCancel}
          onSelect={onLayerSelect}
          onUpdate={onUpdateItem}
          onRemove={onRemoveItem}
          onClearSelection={() => setSelectedIds([])}
          t={t}
        />
      )}

      {safeTab === 'timer' && hasTimer && selectedSlide && (
        <div className="p-3 animate-in fade-in duration-200">
          <TimerTabContent
            selectedSlide={selectedSlide}
            updateTimerSettings={updateTimerSettings}
            openModal={openModal}
            t={t}
          />
        </div>
      )}

      {safeTab === 'audio' && (
        <div className="p-3 animate-in fade-in duration-200">
          <AudioTabContent
            scope={scope}
            mediaItem={mediaItem}
            selectedAudioScopeId={selectedAudioScopeId}
            updateAudioScope={updateAudioScope}
            removeAudioScope={removeAudioScope}
            selectAudioScope={selectAudioScope}
            t={t}
          />
        </div>
      )}

      {safeTab === 'transition' && (selectedSlide || selectedTransId === 'presentation-end') && (
        <div className="p-3 animate-in fade-in duration-200">
          <TransitionTabContent
            selectedSlide={selectedTransId === 'presentation-end' ? undefined : selectedSlide}
            transition={selectedTransId === 'presentation-end' ? presentation?.endTransition : undefined}
            onUpdate={async (trans) => {
              if (selectedTransId === 'presentation-end') {
                await updatePresentationEndTransition(trans);
              } else if (selectedSlide) {
                await updateSlideTransition(selectedSlide.id, trans);
              }
            }}
            triggerTransitionPreview={triggerTransitionPreview}
          />
        </div>
      )}

      {safeTab === 'video' && isVideoSlide && selectedSlide && (
        <div className="p-3 animate-in fade-in duration-200">
          <VideoTabContent
            settings={(selectedSlide as IVideoSlide).videoSettings}
            onUpdate={(updates) => {
              if (previewSlideId) updateVideoSettings(previewSlideId, updates);
            }}
          />
        </div>
      )}
    </>
  );
};
