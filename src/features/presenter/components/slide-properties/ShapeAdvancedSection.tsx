import React, { useState } from 'react';
import { useSetAtom } from 'jotai';
import {
  Shapes, Star, Circle, Square, Diamond, Triangle,
  Save, Library, Waypoints
} from 'lucide-react';
import { ICanvasItem, ShapeType } from '@/core/types';
import { vectorEditingItemIdAtom } from '@/core/store/uiAtoms';
import { cn } from '@/core/utils/cn';
import { PropertySection } from './PropertySection';
import { ShapePresetsModal } from '../slide-editor/modals/ShapePresetsModal';
import { ShapePresetBakeModal } from '../slide-editor/modals/ShapePresetBakeModal';
import { applyPresetToCanvasItem } from '../../services/shapePresetsService';
import { shapeItemToVectorNodes } from '../slide-editor/renderers/vectorGeometry';
import { StarShapeControls, PolygonShapeControls, CircleShapeControls } from './ShapeGeometryControls';

interface ShapeAdvancedSectionProps {
  baseItem: ICanvasItem;
  selectedIds: string[];
  updateCanvasItems: (ids: string[], updates: Partial<ICanvasItem>) => void;
  t: (key: string, fallback?: string) => string;
}

const SHAPE_TYPE_BUTTONS = [
  { type: 'rect' as ShapeType, icon: Square, label: 'Rect' },
  { type: 'circle' as ShapeType, icon: Circle, label: 'Circle/Donut' },
  { type: 'polygon' as ShapeType, icon: Triangle, label: 'Polygon' },
  { type: 'star' as ShapeType, icon: Star, label: 'Star' },
  { type: 'diamond' as ShapeType, icon: Diamond, label: 'Diamond' },
];

export const ShapeAdvancedSection: React.FC<ShapeAdvancedSectionProps> = ({
  baseItem,
  selectedIds,
  updateCanvasItems,
  t,
}) => {
  const [expandPerItem, setExpandPerItem] = useState(false);
  const [isPresetsModalOpen, setIsPresetsModalOpen] = useState(false);
  const [isBakeModalOpen, setIsBakeModalOpen] = useState(false);
  const setVectorEditingId = useSetAtom(vectorEditingItemIdAtom);

  if (baseItem.type !== 'shape') return null;

  const shape = baseItem.shape || { shapeType: 'rect' };
  const shapeType = shape.shapeType;

  const handleShapeTypeChange = (type: ShapeType) => {
    const nextShape = { ...shape, shapeType: type };
    if (type === 'star') {
      nextShape.starPoints = nextShape.starPoints ?? 5;
      nextShape.starRatio = nextShape.starRatio ?? 0.382;
    } else if (type === 'polygon') {
      nextShape.polygonSides = nextShape.polygonSides ?? 5;
    } else if (type === 'triangle') {
      nextShape.shapeType = 'polygon';
      nextShape.polygonSides = 3;
    } else if (type === 'circle') {
      nextShape.innerRadius = nextShape.innerRadius ?? 0;
    }
    updateCanvasItems(selectedIds, { shape: nextShape });
  };

  const updateShapeData = (updates: Partial<typeof shape>) => {
    updateCanvasItems(selectedIds, { shape: { ...shape, ...updates } });
  };

  const handleConvertToPath = () => {
    const vector = shapeItemToVectorNodes(baseItem);
    updateCanvasItems(selectedIds, {
      type: 'path',
      shape: undefined,
      path: { nodes: vector.nodes, isClosed: vector.isClosed },
    });
    setVectorEditingId(baseItem.id);
  };

  const isPolygonUnified = shapeType === 'polygon' || shapeType === 'triangle';
  const toggleExpand = () => setExpandPerItem((prev) => !prev);

  return (
    <>
      <PropertySection
        title={t('shape_properties', 'Свойства фигуры')}
        icon={Shapes}
        extra={
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setIsPresetsModalOpen(true)}
              className="p-1 rounded-lg text-stone-400 hover:text-accent hover:bg-white/5 transition-colors cursor-pointer"
              title={t('presets', 'Пресеты')}
            >
              <Library className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setIsBakeModalOpen(true)}
              className="p-1 rounded-lg text-stone-400 hover:text-accent hover:bg-white/5 transition-colors cursor-pointer"
              title={t('save_as_preset', 'Сохранить как пресет')}
            >
              <Save className="w-3.5 h-3.5" />
            </button>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-5 gap-1 bg-black/40 p-1 rounded-xl border border-white/5">
            {SHAPE_TYPE_BUTTONS.map((btn) => {
              const Icon = btn.icon;
              const active = shapeType === btn.type || (btn.type === 'polygon' && shapeType === 'triangle');
              return (
                <button
                  key={btn.type}
                  type="button"
                  onClick={() => handleShapeTypeChange(btn.type)}
                  className={cn(
                    "h-7 flex items-center justify-center rounded-lg transition-all cursor-pointer apple-press",
                    active
                      ? "bg-accent/20 text-accent font-semibold border border-accent/30 shadow-sm"
                      : "text-stone-400 hover:text-stone-200 hover:bg-white/5"
                  )}
                  title={btn.label}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleConvertToPath}
            className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-white/5 hover:bg-white/10 text-stone-300 hover:text-white text-xs border border-white/10 transition-colors cursor-pointer apple-press"
            title={t('convert_to_path_tooltip', 'Запечь фигуру в свободный векторный контур Безье')}
          >
            <Waypoints className="w-3.5 h-3.5 text-accent" />
            <span>{t('convert_to_path', 'Преобразовать в контур (Flatten)')}</span>
          </button>

          {shapeType === 'star' && (
            <StarShapeControls shape={shape} expandPerItem={expandPerItem} onToggleExpand={toggleExpand} updateShapeData={updateShapeData} t={t} />
          )}
          {isPolygonUnified && (
            <PolygonShapeControls shape={shape} expandPerItem={expandPerItem} onToggleExpand={toggleExpand} updateShapeData={updateShapeData} t={t} />
          )}
          {shapeType === 'circle' && (
            <CircleShapeControls shape={shape} expandPerItem={expandPerItem} onToggleExpand={toggleExpand} updateShapeData={updateShapeData} t={t} />
          )}
        </div>
      </PropertySection>

      <ShapePresetsModal
        isOpen={isPresetsModalOpen}
        onClose={() => setIsPresetsModalOpen(false)}
        filterShapeType={shapeType}
        onSelectPreset={(preset) => {
          const applied = applyPresetToCanvasItem(baseItem, preset);
          updateCanvasItems([baseItem.id], applied);
        }}
      />

      <ShapePresetBakeModal
        isOpen={isBakeModalOpen}
        onClose={() => setIsBakeModalOpen(false)}
        item={baseItem}
        onSaved={() => {}}
      />
    </>
  );
};
