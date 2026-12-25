import React from 'react';
import { Eye, Layers, Link2, Unlink, Sun, BoxSelect } from 'lucide-react';
import { cn } from '@/core/utils/cn';
import { ICanvasItem } from '@/core/types';
import { ScrubbableInput } from './ScrubbableInput';
import { PropertySection } from './PropertySection';
import { CornerTL, CornerTR, CornerBL, CornerBR } from './helpers';

interface ItemAppearanceSectionProps {
  baseItem: ICanvasItem;
  selectedIds: string[];
  getSelectionValue: <T,>(getter: (item: ICanvasItem) => T) => T | 'mixed';
  updateCanvasItems: (ids: string[], updates: Partial<ICanvasItem>) => void;
  onRadiusChange: (key: 'borderRadius' | 'borderRadiusTL' | 'borderRadiusTR' | 'borderRadiusBL' | 'borderRadiusBR', value: number) => void;
  t: (key: string, fallback?: string) => string;
}

export const ItemAppearanceSection: React.FC<ItemAppearanceSectionProps> = ({
  baseItem,
  selectedIds,
  getSelectionValue,
  updateCanvasItems,
  onRadiusChange,
  t,
}) => (
  <PropertySection title={t('appearance')} icon={Eye} defaultOpen={false}>
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <ScrubbableInput
          label={<Sun className="w-3.5 h-3.5" />}
          name="Opacity"
          value={getSelectionValue(i => i.opacity ?? 1)}
          onChange={(v: number) => updateCanvasItems(selectedIds, { opacity: v })}
          step={0.05}
          min={0}
          max={1}
          formatter={(v) => Math.round(v * 100) / 100}
        />
        <div className="flex items-center gap-1.5 min-w-0">
          <ScrubbableInput
            label={<BoxSelect className="w-3.5 h-3.5" />}
            name="Radius"
            value={getSelectionValue(i => i.borderRadius ?? 0)}
            onChange={(v: number) => onRadiusChange('borderRadius', v)}
            min={0}
          />
          <button
            type="button"
            onClick={() => updateCanvasItems(selectedIds, { lockBorderRadius: baseItem.lockBorderRadius === false })}
            className={cn(
              "h-9 w-9 shrink-0 flex items-center justify-center rounded-xl transition-all cursor-pointer apple-press border",
              baseItem.lockBorderRadius !== false
                ? "text-accent bg-accent/15 border-accent/30 shadow-sm shadow-accent/10"
                : "text-stone-500 hover:text-stone-300 hover:bg-white/5 border-white/5"
            )}
            title={baseItem.lockBorderRadius === false ? t('link') : t('unlink')}
          >
            {baseItem.lockBorderRadius !== false ? <Link2 className="w-4 h-4" /> : <Unlink className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {baseItem.lockBorderRadius === false && (
        <div className="grid grid-cols-4 gap-2 bg-black/20 p-2.5 rounded-xl border border-white/5">
          <ScrubbableInput label={<CornerTL />} name="RadiusTL" value={getSelectionValue(i => i.borderRadiusTL ?? 0)} onChange={(v: number) => onRadiusChange('borderRadiusTL', v)} min={0} />
          <ScrubbableInput label={<CornerTR />} name="RadiusTR" value={getSelectionValue(i => i.borderRadiusTR ?? 0)} onChange={(v: number) => onRadiusChange('borderRadiusTR', v)} min={0} />
          <ScrubbableInput label={<CornerBL />} name="RadiusBL" value={getSelectionValue(i => i.borderRadiusBL ?? 0)} onChange={(v: number) => onRadiusChange('borderRadiusBL', v)} min={0} />
          <ScrubbableInput label={<CornerBR />} name="RadiusBR" value={getSelectionValue(i => i.borderRadiusBR ?? 0)} onChange={(v: number) => onRadiusChange('borderRadiusBR', v)} min={0} />
        </div>
      )}

      {baseItem.shape?.shapeType === 'rect' ? (
        <div className="grid grid-cols-2 gap-2">
          <ScrubbableInput
            label="Smooth"
            name="Smoothing"
            value={Math.round((baseItem.shape.cornerSmoothing ?? 0) * 100)}
            onChange={(v: number) => updateCanvasItems(selectedIds, {
              shape: { ...baseItem.shape!, cornerSmoothing: Math.min(1, Math.max(0, v / 100)) }
            })}
            min={0}
            max={100}
            suffix="%"
          />
          <div className="flex items-center gap-2 bg-black/40 px-3 py-2 rounded-xl border border-white/5 select-none">
            <Layers className="w-3.5 h-3.5 text-stone-500" />
            <span className="text-[9px] font-bold text-stone-500 uppercase tracking-widest">{baseItem.zIndex + 1}</span>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2">
          <div className="flex items-center gap-2 bg-black/40 px-3 py-2 rounded-xl border border-white/5 select-none">
            <Layers className="w-3.5 h-3.5 text-stone-500" />
            <span className="text-[9px] font-bold text-stone-500 uppercase tracking-widest">{baseItem.zIndex + 1}</span>
          </div>
        </div>
      )}
    </div>
  </PropertySection>
);
