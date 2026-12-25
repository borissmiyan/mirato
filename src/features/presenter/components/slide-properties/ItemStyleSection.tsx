import React from 'react';
import { useAtom, useSetAtom } from 'jotai';
import { editingCanvasItemIdAtom, textCommandAtom } from '@/core/store/uiAtoms';
import { Plus, Palette } from 'lucide-react';
import { ICanvasItem, IStyleLayer, LineCapType } from '@/core/types';
import { ensureLayers } from '@/core/utils/styleMigration';
import { ScrubbableInput } from './ScrubbableInput';
import { InlineBackgroundPicker } from './InlineBackgroundPicker';
import { PropertySection } from './PropertySection';
import { Button } from '@/shared/ui/Button';

interface ItemStyleSectionProps {
  baseItem: ICanvasItem;
  selectedIds: string[];
  canvasItems: ICanvasItem[];
  getSelectionValue: <T,>(getter: (item: ICanvasItem) => T) => T | 'mixed';
  updateCanvasItems: (ids: string[], updates: Partial<ICanvasItem>) => void;
  t: (key: string, fallback?: string) => string;
}

export const ItemStyleSection: React.FC<ItemStyleSectionProps> = ({
  baseItem,
  selectedIds,
  canvasItems,
  getSelectionValue,
  updateCanvasItems,
  t,
}) => {
  const [editingId] = useAtom(editingCanvasItemIdAtom);
  const setTextCommand = useSetAtom(textCommandAtom);

  const handleAddFill = () => {
    const newLayer: IStyleLayer = {
      id: crypto.randomUUID(),
      type: 'color',
      visible: true,
      opacity: 1,
      blendMode: 'normal',
      color: '#0c0a09',
      adjustments: { brightness: 100, contrast: 100, exposure: 0, saturation: 100, vibrance: 0, hue: 0, blur: 0 }
    };
    selectedIds.forEach(id => {
      const item = canvasItems.find(i => i.id === id);
      if (!item) return;
      const currentFills = ensureLayers(
        item.type === 'text' ? item.text?.textFills : item.fills,
        item.type === 'text' ? item.text?.color : undefined
      );
      if (item.type === 'text') {
        updateCanvasItems([id], {
          text: { ...item.text!, textFills: [newLayer, ...currentFills], color: item.text?.color || '#ffffff' }
        });
      } else {
        updateCanvasItems([id], { fills: [newLayer, ...currentFills] });
      }
    });
  };

  const handleAddStroke = () => {
    const newLayer: IStyleLayer = {
      id: crypto.randomUUID(),
      type: 'color',
      visible: true,
      opacity: 1,
      blendMode: 'normal',
      color: '#ffffff',
      width: baseItem.borderWidth || 2,
      adjustments: { brightness: 100, contrast: 100, exposure: 0, saturation: 100, vibrance: 0, hue: 0, blur: 0 }
    };
    selectedIds.forEach(id => {
      const item = canvasItems.find(i => i.id === id);
      if (!item) return;
      if (item.type === 'text') {
        const currentStrokes = ensureLayers(item.text?.textStrokes);
        updateCanvasItems([id], { text: { ...item.text!, textStrokes: [newLayer, ...currentStrokes] } });
      } else {
        const currentStrokes = ensureLayers(item.strokes);
        updateCanvasItems([id], { strokes: [newLayer, ...currentStrokes], borderWidth: item.borderWidth || 2 });
      }
    });
  };

  return (
    <PropertySection title={t('style')} icon={Palette}>
      <div className="space-y-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1 mb-1">
            <span className="text-[9px] font-bold text-stone-500 uppercase tracking-widest">{t('fill_label')}</span>
            <Button variant="ghost" size="xs" square onClick={handleAddFill} onMouseDown={(e) => e.preventDefault()} title={t('add_fill', 'Add Fill')}>
              <Plus className="w-3.5 h-3.5 text-stone-400" />
            </Button>
          </div>
          <div className="space-y-3">
            {getSelectionValue(i => i.type) === 'text' ? (
              <InlineBackgroundPicker
                value={baseItem.text?.textFills || []}
                onChange={(v) => {
                  if (v && v.length === 0) {
                    updateCanvasItems(selectedIds, { text: { ...baseItem.text!, textFills: [], color: '#ffffff' } });
                    return;
                  }
                  if (editingId && selectedIds.includes(editingId) && v?.[0]?.type === 'color') {
                    setTextCommand({ command: 'foreColor', value: v[0].color, timestamp: Date.now() });
                  }
                  updateCanvasItems(selectedIds, {
                    text: {
                      ...baseItem.text!,
                      textFills: v || [],
                      color: v?.[0]?.type === 'color' ? v[0].color : baseItem.text?.color || '#ffffff'
                    }
                  });
                }}
              />
            ) : (
              <InlineBackgroundPicker
                value={baseItem.fills}
                onChange={(v) => updateCanvasItems(selectedIds, { fills: v || [] })}
                onRemove={() => updateCanvasItems(selectedIds, { fills: [] })}
              />
            )}
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-[9px] font-bold text-stone-500 uppercase tracking-widest">{t('stroke_label')}</span>
            <Button variant="ghost" size="xs" square onClick={handleAddStroke} onMouseDown={(e) => e.preventDefault()} title={t('add_stroke', 'Add Stroke')}>
              <Plus className="w-3.5 h-3.5 text-stone-400" />
            </Button>
          </div>

          <div className="w-full">
            {baseItem.type === 'text' ? (
              <InlineBackgroundPicker
                value={baseItem.text?.textStrokes || []}
                onChange={(v) => updateCanvasItems(selectedIds, { text: { ...baseItem.text!, textStrokes: v || [] } })}
                onRemove={() => updateCanvasItems(selectedIds, { borderWidth: 0, text: { ...baseItem.text!, textStrokes: [] } })}
              />
            ) : (
              <InlineBackgroundPicker
                value={baseItem.strokes}
                onChange={(v) => updateCanvasItems(selectedIds, { strokes: v || [] })}
                onRemove={() => updateCanvasItems(selectedIds, { borderWidth: 0, strokes: [] })}
              />
            )}
          </div>

          <div className="h-px bg-white/5 mx-[-12px]" />

          <div className="space-y-2">
            <div className="flex flex-col gap-1 w-1/2">
              <span className="text-[8px] font-bold text-stone-600 uppercase tracking-widest px-1">{t('stroke_width')}</span>
              <ScrubbableInput
                label="W"
                name="BorderWidth"
                value={getSelectionValue(i => i.borderWidth ?? i.stroke?.width ?? 0)}
                onChange={(v: number) => {
                  updateCanvasItems(selectedIds, {
                    borderWidth: v,
                    ...(baseItem.type === 'stroke' && baseItem.stroke ? { stroke: { ...baseItem.stroke, width: v } } : {})
                  });
                }}
                min={0}
                className="h-8"
              />
            </div>

            {baseItem.type === 'stroke' && (
              <div className="flex items-center gap-2 pt-2 border-t border-white/5">
                {(['startCap', 'endCap'] as const).map((capKey) => (
                  <div key={capKey} className="flex-1 flex flex-col gap-1">
                    <span className="text-[8px] font-bold text-stone-600 uppercase tracking-widest px-1">
                      {capKey === 'startCap' ? t('line_start_cap', 'Начало') : t('line_end_cap', 'Конец')}
                    </span>
                    <select
                      className="w-full h-7 px-1.5 text-xs bg-stone-900 border border-white/10 rounded-md text-stone-200 focus:outline-none focus:border-accent"
                      value={baseItem.stroke?.[capKey] || 'none'}
                      onChange={(e) => {
                        const val = e.target.value as LineCapType;
                        updateCanvasItems(selectedIds, { stroke: { ...baseItem.stroke!, [capKey]: val } });
                      }}
                    >
                      <option value="none">{t('line_cap_none', 'Нет')}</option>
                      <option value="arrow">{t('line_cap_arrow', 'Стрелка')}</option>
                      <option value="triangle">{t('line_cap_triangle', 'Треугольник')}</option>
                      <option value="circle">{t('line_cap_circle', 'Круг')}</option>
                    </select>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </PropertySection>
  );
};
