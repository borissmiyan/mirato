import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useAtom, useSetAtom, useAtomValue } from 'jotai';
import {
  selectedCanvasItemIdsAtom,
  editingCanvasItemIdAtom,
  slideDesignPanelOpenAtom,
  slideEditorDragActiveAtom,
  slideEditorPendingUpdateAtom,
  slideDesignHoveredAtom,
  slideDesignTabAtom,
  selectedTransitionSlideIdAtom,
} from '@/core/store/uiAtoms';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { useShallow } from 'zustand/react/shallow';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db';
import { useModalStore } from '@/core/store/modalStore';
import { ICanvasItem, IStyleLayer, ICanvasSlide } from '@/core/types';
import { getUniqueSelectionStyles, calculateStyleUpdates } from '../utils/styleExtraction';
import { KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';

import { SlideDesignTabBar, PanelTab } from './slide-properties/SlideDesignTabBar';
import { SlideDesignPanelContent } from './SlideDesignPanelContent';
import {
  buildDesignPanelTabs,
  applyCanvasItemUpdate,
  applyCanvasItemBatchUpdate,
  computeLayerRangeSelection,
  reorderCanvasItemsByDrag,
  findMatchingColorItemIds,
} from './slideDesignPanelHelpers';

const SlideDesignPanel: React.FC = () => {
  const { t } = useTranslation();
  const [panelOpen, setPanelOpen] = useAtom(slideDesignPanelOpenAtom);
  const [selectedIds, setSelectedIds] = useAtom(selectedCanvasItemIdsAtom);
  const selectedItemId = selectedIds[selectedIds.length - 1] || null;
  useAtom(editingCanvasItemIdAtom);
  const [activeTab, setActiveTab] = useAtom(slideDesignTabAtom);
  const selectedTransId = useAtomValue(selectedTransitionSlideIdAtom);
  const setSelectedTransId = useSetAtom(selectedTransitionSlideIdAtom);
  const [dragActive, setDragActive] = useAtom(slideEditorDragActiveAtom);
  const [pendingUpdate, setPendingUpdate] = useAtom(slideEditorPendingUpdateAtom);
  const openModal = useModalStore((s) => s.openModal);

  const store = usePresentationStore(
    useShallow((s) => ({
      selectedPresentationId: s.selectedPresentationId,
      previewSlideId: s.previewSlideId,
      updateSlideBackground: s.updateSlideBackground,
      updateCanvasItem: s.updateCanvasItem,
      batchUpdateCanvasItems: s.updateCanvasItems,
      updateCanvasItemsOrder: s.updateCanvasItemsOrder,
      removeCanvasItem: s.removeCanvasItem,
      selectedAudioScopeId: s.selectedAudioScopeId,
      selectAudioScope: s.selectAudioScope,
      selectedPresentation: s.selectedPresentation,
      updateAudioScope: s.updateAudioScope,
      removeAudioScope: s.removeAudioScope,
      applyBackgroundToAll: s.applyBackgroundToAll,
      updateTimerSettings: s.updateTimerSettings,
      updateSlideTransition: s.updateSlideTransition,
      triggerTransitionPreview: s.triggerTransitionPreview,
      updatePresentationEndTransition: s.updatePresentationEndTransition,
      activePresentationId: s.activePresentationId,
      updateVideoSettings: s.updateVideoSettings,
      takeSnapshot: s.takeSnapshot,
    }))
  );
  const { selectedPresentationId, previewSlideId, selectedAudioScopeId, activePresentationId } = store;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  // ─── Data ───
  const dbPresentation = useLiveQuery(
    () => (selectedPresentationId ? db.presentationFiles.get(selectedPresentationId) : undefined),
    [selectedPresentationId]
  );
  const presentation = store.selectedPresentation || dbPresentation;

  const liveTemplates = useLiveQuery(() => db.templates.toArray());
  const allTemplates = useMemo(() => liveTemplates || [], [liveTemplates]);
  const tmplMap = useMemo(() => new Map(allTemplates.map((item) => [item.id, item])), [allTemplates]);

  const selectedSlide = useMemo(
    () => presentation?.slides?.find((s) => s.id === previewSlideId),
    [presentation, previewSlideId]
  );
  const template = selectedSlide ? tmplMap.get(selectedSlide.templateId) : undefined;
  const slideBg = selectedSlide?.type === 'normal'
    ? (selectedSlide as ICanvasSlide).backgroundOverride || template?.background
    : template?.background;
  const dbCanvasItems = selectedSlide?.type === 'normal'
    ? (selectedSlide as ICanvasSlide).content?.canvasItems
    : undefined;

  const [localItems, setLocalItems] = useState<ICanvasItem[]>([]);

  useEffect(() => {
    const items = dbCanvasItems || [];
    if (items.length !== localItems.length) {
      setLocalItems(items);
      setPendingUpdate(false);
      return;
    }

    if (!dragActive && !pendingUpdate) {
      setLocalItems(items);
    } else if (pendingUpdate) {
      const timer = setTimeout(() => setPendingUpdate(false), 150);
      return () => clearTimeout(timer);
    }
  }, [dbCanvasItems, dragActive, pendingUpdate, setPendingUpdate, localItems.length]);

  // ─── Audio scopes ───
  const liveAudioScopes = useLiveQuery(
    () => (activePresentationId ? db.audioScopes.where('presentationId').equals(activePresentationId).toArray() : []),
    [activePresentationId]
  );
  const dbAudioScopes = useMemo(() => liveAudioScopes || [], [liveAudioScopes]);

  const scope = useMemo(() => {
    if (!selectedAudioScopeId) return undefined;
    return dbAudioScopes.find((s) => s.id === selectedAudioScopeId);
  }, [selectedAudioScopeId, dbAudioScopes]);

  const mediaItem = useLiveQuery(async () => {
    if (!scope?.fileId) return undefined;
    const byId = await db.mediaPool.get(scope.fileId);
    if (byId) return byId;
    return db.mediaPool.where('path').equals(scope.fileId).first();
  }, [scope?.fileId]);

  // ─── Selection styles ───
  const selectionStyles = useMemo(
    () => (selectedIds.length > 0 ? getUniqueSelectionStyles(selectedIds, localItems) : []),
    [selectedIds, localItems]
  );

  // ─── Handlers ───
  const handleUpdateItem = (id: string, updates: Partial<ICanvasItem>) => {
    setLocalItems((prev) => applyCanvasItemUpdate(prev, id, updates));
    if (previewSlideId) store.updateCanvasItem(previewSlideId, id, updates);
  };

  const handleBatchUpdateByArray = useCallback(
    async (updates: Array<{ id: string; updates: Partial<ICanvasItem> }>) => {
      setLocalItems((prev) => applyCanvasItemBatchUpdate(prev, updates));
      if (previewSlideId) {
        await store.takeSnapshot(previewSlideId);
        store.batchUpdateCanvasItems(previewSlideId, updates);
      }
    },
    [previewSlideId, store]
  );

  const handleSelectionStyleUpdate = useCallback(
    (oldLayer: IStyleLayer, updates: Partial<IStyleLayer>) => {
      if (!previewSlideId) return;
      const allUpdates = calculateStyleUpdates(selectedIds, localItems, oldLayer, updates);
      if (allUpdates.length > 0) handleBatchUpdateByArray(allUpdates);
    },
    [previewSlideId, selectedIds, localItems, handleBatchUpdateByArray]
  );

  // ─── Auto-tab switching ───
  useEffect(() => {
    if (selectedItemId) setActiveTab('properties');
    else if (selectedAudioScopeId) setActiveTab('audio');
    else if (selectedTransId) setActiveTab('transition');
    else if (selectedSlide?.type === 'video') setActiveTab('video');
  }, [selectedItemId, selectedAudioScopeId, selectedTransId, selectedSlide?.type, setActiveTab]);

  const handleBgChange = (bg: IStyleLayer[]) => {
    if (previewSlideId) store.updateSlideBackground(previewSlideId, bg as never);
  };

  const handleRemoveItem = (itemId: string) => {
    setLocalItems((prev) => prev.filter((i) => i.id !== itemId));
    if (previewSlideId) store.removeCanvasItem(previewSlideId, itemId);
    if (selectedIds.includes(itemId)) {
      setSelectedIds(selectedIds.filter((i) => i !== itemId));
    }
  };

  const handleLayerSelect = useCallback(
    (id: string, e: React.MouseEvent) => {
      if (e.metaKey || e.ctrlKey) {
        setSelectedIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
      } else if (e.shiftKey && selectedIds.length > 0) {
        const nextIds = computeLayerRangeSelection(localItems, selectedIds, id);
        if (nextIds) setSelectedIds(nextIds);
      } else {
        setSelectedIds([id]);
      }
    },
    [selectedIds, localItems, setSelectedIds]
  );

  const handleLayerDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setDragActive(false);
    if (!over || active.id === over.id || !previewSlideId) return;

    const withZIndex = reorderCanvasItemsByDrag(localItems, active.id, over.id);
    if (!withZIndex) return;
    setPendingUpdate(true);
    setLocalItems(withZIndex);
    store.updateCanvasItemsOrder(previewSlideId, withZIndex);
  };

  const handleSlideColorClick = useCallback(
    (layer: IStyleLayer) => {
      const matchingIds = findMatchingColorItemIds(localItems, layer);
      if (matchingIds.length > 0) {
        setSelectedIds(matchingIds);
        setActiveTab('properties');
      }
    },
    [localItems, setSelectedIds, setActiveTab]
  );

  const setSlideDesignHovered = useSetAtom(slideDesignHoveredAtom);

  if (!panelOpen) return null;

  const hasTimer = selectedSlide?.type === 'timer' ||
    (selectedSlide?.type === 'normal' && !!(selectedSlide as ICanvasSlide).timerSettings);
  const isVideoSlide = selectedSlide?.type === 'video';
  const allTabs = buildDesignPanelTabs(t, {
    hasTimer,
    isVideoSlide,
    hasAudioScope: Boolean(selectedAudioScopeId),
    hasTransition: Boolean(selectedTransId),
  });
  const safeTab = allTabs.some((tab) => tab.id === (activeTab as string)) ? (activeTab as string) : 'properties';
  const displayItems = [...localItems].reverse();

  return createPortal(
    <div
      data-slide-design-panel="true"
      className="fixed top-0 right-0 h-full w-[320px] z-[60] flex flex-col border-l border-white/6 animate-panel-in"
      style={{ background: 'rgba(10, 9, 8, 0.97)', backdropFilter: 'blur(24px)' }}
      onMouseEnter={() => setSlideDesignHovered(true)}
      onMouseLeave={() => setSlideDesignHovered(false)}
    >
      <SlideDesignTabBar
        tabs={allTabs}
        activeTab={safeTab}
        onTabChange={(id) => setActiveTab(id as PanelTab)}
        onClose={() => {
          setPanelOpen(false);
          store.selectAudioScope(null);
          setSelectedTransId(null);
        }}
        title={t('design', { defaultValue: 'Design' })}
      />

      <div className="flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar min-h-0">
        <SlideDesignPanelContent
          safeTab={safeTab}
          selectedSlide={selectedSlide}
          hasTimer={hasTimer}
          isVideoSlide={isVideoSlide}
          selectedIds={selectedIds}
          setSelectedIds={setSelectedIds}
          localItems={localItems}
          setLocalItems={setLocalItems}
          displayItems={displayItems}
          selectionStyles={selectionStyles}
          previewSlideId={previewSlideId}
          slideBg={slideBg}
          sensors={sensors}
          scope={scope}
          mediaItem={mediaItem}
          selectedAudioScopeId={selectedAudioScopeId}
          selectedTransId={selectedTransId}
          presentation={presentation}
          batchUpdateCanvasItems={store.batchUpdateCanvasItems}
          handleBatchUpdateByArray={handleBatchUpdateByArray}
          handleSelectionStyleUpdate={handleSelectionStyleUpdate}
          handleSlideColorClick={handleSlideColorClick}
          handleBgChange={handleBgChange}
          applyBackgroundToAll={store.applyBackgroundToAll}
          onDragStart={() => setDragActive(true)}
          onDragEnd={handleLayerDragEnd}
          onDragCancel={() => setDragActive(false)}
          onLayerSelect={handleLayerSelect}
          onUpdateItem={handleUpdateItem}
          onRemoveItem={handleRemoveItem}
          updateTimerSettings={store.updateTimerSettings}
          openModal={openModal}
          updateAudioScope={store.updateAudioScope}
          removeAudioScope={store.removeAudioScope}
          selectAudioScope={store.selectAudioScope}
          updatePresentationEndTransition={store.updatePresentationEndTransition}
          updateSlideTransition={store.updateSlideTransition}
          triggerTransitionPreview={store.triggerTransitionPreview}
          updateVideoSettings={store.updateVideoSettings}
          t={t}
        />
      </div>
    </div>,
    document.body
  );
};

export default SlideDesignPanel;
