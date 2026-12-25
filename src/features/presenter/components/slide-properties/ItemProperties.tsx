import React from 'react';
import {
  Move, Link2, Unlink, Target,
  MoveHorizontal, MoveVertical, Blend
} from 'lucide-react';
import { cn } from '@/core/utils/cn';
import { ICanvasItem } from '@/core/types';
import { toggleCanvasMask } from '@/core/utils/canvasMasks';
import { ScrubbableInput } from './ScrubbableInput';
import { AlignmentTools, PropertySection } from './PropertySection';
import { calculateDistribution } from '@/core/utils/canvasDistribution';
import { RotationDial } from '@/features/presenter/components/slide-editor/RotationDial';
import { TypographySection } from './TypographySection';
import { ItemEffectsSection } from './ItemEffectsSection';
import { ShapeAdvancedSection } from './ShapeAdvancedSection';
import { AutoLayoutSection } from './AutoLayoutSection';
import { ConstraintsSection } from './ConstraintsSection';
import { ItemAppearanceSection } from './ItemAppearanceSection';
import { ItemStyleSection } from './ItemStyleSection';
import { CanvasService } from '@/features/presenter/services/CanvasService';

interface IItemPropertiesProps {
  selectedIds: string[];
  canvasItems: ICanvasItem[];
  updateCanvasItems: (ids: string[], updates: Partial<ICanvasItem>) => void;
  onBatchUpdate: (updates: Array<{ id: string; updates: Partial<ICanvasItem> }>) => void;
  isPreview: boolean;
  t: (key: string, fallback?: string) => string;
}

const PIVOT_GRID = [
  { x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 },
  { x: 0, y: 50 }, { x: 50, y: 50 }, { x: 100, y: 50 },
  { x: 0, y: 100 }, { x: 50, y: 100 }, { x: 100, y: 100 },
];

const ItemPropertiesComponent: React.FC<IItemPropertiesProps> = ({
  selectedIds,
  canvasItems,
  updateCanvasItems,
  onBatchUpdate,
  isPreview,
  t,
}) => {
  const lastSelectedId = selectedIds[selectedIds.length - 1];
  const baseItem = React.useMemo(
    () => canvasItems.find(i => i.id === lastSelectedId),
    [canvasItems, lastSelectedId]
  );

  if (!baseItem) return null;

  const getSelectionValue = <T,>(getter: (item: ICanvasItem) => T): T | 'mixed' =>
    CanvasService.getSelectionState(selectedIds, canvasItems, getter);

  const handleAlign = async (type: string) => {
    if (type === 'distribute-h' || type === 'distribute-v') {
      const selectedItems = canvasItems.filter(i => selectedIds.includes(i.id));
      const distUpdates = calculateDistribution(selectedItems, type === 'distribute-h' ? 'horizontal' : 'vertical');
      if (distUpdates.length > 0) onBatchUpdate(distUpdates);
      return;
    }
    const u = CanvasService.getAlignmentUpdates(type);
    if (Object.keys(u).length > 0) updateCanvasItems(selectedIds, u);
  };

  const handleDimensionChange = async (dim: 'width' | 'height', newVal: number) => {
    const updates: Array<{ id: string; updates: Partial<ICanvasItem> }> = [];
    selectedIds.forEach(id => {
      const item = canvasItems.find(i => i.id === id);
      if (item) updates.push({ id, updates: CanvasService.calculateDimensionScale(item, dim, newVal) });
    });
    if (updates.length > 0) onBatchUpdate(updates);
  };

  const handlePivotChange = async (newPX?: number, newPY?: number) => {
    const updates: Array<{ id: string; updates: Partial<ICanvasItem> }> = [];
    selectedIds.forEach(id => {
      const item = canvasItems.find(i => i.id === id);
      if (item) updates.push({ id, updates: CanvasService.calculatePivotTransformation(item, newPX, newPY) });
    });
    if (updates.length > 0) onBatchUpdate(updates);
  };

  const handleRadiusChange = async (key: 'borderRadius' | 'borderRadiusTL' | 'borderRadiusTR' | 'borderRadiusBL' | 'borderRadiusBR', value: number) => {
    const updates: Array<{ id: string; updates: Partial<ICanvasItem> }> = [];
    selectedIds.forEach(id => {
      const item = canvasItems.find(i => i.id === id);
      if (item) updates.push({ id, updates: CanvasService.calculateRadiusUpdates(item, key, value) });
    });
    if (updates.length > 0) onBatchUpdate(updates);
  };

  return (
    <div className="space-y-2 animate-in fade-in zoom-in-95 duration-200">
      <PropertySection
        title={t('layout')}
        icon={Move}
        extra={baseItem && (
          <button
            type="button"
            onClick={() => {
              const updated = toggleCanvasMask(canvasItems, baseItem.id);
              const updates = updated
                .filter(u => selectedIds.includes(u.id) || (baseItem.groupId && u.groupId === baseItem.groupId))
                .map(u => ({ id: u.id, updates: { isMask: u.isMask, groupId: u.groupId } }));
              if (updates.length > 0) onBatchUpdate(updates);
            }}
            className={cn(
              "flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-medium transition-all border cursor-pointer apple-press",
              baseItem.isMask
                ? "bg-accent/20 border-accent/40 text-accent shadow-sm"
                : "bg-white/5 border-white/5 text-stone-400 hover:text-stone-200 hover:bg-white/10"
            )}
            title={baseItem.isMask ? t('unmask', 'Отменить маску') : t('use_as_mask', 'Использовать как маску')}
          >
            <Blend className="w-3 h-3" />
            <span>{baseItem.isMask ? t('unmask', 'Снять маску') : t('mask', 'Маска')}</span>
          </button>
        )}
      >
        <div className="space-y-3">
          <div className="grid grid-cols-[1fr_auto] gap-3 items-center">
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-2 gap-2">
                <ScrubbableInput label="X" name="X" value={getSelectionValue(i => i.x)} onChange={(v: number) => updateCanvasItems(selectedIds, { x: v })} />
                <ScrubbableInput label="Y" name="Y" value={getSelectionValue(i => i.y)} onChange={(v: number) => updateCanvasItems(selectedIds, { y: v })} />
              </div>
              <div className="grid grid-cols-[1fr_36px_1fr] gap-2 items-center">
                <ScrubbableInput label="W" name="W" value={getSelectionValue(i => i.width)} onChange={(v: number) => handleDimensionChange('width', v)} />
                <button
                  type="button"
                  onClick={() => updateCanvasItems(selectedIds, { lockAspectRatio: !baseItem.lockAspectRatio })}
                  className={cn(
                    "h-9 w-9 flex items-center justify-center rounded-xl transition-all cursor-pointer apple-press border",
                    baseItem.lockAspectRatio
                      ? "text-accent bg-accent/15 border-accent/30 shadow-sm shadow-accent/10"
                      : "text-stone-500 hover:text-stone-300 hover:bg-white/5 border-white/5"
                  )}
                  title={t('lock_aspect_ratio', 'Lock Aspect Ratio')}
                >
                  {baseItem.lockAspectRatio ? <Link2 className="w-4 h-4" /> : <Unlink className="w-4 h-4" />}
                </button>
                <ScrubbableInput label="H" name="H" value={getSelectionValue(i => i.height)} onChange={(v: number) => handleDimensionChange('height', v)} />
              </div>
            </div>
            <RotationDial label={t('angle')} value={getSelectionValue(i => i.rotation || 0)} onChange={(v: number) => updateCanvasItems(selectedIds, { rotation: v })} />
          </div>

          <div className="flex flex-col gap-2 p-2.5 bg-black/20 rounded-xl border border-white/5">
            <div className="flex items-center gap-2 mb-0.5">
              <Target className="w-3.5 h-3.5 text-stone-400" />
              <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider">{t('pivot_point')}</span>
            </div>
            <div className="flex gap-4 items-center">
              <div className="grid grid-cols-3 gap-1.5 bg-black/40 p-2 rounded-xl border border-white/10 w-fit">
                {PIVOT_GRID.map((p, i) => {
                  const pv = getSelectionValue(item => ({ x: item.pivotX ?? 50, y: item.pivotY ?? 50 }));
                  const isActive = pv !== 'mixed' && Math.abs(pv.x - p.x) < 0.1 && Math.abs(pv.y - p.y) < 0.1;
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => handlePivotChange(p.x, p.y)}
                      className={cn(
                        "w-4 h-4 transition-all duration-200 cursor-pointer border rounded-md apple-press",
                        isActive
                          ? "bg-accent border-accent/40 shadow-[0_0_8px_var(--color-accent-glow)] scale-110"
                          : "bg-stone-800 border-white/5 hover:border-white/20 hover:bg-stone-700/50"
                      )}
                    />
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-2 flex-1">
                <ScrubbableInput label={<MoveHorizontal className="w-3.5 h-3.5 text-stone-400" />} name="PX" value={getSelectionValue(item => item.pivotX ?? 50) as number | 'mixed'} onChange={(v: number) => handlePivotChange(v, undefined)} formatter={(v) => `${Math.round(v as number)}% `} />
                <ScrubbableInput label={<MoveVertical className="w-3.5 h-3.5 text-stone-400" />} name="PY" value={getSelectionValue(item => item.pivotY ?? 50) as number | 'mixed'} onChange={(v: number) => handlePivotChange(undefined, v)} formatter={(v) => `${Math.round(v as number)}% `} />
              </div>
            </div>
          </div>
          <AlignmentTools onAlign={handleAlign} canDistribute={selectedIds.length >= 3} />
        </div>
      </PropertySection>

      <AutoLayoutSection baseItem={baseItem} canvasItems={canvasItems} onBatchUpdate={onBatchUpdate} />
      <ConstraintsSection baseItem={baseItem} onChange={(patch) => updateCanvasItems(selectedIds, patch)} />
      <ItemAppearanceSection
        baseItem={baseItem} selectedIds={selectedIds}
        getSelectionValue={getSelectionValue} updateCanvasItems={updateCanvasItems}
        onRadiusChange={handleRadiusChange} t={t}
      />
      <ShapeAdvancedSection baseItem={baseItem} selectedIds={selectedIds} updateCanvasItems={updateCanvasItems} t={t} />
      <ItemEffectsSection baseItem={baseItem} selectedIds={selectedIds} updateCanvasItems={updateCanvasItems} t={t} />
      <ItemStyleSection
        baseItem={baseItem} selectedIds={selectedIds} canvasItems={canvasItems}
        getSelectionValue={getSelectionValue} updateCanvasItems={updateCanvasItems} t={t}
      />

      {getSelectionValue(i => i.type) === 'text' && (
        <TypographySection
          selectedIds={selectedIds} canvasItems={canvasItems}
          updateCanvasItems={updateCanvasItems} onBatchUpdate={onBatchUpdate}
          isPreview={isPreview} t={t}
        />
      )}
    </div>
  );
};

export const ItemProperties = React.memo(ItemPropertiesComponent);
