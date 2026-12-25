import React from 'react';
import { useTranslation } from 'react-i18next';
import { Trash2, Copy, Clipboard, ZoomIn, ZoomOut } from 'lucide-react';
import { cn } from '@/core/utils/cn';
import { Separator } from '@/shared/ui';
import { ToolbarTooltip } from './ToolbarTooltip';

export interface IToolButtonProps {
  icon: React.ElementType;
  label: string;
  shortcut?: string;
  active?: boolean;
  disabled?: boolean;
  danger?: boolean;
  onClick: () => void;
}

export const ToolButton: React.FC<IToolButtonProps> = ({
  icon: Icon, label, shortcut, active, disabled, danger, onClick
}) => (
  <ToolbarTooltip label={label} shortcut={shortcut}>
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={cn(
        "relative flex items-center justify-center w-9 h-9 rounded-xl transition-all duration-200 shrink-0 cursor-pointer apple-press",
        "disabled:opacity-20 disabled:pointer-events-none",
        active
          ? "bg-accent/20 text-accent ring-1 ring-accent/30 shadow-[0_0_15px_rgba(245,158,11,0.1)]"
          : danger
            ? "text-stone-500 hover:text-red-400 hover:bg-red-500/10"
            : "text-stone-400 hover:text-stone-100 hover:bg-white/5"
      )}
    >
      <Icon className="w-4 h-4" />
    </button>
  </ToolbarTooltip>
);

interface ToolbarSelectionAndZoomProps {
  hasSelection: boolean;
  canPaste: boolean;
  zoom: number;
  onCopy: () => void;
  onPaste: () => void;
  onDelete: () => void;
  onZoomOut: () => void;
  onZoomIn: () => void;
  onZoomFit: () => void;
}

export const ToolbarSelectionAndZoom: React.FC<ToolbarSelectionAndZoomProps> = ({
  hasSelection,
  canPaste,
  zoom,
  onCopy,
  onPaste,
  onDelete,
  onZoomOut,
  onZoomIn,
  onZoomFit,
}) => {
  const { t } = useTranslation();

  return (
    <>
      <div className={cn(
        "flex items-center gap-1 transition-all duration-300 overflow-hidden",
        hasSelection ? "max-w-[150px] opacity-100" : "max-w-0 opacity-0"
      )}>
        <ToolButton icon={Copy} label={t('copy', 'Copy')} shortcut="⌘C" onClick={onCopy} />
        <ToolButton icon={Clipboard} label={t('paste', 'Paste')} shortcut="⌘V" disabled={!canPaste} onClick={onPaste} />
        <ToolButton icon={Trash2} label={t('delete', 'Delete')} shortcut="⌫" danger onClick={onDelete} />
        <Separator orientation="vertical" className="h-5 my-auto" />
      </div>

      <div className="flex items-center gap-1">
        <ToolButton
          icon={ZoomOut}
          label={t('zoom_out', 'Zoom Out')}
          shortcut="⌘−"
          disabled={zoom <= 0.1}
          onClick={onZoomOut}
        />
        <ToolbarTooltip label={t('reset_zoom', 'Reset Zoom')} shortcut="⌘0">
          <button
            type="button"
            onClick={onZoomFit}
            className="h-9 px-2 rounded-xl text-stone-500 hover:text-stone-100 hover:bg-white/5 transition-all text-[11px] font-mono font-bold tabular-nums min-w-[48px] apple-press cursor-pointer"
          >
            {Math.round(zoom * 100)}%
          </button>
        </ToolbarTooltip>
        <ToolButton
          icon={ZoomIn}
          label={t('zoom_in', 'Zoom In')}
          shortcut="⌘+"
          disabled={zoom >= 4}
          onClick={onZoomIn}
        />
      </div>
    </>
  );
};
