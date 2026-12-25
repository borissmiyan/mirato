// @harness-ignore: touch-target (desktop-only compact toolbar/panel control)
import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LayoutGrid, SlidersHorizontal, Pin } from 'lucide-react';
import { PropertySection } from './PropertySection';
import { ScrubbableInput } from './ScrubbableInput';
import { ICanvasItem, IAutoLayoutConfig } from '@/core/types';
import { computeAutoLayout } from '@/core/utils/autoLayoutEngine';
import { cn } from '@/core/utils/cn';
import { AutoLayoutFlowControls, AutoLayoutDetailedPadding } from './AutoLayoutControls';

interface AutoLayoutSectionProps {
  baseItem: ICanvasItem;
  canvasItems: ICanvasItem[];
  onBatchUpdate: (updates: Array<{ id: string; updates: Partial<ICanvasItem> }>) => void;
}

export const AutoLayoutSection: React.FC<AutoLayoutSectionProps> = ({
  baseItem,
  canvasItems,
  onBatchUpdate,
}) => {
  const { t } = useTranslation();
  const [showDetailedPadding, setShowDetailedPadding] = useState(false);

  const config: IAutoLayoutConfig = useMemo(() => baseItem.autoLayout || {
    enabled: false,
    direction: 'horizontal',
    gap: 16,
    padding: 16,
    align: 'start',
    hugContents: false,
    wrap: false,
    isSpaceBetween: false,
  }, [baseItem.autoLayout]);

  const handleUpdateConfig = useCallback((patch: Partial<IAutoLayoutConfig>) => {
    const nextConfig: IAutoLayoutConfig = {
      ...config,
      ...patch,
      enabled: patch.enabled !== undefined ? patch.enabled : true,
    };

    const containerWithConfig: ICanvasItem = {
      ...baseItem,
      autoLayout: nextConfig,
    };

    const children = canvasItems.filter(
      (it) => it.id !== baseItem.id && it.groupId && it.groupId === baseItem.groupId
    );

    if (children.length > 0 && nextConfig.enabled) {
      const { container: updatedContainer, children: updatedChildren } = computeAutoLayout(
        containerWithConfig,
        children
      );

      onBatchUpdate([
        {
          id: baseItem.id,
          updates: {
            autoLayout: nextConfig,
            width: updatedContainer.width,
            height: updatedContainer.height,
          },
        },
        ...updatedChildren.map((c) => ({
          id: c.id,
          updates: { x: c.x, y: c.y },
        })),
      ]);
    } else {
      onBatchUpdate([{ id: baseItem.id, updates: { autoLayout: nextConfig } }]);
    }
  }, [config, baseItem, canvasItems, onBatchUpdate]);

  const toggleAbsoluteInLayout = useCallback(() => {
    onBatchUpdate([
      { id: baseItem.id, updates: { isAbsoluteInLayout: !baseItem.isAbsoluteInLayout } },
    ]);
  }, [baseItem.id, baseItem.isAbsoluteInLayout, onBatchUpdate]);

  return (
    <PropertySection
      title={t('auto_layout', 'Auto Layout')}
      icon={LayoutGrid}
      extra={
        <div className="flex items-center gap-1.5">
          {baseItem.groupId && (
            <button
              type="button"
              onClick={toggleAbsoluteInLayout}
              className={cn(
                "p-1 rounded-md transition-all border cursor-pointer",
                baseItem.isAbsoluteInLayout
                  ? "bg-accent/20 border-accent/40 text-accent shadow-xs"
                  : "bg-white/5 border-white/5 text-stone-400 hover:text-stone-200"
              )}
              title={baseItem.isAbsoluteInLayout ? t('autolayout_absolute_on', 'Absolute position active (disable)') : t('autolayout_absolute_off', 'Make absolute inside Auto Layout')}
            >
              <Pin className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => handleUpdateConfig({ enabled: !config.enabled })}
            className={cn(
              "flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-medium transition-all border cursor-pointer apple-press",
              config.enabled
                ? "bg-accent/20 border-accent/40 text-accent shadow-sm"
                : "bg-white/5 border-white/5 text-stone-400 hover:text-stone-200 hover:bg-white/10"
            )}
            title={config.enabled ? t('autolayout_disable', 'Disable Auto Layout') : t('autolayout_enable', 'Enable Auto Layout (Shift+A)')}
          >
            <span>{config.enabled ? t('on', 'On') : t('off', 'Off')}</span>
          </button>
        </div>
      }
    >
      {config.enabled && (
        <div className="space-y-3 pt-1">
          <AutoLayoutFlowControls config={config} onUpdate={handleUpdateConfig} />

          <div className="grid grid-cols-2 gap-2">
            <ScrubbableInput
              label="Gap"
              value={config.gap ?? 16}
              onChange={(val) => handleUpdateConfig({ gap: Math.max(0, val) })}
              min={0}
              max={300}
              step={1}
              suffix="px"
            />
            <div className="relative flex items-center">
              <ScrubbableInput
                label="Pad"
                value={config.padding ?? 16}
                onChange={(val) => handleUpdateConfig({ padding: Math.max(0, val) })}
                min={0}
                max={300}
                step={1}
                suffix="px"
              />
              <button
                type="button"
                onClick={() => setShowDetailedPadding(!showDetailedPadding)}
                className={cn(
                  "absolute right-1 p-1 rounded transition-colors text-stone-400 hover:text-stone-200",
                  showDetailedPadding && "text-accent"
                )}
                title={t('autolayout_individual_padding', 'Configure padding per side')}
              >
                <SlidersHorizontal className="w-3 h-3" />
              </button>
            </div>
          </div>

          {showDetailedPadding && (
            <AutoLayoutDetailedPadding config={config} onUpdate={handleUpdateConfig} />
          )}
        </div>
      )}
    </PropertySection>
  );
};
