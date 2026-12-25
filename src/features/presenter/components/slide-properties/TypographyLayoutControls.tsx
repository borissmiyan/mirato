import React from 'react';
import {
  AlignLeft as AlignLeftIcon,
  AlignCenter as AlignCenterIcon,
  AlignRight as AlignRightIcon,
  AlignJustify,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  MoveHorizontal,
  MoveVertical,
  BoxSelect,
} from 'lucide-react';
import { cn } from '@/core/utils/cn';
import { ICanvasItem } from '@/core/types';

interface TypographyLayoutControlsProps {
  selectedIds: string[];
  getSelectionValue: <T,>(getter: (item: ICanvasItem) => T) => T | 'mixed';
  updateCanvasItems: (ids: string[], updates: Partial<ICanvasItem>) => void;
  onBatchUpdate: (updates: Array<{ id: string; updates: Partial<ICanvasItem> }>) => void;
  t: (key: string, fallback?: string) => string;
}

export const TypographyLayoutControls: React.FC<TypographyLayoutControlsProps> = ({
  selectedIds,
  getSelectionValue,
  updateCanvasItems,
  onBatchUpdate,
  t,
}) => {
  const handleResizingMode = (mode: 'auto-width' | 'auto-height' | 'fixed') => {
    if (mode !== 'fixed') {
      updateCanvasItems(selectedIds, { text: { resizingMode: mode } } as never);
      return;
    }

    const updates: Array<{ id: string; updates: Partial<ICanvasItem> }> = [];
    const canvasEl = document.getElementById('slide-canvas-container');
    const cRect = canvasEl?.getBoundingClientRect();

    selectedIds.forEach(id => {
      const el = document.getElementById(`item-${id}`);
      if (el && cRect && cRect.width > 0 && cRect.height > 0) {
        const eRect = el.getBoundingClientRect();
        updates.push({
          id,
          updates: {
            width: Number(((eRect.width / cRect.width) * 100).toFixed(2)),
            height: Number(((eRect.height / cRect.height) * 100).toFixed(2)),
            text: { resizingMode: 'fixed' } as never,
          },
        });
      } else {
        updates.push({ id, updates: { text: { resizingMode: 'fixed' } as never } });
      }
    });
    onBatchUpdate(updates);
  };

  return (
    <>
      <div className="space-y-2">
        <span className="text-[9px] font-bold text-stone-500 uppercase tracking-widest px-1">{t('alignment')}</span>
        <div className="grid grid-cols-2 gap-2">
          <div className="flex bg-black/40 p-1 rounded-xl border border-white/5 gap-0.5">
            {(['left', 'center', 'right', 'justify'] as const).map((align) => (
              <button
                type="button"
                key={align}
                onClick={() => updateCanvasItems(selectedIds, { text: { alignHorizontal: align as never } } as never)}
                onMouseDown={(e) => e.preventDefault()}
                className={cn(
                  "flex-1 py-1.5 rounded-xl flex items-center justify-center transition-all cursor-pointer apple-press",
                  getSelectionValue(i => i.text?.alignHorizontal || 'center') === align
                    ? "bg-accent/15 text-accent shadow-sm shadow-accent/10 border border-accent/30 font-bold"
                    : "text-stone-400 hover:bg-white/5 hover:text-stone-200 border border-transparent"
                )}
              >
                {align === 'left' && <AlignLeftIcon className="w-3.5 h-3.5" />}
                {align === 'center' && <AlignCenterIcon className="w-3.5 h-3.5" />}
                {align === 'right' && <AlignRightIcon className="w-3.5 h-3.5" />}
                {align === 'justify' && <AlignJustify className="w-3.5 h-3.5" />}
              </button>
            ))}
          </div>
          <div className="flex bg-black/40 p-1 rounded-xl border border-white/5 gap-0.5">
            {(['top', 'middle', 'bottom'] as const).map((align) => (
              <button
                type="button"
                key={align}
                onClick={() => updateCanvasItems(selectedIds, { text: { alignVertical: align as never } } as never)}
                onMouseDown={(e) => e.preventDefault()}
                className={cn(
                  "flex-1 py-1.5 rounded-xl flex items-center justify-center transition-all cursor-pointer apple-press",
                  getSelectionValue(i => i.text?.alignVertical || 'middle') === align
                    ? "bg-accent/15 text-accent shadow-sm shadow-accent/10 border border-accent/30 font-bold"
                    : "text-stone-400 hover:bg-white/5 hover:text-stone-200 border border-transparent"
                )}
              >
                {align === 'top' && <AlignVerticalJustifyStart className="w-3.5 h-3.5" />}
                {align === 'middle' && <AlignVerticalJustifyCenter className="w-3.5 h-3.5" />}
                {align === 'bottom' && <AlignVerticalJustifyEnd className="w-3.5 h-3.5" />}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <span className="text-[9px] font-bold text-stone-500 uppercase tracking-widest px-1">{t('behavior')}</span>
        <div className="flex bg-black/40 p-1 rounded-xl border border-white/5 gap-0.5">
          {([
            { mode: 'auto-width', icon: MoveHorizontal, short: t('auto_width') },
            { mode: 'auto-height', icon: MoveVertical, short: t('auto_height') },
            { mode: 'fixed', icon: BoxSelect, short: t('fixed_size') },
          ] as const).map(({ mode, icon: Icon, short }) => (
            <button
              type="button"
              key={mode}
              onClick={() => handleResizingMode(mode)}
              onMouseDown={(e) => e.preventDefault()}
              className={cn(
                "flex-1 py-1.5 rounded-xl flex flex-col items-center justify-center gap-1 transition-all cursor-pointer apple-press group/mode",
                getSelectionValue(i => i.text?.resizingMode || 'auto-height') === mode
                  ? "bg-accent/15 text-accent border border-accent/30 font-bold"
                  : "text-stone-400 hover:bg-white/5 hover:text-stone-200 border border-transparent"
              )}
              title={short}
            >
              <Icon className="w-3.5 h-3.5" />
              <span className="text-[7px] font-black uppercase tracking-tighter text-center leading-tight hidden group-hover/mode:block">
                {short}
              </span>
            </button>
          ))}
        </div>
      </div>
    </>
  );
};
