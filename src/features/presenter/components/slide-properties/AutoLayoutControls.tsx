// @harness-ignore: touch-target (desktop-only compact toolbar/panel control)
import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  ArrowDown,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Maximize2,
  WrapText,
  Split,
} from 'lucide-react';
import { IAutoLayoutConfig } from '@/core/types';
import { ScrubbableInput } from './ScrubbableInput';
import { cn } from '@/core/utils/cn';

interface AutoLayoutFlowControlsProps {
  config: IAutoLayoutConfig;
  onUpdate: (patch: Partial<IAutoLayoutConfig>) => void;
}

export const AutoLayoutFlowControls: React.FC<AutoLayoutFlowControlsProps> = ({ config, onUpdate }) => {
  const { t } = useTranslation();

  return (
    <div className="flex items-center justify-between gap-1.5 flex-wrap">
      <div className="flex items-center gap-1 bg-white/5 p-1 rounded-lg border border-white/5">
        <button
          type="button"
          onClick={() => onUpdate({ direction: 'horizontal' })}
          className={cn(
            "p-1.5 rounded transition-all cursor-pointer",
            config.direction === 'horizontal'
              ? "bg-accent text-accent-foreground shadow-xs"
              : "text-stone-400 hover:text-stone-200"
          )}
          title={t('autolayout_horizontal', 'Horizontal flow')}
        >
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onUpdate({ direction: 'vertical' })}
          className={cn(
            "p-1.5 rounded transition-all cursor-pointer",
            config.direction === 'vertical'
              ? "bg-accent text-accent-foreground shadow-xs"
              : "text-stone-400 hover:text-stone-200"
          )}
          title={t('autolayout_vertical', 'Vertical flow')}
        >
          <ArrowDown className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex items-center gap-1 bg-white/5 p-1 rounded-lg border border-white/5">
        {([
          { align: 'start', icon: AlignLeft, label: t('align_start', 'Align start') },
          { align: 'center', icon: AlignCenter, label: t('align_center', 'Align center') },
          { align: 'end', icon: AlignRight, label: t('align_end', 'Align end') },
        ] as const).map(({ align, icon: Icon, label }) => (
          <button
            key={align}
            type="button"
            onClick={() => onUpdate({ align })}
            className={cn(
              "p-1.5 rounded transition-all cursor-pointer",
              config.align === align
                ? "bg-accent text-accent-foreground shadow-xs"
                : "text-stone-400 hover:text-stone-200"
            )}
            title={label}
          >
            <Icon className="w-3.5 h-3.5" />
          </button>
        ))}
      </div>

      <div className="flex items-center gap-1 bg-white/5 p-1 rounded-lg border border-white/5">
        <button
          type="button"
          onClick={() => onUpdate({ hugContents: !config.hugContents })}
          className={cn(
            "p-1.5 rounded transition-all cursor-pointer",
            config.hugContents
              ? "bg-accent text-accent-foreground shadow-xs"
              : "text-stone-400 hover:text-stone-200"
          )}
          title={t('autolayout_hug', 'Hug contents')}
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onUpdate({ wrap: !config.wrap })}
          className={cn(
            "p-1.5 rounded transition-all cursor-pointer",
            config.wrap
              ? "bg-accent text-accent-foreground shadow-xs"
              : "text-stone-400 hover:text-stone-200"
          )}
          title={t('autolayout_wrap', 'Wrap')}
        >
          <WrapText className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onUpdate({ isSpaceBetween: !config.isSpaceBetween })}
          className={cn(
            "p-1.5 rounded transition-all cursor-pointer",
            config.isSpaceBetween
              ? "bg-accent text-accent-foreground shadow-xs"
              : "text-stone-400 hover:text-stone-200"
          )}
          title={t('autolayout_space_between', 'Space Between')}
        >
          <Split className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

interface AutoLayoutDetailedPaddingProps {
  config: IAutoLayoutConfig;
  onUpdate: (patch: Partial<IAutoLayoutConfig>) => void;
}

export const AutoLayoutDetailedPadding: React.FC<AutoLayoutDetailedPaddingProps> = ({ config, onUpdate }) => (
  <div className="grid grid-cols-4 gap-1.5 pt-1 bg-white/5 p-2 rounded-lg border border-white/5">
    <ScrubbableInput
      label="T"
      value={config.paddingTop ?? config.padding ?? 16}
      onChange={(val) => onUpdate({ paddingTop: Math.max(0, val) })}
      min={0} max={300} step={1} suffix="px"
    />
    <ScrubbableInput
      label="R"
      value={config.paddingRight ?? config.padding ?? 16}
      onChange={(val) => onUpdate({ paddingRight: Math.max(0, val) })}
      min={0} max={300} step={1} suffix="px"
    />
    <ScrubbableInput
      label="B"
      value={config.paddingBottom ?? config.padding ?? 16}
      onChange={(val) => onUpdate({ paddingBottom: Math.max(0, val) })}
      min={0} max={300} step={1} suffix="px"
    />
    <ScrubbableInput
      label="L"
      value={config.paddingLeft ?? config.padding ?? 16}
      onChange={(val) => onUpdate({ paddingLeft: Math.max(0, val) })}
      min={0} max={300} step={1} suffix="px"
    />
  </div>
);
