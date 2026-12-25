import React from 'react';
import { ChevronRight } from 'lucide-react';
import { ICanvasItem } from '@/core/types';
import { cn } from '@/core/utils/cn';
import { ScrubbableInput } from './ScrubbableInput';

type ShapeData = NonNullable<ICanvasItem['shape']>;

interface ShapeControlsCommonProps {
  shape: ShapeData;
  expandPerItem: boolean;
  onToggleExpand: () => void;
  updateShapeData: (updates: Partial<ShapeData>) => void;
  t: (key: string, fallback?: string) => string;
}

export const StarShapeControls: React.FC<ShapeControlsCommonProps> = ({
  shape, expandPerItem, onToggleExpand, updateShapeData, t,
}) => (
  <div className="space-y-2">
    <div className="grid grid-cols-2 gap-2">
      <ScrubbableInput
        label="Points" name="Points" value={shape.starPoints ?? 5}
        min={3} max={60} step={1}
        onChange={(v) => updateShapeData({ starPoints: Math.round(v) })}
      />
      <ScrubbableInput
        label="Depth" name="Ratio" value={Math.round((shape.starRatio ?? 0.382) * 100)}
        min={5} max={95}
        onChange={(v) => updateShapeData({ starRatio: v / 100 })}
      />
    </div>

    <div className="grid grid-cols-2 gap-2">
      <ScrubbableInput
        label="Outer R" name="OuterRadius" value={shape.starOuterRadius ?? 0}
        min={0} max={100}
        onChange={(v) => updateShapeData({ starOuterRadius: v })}
      />
      <ScrubbableInput
        label="Inner R" name="InnerRadius" value={shape.starInnerRadius ?? 0}
        min={0} max={100}
        onChange={(v) => updateShapeData({ starInnerRadius: v })}
      />
    </div>

    {(shape.starPoints ?? 5) <= 16 && (
      <div className="pt-1 border-t border-white/5">
        <button
          type="button"
          onClick={onToggleExpand}
          className="flex items-center justify-between w-full text-[11px] text-stone-400 hover:text-stone-200 transition-colors py-0.5 cursor-pointer"
        >
          <span>{t('per_ray_fillets', 'Индивидуальные скругления лучей')}</span>
          <ChevronRight className={cn("w-3 h-3 transition-transform", expandPerItem && "rotate-90")} />
        </button>

        {expandPerItem && (
          <div className="grid grid-cols-4 gap-1.5 mt-2">
            {Array.from({ length: shape.starPoints ?? 5 }).map((_, idx) => (
              <ScrubbableInput
                key={idx}
                label={`R${idx + 1}`}
                name={`Ray_${idx + 1}`}
                value={shape.starOuterRadii?.[idx] ?? shape.starOuterRadius ?? 0}
                min={0} max={100}
                onChange={(v) => {
                  const cur = shape.starOuterRadii
                    ? [...shape.starOuterRadii]
                    : Array(shape.starPoints ?? 5).fill(shape.starOuterRadius ?? 0);
                  cur[idx] = v;
                  updateShapeData({ starOuterRadii: cur });
                }}
              />
            ))}
          </div>
        )}
      </div>
    )}
  </div>
);

export const PolygonShapeControls: React.FC<ShapeControlsCommonProps> = ({
  shape, expandPerItem, onToggleExpand, updateShapeData, t,
}) => (
  <div className="space-y-2">
    <div className="grid grid-cols-2 gap-2">
      <ScrubbableInput
        label="Sides" name="Sides"
        value={shape.polygonSides ?? (shape.shapeType === 'triangle' ? 3 : 5)}
        min={3} max={60} step={1}
        onChange={(v) => updateShapeData({ polygonSides: Math.round(v) })}
      />
      <ScrubbableInput
        label="Radius" name="PolygonRadius" value={shape.polygonCornerRadius ?? 0}
        min={0} max={100}
        onChange={(v) => updateShapeData({ polygonCornerRadius: v })}
      />
    </div>

    {(shape.polygonSides ?? 5) <= 12 && (
      <div className="pt-1 border-t border-white/5">
        <button
          type="button"
          onClick={onToggleExpand}
          className="flex items-center justify-between w-full text-[11px] text-stone-400 hover:text-stone-200 transition-colors py-0.5 cursor-pointer"
        >
          <span>{t('per_vertex_fillets', 'Скругление каждого угла')}</span>
          <ChevronRight className={cn("w-3 h-3 transition-transform", expandPerItem && "rotate-90")} />
        </button>

        {expandPerItem && (
          <div className="grid grid-cols-3 gap-1.5 mt-2">
            {Array.from({ length: shape.polygonSides ?? 5 }).map((_, idx) => (
              <ScrubbableInput
                key={idx}
                label={`V${idx + 1}`}
                name={`Vertex_${idx + 1}`}
                value={shape.polygonCornerRadii?.[idx] ?? shape.polygonCornerRadius ?? 0}
                min={0} max={100}
                onChange={(v) => {
                  const cur = shape.polygonCornerRadii
                    ? [...shape.polygonCornerRadii]
                    : Array(shape.polygonSides ?? 5).fill(shape.polygonCornerRadius ?? 0);
                  cur[idx] = v;
                  updateShapeData({ polygonCornerRadii: cur });
                }}
              />
            ))}
          </div>
        )}
      </div>
    )}
  </div>
);

export const CircleShapeControls: React.FC<ShapeControlsCommonProps> = ({
  shape, expandPerItem, onToggleExpand, updateShapeData, t,
}) => (
  <div className="space-y-2">
    <div className="grid grid-cols-2 gap-2">
      <ScrubbableInput
        label="Hole" name="InnerRadius" value={Math.round((shape.innerRadius ?? 0) * 100)}
        min={0} max={99}
        onChange={(v) => updateShapeData({ innerRadius: v / 100 })}
      />
      <ScrubbableInput
        label="Start" name="ArcStart" value={Math.round(shape.arcStart ?? 0)}
        min={0} max={360}
        onChange={(v) => updateShapeData({ arcStart: v })}
      />
    </div>

    <div className="grid grid-cols-2 gap-2">
      <ScrubbableInput
        label="Sweep" name="ArcSweep" value={Math.round(shape.arcSweep ?? 360)}
        min={1} max={360}
        onChange={(v) => updateShapeData({ arcSweep: v })}
      />
      <ScrubbableInput
        label="Sectors" name="SectorCount" value={shape.sectorCount ?? 1}
        min={1} max={24} step={1}
        onChange={(v) => updateShapeData({ sectorCount: Math.round(v) })}
      />
    </div>

    {(shape.sectorCount ?? 1) > 1 && (
      <div className="grid grid-cols-2 gap-2 pt-1 border-t border-white/5">
        <ScrubbableInput
          label="Gap" name="SectorGap" value={Math.round(shape.sectorGap ?? 0)}
          min={0} max={30}
          onChange={(v) => updateShapeData({ sectorGap: v })}
        />
      </div>
    )}

    {(shape.sectorCount ?? 1) > 1 && (shape.sectorCount ?? 1) <= 8 && (
      <div className="pt-1 border-t border-white/5">
        <button
          type="button"
          onClick={onToggleExpand}
          className="flex items-center justify-between w-full text-[11px] text-stone-400 hover:text-stone-200 transition-colors py-0.5 cursor-pointer"
        >
          <span>{t('sector_weights', 'Размеры секторов (пропорции)')}</span>
          <ChevronRight className={cn("w-3 h-3 transition-transform", expandPerItem && "rotate-90")} />
        </button>

        {expandPerItem && (
          <div className="grid grid-cols-4 gap-1.5 mt-2">
            {Array.from({ length: shape.sectorCount ?? 1 }).map((_, idx) => (
              <ScrubbableInput
                key={idx}
                label={`S${idx + 1}`}
                name={`Sector_${idx + 1}`}
                value={shape.sectorWeights?.[idx] ?? 1}
                min={0.1} max={10} step={0.1}
                onChange={(v) => {
                  const cur = shape.sectorWeights
                    ? [...shape.sectorWeights]
                    : Array(shape.sectorCount ?? 1).fill(1);
                  cur[idx] = v;
                  updateShapeData({ sectorWeights: cur });
                }}
              />
            ))}
          </div>
        )}
      </div>
    )}
  </div>
);
