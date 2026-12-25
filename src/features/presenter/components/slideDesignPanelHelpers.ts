import { ImageIcon, Layers, Palette, Clock, Film, Music, ArrowRightLeft } from 'lucide-react';
import { arrayMove } from '@dnd-kit/sortable';
import type { TFunction } from 'i18next';
import { ICanvasItem, IStyleLayer } from '@/core/types';
import type { ITabDefinition, PanelTab } from './slide-properties/SlideDesignTabBar';

export const getAlwaysTabs = (t: TFunction): ITabDefinition[] => [
  { id: 'properties', icon: Palette, title: t('properties', { defaultValue: 'Properties' }) },
  { id: 'background', icon: ImageIcon, title: t('background', { defaultValue: 'Background' }) },
  { id: 'layers', icon: Layers, title: t('layers', { defaultValue: 'Layers' }) },
];

export const buildDesignPanelTabs = (
  t: TFunction,
  opts: { hasTimer: boolean; isVideoSlide: boolean; hasAudioScope: boolean; hasTransition: boolean }
): ITabDefinition[] => [
  ...getAlwaysTabs(t),
  ...(opts.hasTimer ? [{ id: 'timer' as PanelTab, icon: Clock, title: t('timer', { defaultValue: 'Timer' }) }] : []),
  ...(opts.isVideoSlide ? [{ id: 'video' as PanelTab, icon: Film, title: t('video', { defaultValue: 'Video' }) }] : []),
  ...(opts.hasAudioScope ? [{ id: 'audio' as PanelTab, icon: Music, title: t('audio', { defaultValue: 'Audio' }) }] : []),
  ...(opts.hasTransition ? [{ id: 'transition' as PanelTab, icon: ArrowRightLeft, title: t('transition', { defaultValue: 'Transition' }) }] : []),
];

export const applyCanvasItemUpdate = (
  items: ICanvasItem[],
  id: string,
  updates: Partial<ICanvasItem>
): ICanvasItem[] =>
  items.map((item) => {
    if (item.id !== id) return item;
    const newItem = { ...item, ...updates };
    if (updates.text && item.text) {
      newItem.text = { ...item.text, ...updates.text };
    }
    if (updates.shape && item.shape) {
      newItem.shape = { ...item.shape, ...updates.shape };
    }
    return newItem;
  });

export const applyCanvasItemBatchUpdate = (
  items: ICanvasItem[],
  updates: Array<{ id: string; updates: Partial<ICanvasItem> }>
): ICanvasItem[] =>
  items.map((item) => {
    const update = updates.find((u) => u.id === item.id);
    if (!update) return item;
    const newItem = { ...item, ...update.updates };
    if (update.updates.text && item.text) {
      newItem.text = { ...item.text, ...update.updates.text };
    }
    if (update.updates.shape && item.shape) {
      newItem.shape = { ...item.shape, ...update.updates.shape };
    }
    return newItem;
  });

export const computeLayerRangeSelection = (
  localItems: ICanvasItem[],
  selectedIds: string[],
  targetId: string
): string[] | null => {
  const displayItems = [...localItems].reverse();
  const lastIdx = displayItems.findIndex((i) => i.id === selectedIds[selectedIds.length - 1]);
  const thisIdx = displayItems.findIndex((i) => i.id === targetId);
  if (lastIdx === -1 || thisIdx === -1) return null;
  const [from, to] = lastIdx < thisIdx ? [lastIdx, thisIdx] : [thisIdx, lastIdx];
  const rangeIds = displayItems.slice(from, to + 1).map((i) => i.id);
  return Array.from(new Set([...selectedIds, ...rangeIds]));
};

export const reorderCanvasItemsByDrag = (
  localItems: ICanvasItem[],
  activeId: string | number,
  overId: string | number
): ICanvasItem[] | null => {
  const reversed = [...localItems].reverse();
  const oldIdx = reversed.findIndex((i) => i.id === activeId);
  const newIdx = reversed.findIndex((i) => i.id === overId);
  if (oldIdx === -1 || newIdx === -1) return null;

  const reordered = arrayMove(reversed, oldIdx, newIdx).reverse();
  return reordered.map((item, idx) => ({
    ...item,
    zIndex: idx * 10,
  }));
};

export const findMatchingColorItemIds = (
  localItems: ICanvasItem[],
  layer: IStyleLayer
): string[] =>
  localItems
    .filter((item) => {
      const fills = item.type === 'text' ? (item.text?.textFills || []) : (item.fills || []);
      const strokes = item.strokes || [];
      return [...fills, ...strokes].some((f) => f.type === 'color' && f.color === layer.color);
    })
    .map((i) => i.id);
