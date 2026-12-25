// @harness-ignore: touch-target (desktop-only compact toolbar/panel control)
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Edit2, Trash2, FolderOpen, RefreshCw, CopyPlus, XCircle, Eye, Image as ImageIcon, Download, X } from 'lucide-react';
import { CustomSlideStackIcon } from '@/shared/ui';
import { IMediaItem, IMediaBin, MediaColorTag } from '@/core/types';
import { ContextMenuItem } from '@/shared/ui/ContextMenu';
import { ipcService } from '@/core/services/ipcService';
import { MediaExportService } from '../../services/MediaExportService';
import { cn } from '@/core/utils/cn';

export const TAG_COLORS: Record<MediaColorTag, { bg: string; name: string }> = {
  red:    { bg: 'bg-red-500',    name: 'Red' },
  orange: { bg: 'bg-orange-500', name: 'Orange' },
  yellow: { bg: 'bg-amber-400',  name: 'Yellow' },
  green:  { bg: 'bg-emerald-500', name: 'Green' },
  blue:   { bg: 'bg-blue-500',   name: 'Blue' },
  purple: { bg: 'bg-purple-500', name: 'Purple' },
};

const COLOR_TAG_ORDER: MediaColorTag[] = ['red', 'orange', 'yellow', 'green', 'blue', 'purple'];

interface ColorTagRowProps {
  targetItems: IMediaItem[];
  onSetColorTag: (color?: MediaColorTag) => void;
  onClose: () => void;
}

export const MediaColorTagRow: React.FC<ColorTagRowProps> = ({ targetItems, onSetColorTag, onClose }) => {
  const { t } = useTranslation();

  return (
    <div className="flex items-center gap-2 px-3.5 h-12 min-h-[48px] border-b border-white/5">
      <span className="text-xs text-stone-400 font-medium mr-1">{t('media_pool.tags', 'Tags')}:</span>
      {COLOR_TAG_ORDER.map(color => (
        <button
          key={color}
          type="button"
          onClick={() => {
            onSetColorTag(color);
            onClose();
          }}
          className={cn(
            "w-6 h-6 rounded-full transition-transform hover:scale-125 cursor-pointer border border-white/20 active:scale-95",
            TAG_COLORS[color].bg,
            targetItems.length > 0 && targetItems.every(i => i.colorTag === color) && "ring-2 ring-white scale-110"
          )}
          title={TAG_COLORS[color].name}
          aria-label={TAG_COLORS[color].name}
        />
      ))}
      <button
        type="button"
        onClick={() => {
          onSetColorTag(undefined);
          onClose();
        }}
        className="w-6 h-6 rounded-full flex items-center justify-center text-stone-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer text-xs font-bold active:scale-95"
        title={t('media_pool.clear_tag', 'Clear tag')}
        aria-label={t('media_pool.clear_tag', 'Clear tag')}
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

interface MultipleItemMenuProps {
  targetItems: IMediaItem[];
  activePresentationId: string | null;
  bins: IMediaBin[];
  onCreatePresentation: (items: IMediaItem[]) => void;
  onAddToActivePresentation: (items: IMediaItem[]) => void;
  onMoveToRoot: () => void;
  onMoveToBin: (bin: IMediaBin) => void;
  onClearSelection?: () => void;
  onDelete: () => void;
  onClose: () => void;
}

export const MultipleMediaMenuItems: React.FC<MultipleItemMenuProps> = ({
  targetItems,
  activePresentationId,
  bins,
  onCreatePresentation,
  onAddToActivePresentation,
  onMoveToRoot,
  onMoveToBin,
  onClearSelection,
  onDelete,
  onClose,
}) => {
  const { t } = useTranslation();

  return (
    <>
      <ContextMenuItem
        icon={<CustomSlideStackIcon className="w-3 h-3 text-accent" />}
        label={t('media_pool.create_presentation_multiple', 'Create Presentation ({{count}})', { count: targetItems.length })}
        onClick={() => {
          onCreatePresentation(targetItems);
          onClose();
        }}
      />
      {activePresentationId && (
        <ContextMenuItem
          icon={<CopyPlus className="w-3 h-3 text-sky-400" />}
          label={t('media_pool.add_to_current_presentation_multiple', 'Add to Current Presentation ({{count}})', { count: targetItems.length })}
          onClick={() => {
            onAddToActivePresentation(targetItems);
            onClose();
          }}
        />
      )}
      <ContextMenuItem
        icon={<Download className="w-3 h-3 text-sky-400" />}
        label={t('media_pool.export_to_disk_multiple', 'Save to Disk ({{count}})...', { count: targetItems.length })}
        onClick={() => {
          MediaExportService.exportMultipleItems(targetItems);
          onClose();
        }}
      />
      <div className="my-1 border-t border-white/5" />
      {targetItems.some(i => !!i.binId) && (
        <ContextMenuItem
          icon={<FolderOpen className="w-3 h-3 text-amber-500/80" />}
          label={t('media_pool.move_to_root', 'Move to Root')}
          onClick={onMoveToRoot}
        />
      )}
      {bins.map(bin => (
        <ContextMenuItem
          key={bin.id}
          icon={<FolderOpen className="w-3 h-3 text-amber-500/80" />}
          label={t('media_pool.move_to_bin', 'Move to {{name}}', { name: bin.name })}
          onClick={() => onMoveToBin(bin)}
        />
      ))}
      <div className="my-1 border-t border-white/5" />
      {onClearSelection && (
        <ContextMenuItem
          icon={<XCircle className="w-3 h-3 text-stone-400" />}
          label={t('media_pool.clear_selection', 'Clear Selection')}
          onClick={() => {
            onClearSelection();
            onClose();
          }}
        />
      )}
      <ContextMenuItem
        icon={<Trash2 className="w-3 h-3" />}
        label={t('media_pool.delete_multiple', 'Delete Selected ({{count}})', { count: targetItems.length })}
        danger
        onClick={onDelete}
      />
    </>
  );
};

interface SingleItemMenuProps {
  item: IMediaItem;
  activePresentationId: string | null;
  previewSlideId: string | null;
  bins: IMediaBin[];
  onQuickLook?: (item: IMediaItem) => void;
  onRevealInFolder: (item: IMediaItem) => void;
  onRelink: (item: IMediaItem) => void;
  onRename: (item: IMediaItem) => void;
  onCreatePresentation: (items: IMediaItem[]) => void;
  onAddToActivePresentation: (items: IMediaItem[]) => void;
  onSetAsSlideBackground: (item: IMediaItem) => void;
  onMoveToRoot: () => void;
  onMoveToBin: (bin: IMediaBin) => void;
  onDelete: () => void;
  onClose: () => void;
}

export const SingleMediaMenuItems: React.FC<SingleItemMenuProps> = ({
  item,
  activePresentationId,
  previewSlideId,
  bins,
  onQuickLook,
  onRevealInFolder,
  onRelink,
  onRename,
  onCreatePresentation,
  onAddToActivePresentation,
  onSetAsSlideBackground,
  onMoveToRoot,
  onMoveToBin,
  onDelete,
  onClose,
}) => {
  const { t } = useTranslation();

  return (
    <>
      {onQuickLook && !item.isMissing && (
        <ContextMenuItem
          icon={<Eye className="w-3 h-3" />}
          label={t('media_pool.quick_look', 'Quick Look')}
          shortcut="Shift+Space"
          onClick={() => {
            onQuickLook(item);
            onClose();
          }}
        />
      )}
      {ipcService.isElectron() && item.path && !item.isMissing && (
        <ContextMenuItem
          icon={<FolderOpen className="w-3 h-3" />}
          label={t('media_pool.reveal_in_finder', 'Show in Folder')}
          onClick={() => {
            onRevealInFolder(item);
            onClose();
          }}
        />
      )}
      <ContextMenuItem
        icon={<RefreshCw className="w-3 h-3" />}
        label={t('media_pool.relink', 'Relink File...')}
        onClick={() => {
          onRelink(item);
          onClose();
        }}
      />
      <ContextMenuItem
        icon={<Edit2 className="w-3 h-3" />}
        label={t('media_pool.rename', 'Rename')}
        onClick={() => {
          onRename(item);
          onClose();
        }}
      />
      <div className="my-1 border-t border-white/5" />
      <ContextMenuItem
        icon={<CustomSlideStackIcon className="w-3 h-3 text-accent" />}
        label={t('media_pool.create_presentation', 'Create Presentation from Media')}
        onClick={() => {
          onCreatePresentation([item]);
          onClose();
        }}
      />
      {activePresentationId && (
        <ContextMenuItem
          icon={<CopyPlus className="w-3 h-3 text-sky-400" />}
          label={t('media_pool.add_to_current_presentation', 'Add to Current Presentation')}
          onClick={() => {
            onAddToActivePresentation([item]);
            onClose();
          }}
        />
      )}
      <ContextMenuItem
        icon={<Download className="w-3 h-3 text-sky-400" />}
        label={t('media_pool.export_to_disk', 'Save to Disk...')}
        onClick={() => {
          MediaExportService.exportSingleItem(item);
          onClose();
        }}
      />
      {activePresentationId && previewSlideId && (item.type === 'image' || item.type === 'video') && (
        <ContextMenuItem
          icon={<ImageIcon className="w-3 h-3 text-emerald-400" />}
          label={t('media_pool.set_as_background', 'Set as Slide Background')}
          onClick={() => {
            onSetAsSlideBackground(item);
            onClose();
          }}
        />
      )}
      <div className="my-1 border-t border-white/5" />
      {item.binId && (
        <ContextMenuItem
          icon={<FolderOpen className="w-3 h-3 text-amber-500/80" />}
          label={t('media_pool.move_to_root', 'Move to Root')}
          onClick={onMoveToRoot}
        />
      )}
      {bins.filter(b => b.id !== item.binId).map(bin => (
        <ContextMenuItem
          key={bin.id}
          icon={<FolderOpen className="w-3 h-3 text-amber-500/80" />}
          label={t('media_pool.move_to_bin', 'Move to {{name}}', { name: bin.name })}
          onClick={() => onMoveToBin(bin)}
        />
      ))}
      <div className="my-1 border-t border-white/5" />
      <ContextMenuItem
        icon={<Trash2 className="w-3 h-3" />}
        label={t('media_pool.delete', 'Delete')}
        danger
        onClick={onDelete}
      />
    </>
  );
};
