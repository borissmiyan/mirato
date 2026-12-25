// @harness-ignore: touch-target (desktop-only compact toolbar/panel control)
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Edit2, Trash2 } from 'lucide-react';
import { db } from '@/core/db';
import { IMediaItem, IMediaBin, MediaColorTag } from '@/core/types';
import { useModalStore, ModalType } from '@/core/store/modalStore';
import { useShallow } from 'zustand/react/shallow';
import ContextMenu, { ContextMenuItem } from '@/shared/ui/ContextMenu';
import { MediaPersistenceService } from '../../services/MediaPersistenceService';
import { ipcService } from '@/core/services/ipcService';
import { toast } from '@/core/utils/toast';
import { MediaRelinkService } from '../../services/MediaRelinkService';
import { usePresentationStore } from '../../store/presentationStore';
import { createSlideFromMediaItem, createBackgroundLayerFromMedia } from '../../utils/mediaSlideUtils';
import {
  TAG_COLORS,
  MediaColorTagRow,
  MultipleMediaMenuItems,
  SingleMediaMenuItems,
} from './MediaPoolContextMenuItems';

export { TAG_COLORS };

export interface IMediaContextMenu { x: number; y: number; kind: 'item'; item: IMediaItem; }
export interface IBinContextMenu { x: number; y: number; kind: 'bin'; bin: IMediaBin; }
export type ContextMenuState = IMediaContextMenu | IBinContextMenu | null;

interface MediaPoolContextMenuProps {
  contextMenu: ContextMenuState;
  onClose: () => void;
  selectedIds: Set<string>;
  handleBulkDelete: () => void;
  activeBinId: string | null;
  setActiveBinId: (id: string | null) => void;
  bins?: IMediaBin[];
  mediaItems?: IMediaItem[];
  onClearSelection?: () => void;
  onQuickLook?: (item: IMediaItem) => void;
}

export const MediaPoolContextMenu: React.FC<MediaPoolContextMenuProps> = ({
  contextMenu,
  onClose,
  selectedIds,
  handleBulkDelete,
  activeBinId,
  setActiveBinId,
  bins = [],
  mediaItems = [],
  onClearSelection,
  onQuickLook
}) => {
  const { t } = useTranslation();
  const { openModal } = useModalStore(useShallow(s => ({ openModal: s.openModal })));
  const activeServiceId = usePresentationStore(s => s.activeServiceId);
  const activePresentationId = usePresentationStore(s => s.activePresentationId);
  const activePresentation = usePresentationStore(s => s.activePresentation);
  const previewSlideId = usePresentationStore(s => s.previewSlideId);
  const updateSlideBackground = usePresentationStore(s => s.updateSlideBackground);
  const createPresentation = usePresentationStore(s => s.createPresentation);
  const updatePresentationSlides = usePresentationStore(s => s.updatePresentationSlides);
  const setActivePresentation = usePresentationStore(s => s.setActivePresentation);

  const handleRelink = async (item: IMediaItem) => {
    await MediaRelinkService.relinkSingleItem(item);
  };

  const handleRevealInFolder = async (item: IMediaItem) => {
    if (ipcService.isElectron() && item.path) {
      const success = await ipcService.showItemInFolder(item.path);
      if (!success) {
        toast.error(t('media_pool.reveal_failed', 'File not found on disk'));
      }
    }
  };

  const isMultiple = Boolean(
    selectedIds.size > 1 &&
    contextMenu &&
    contextMenu.kind === 'item' &&
    selectedIds.has(contextMenu.item.id)
  );

  const targetItems = React.useMemo(() => {
    if (!contextMenu || contextMenu.kind !== 'item') return [];
    if (isMultiple && mediaItems.length > 0) {
      return mediaItems.filter(i => selectedIds.has(i.id));
    }
    return [contextMenu.item];
  }, [contextMenu, isMultiple, mediaItems, selectedIds]);

  const handleCreatePresentation = (items: IMediaItem[]) => {
    if (items.length === 0) return;
    const defaultTitle = items.length === 1
      ? items[0].name.replace(/\.[^/.]+$/, '')
      : `${t('presentation', 'Presentation')} (${new Date().toLocaleDateString()})`;

    openModal(ModalType.PROMPT, {
      title: items.length > 1
        ? t('media_pool.create_presentation_multiple', 'Create Presentation from Media ({{count}})', { count: items.length })
        : t('media_pool.create_presentation', 'Create Presentation from Media'),
      defaultValue: defaultTitle,
      onSelection: async (name: string | null) => {
        if (!name) return;
        try {
          const targetServiceId = activeServiceId || activePresentation?.serviceId || undefined;
          const presId = await createPresentation(name, { serviceId: targetServiceId });
          const slides = items.map((item, idx) => createSlideFromMediaItem(item, idx));
          await updatePresentationSlides(presId, slides);
          await setActivePresentation(presId);
          toast.success(t('media_pool.presentation_created', 'Presentation "{{name}}" created', { name }));
        } catch (err) {
          console.error('[MediaPoolContextMenu] Failed to create presentation:', err);
          toast.error(t('error_create_presentation', 'Failed to create presentation'));
        }
      }
    });
  };

  const handleAddToActivePresentation = async (items: IMediaItem[]) => {
    if (items.length === 0 || !activePresentationId || !activePresentation) return;
    try {
      const currentSlides = activePresentation.slides || [];
      const newSlides = items.map((item, idx) => createSlideFromMediaItem(item, currentSlides.length + idx));
      await updatePresentationSlides(activePresentationId, [...currentSlides, ...newSlides]);
    } catch (err) {
      console.error('[MediaPoolContextMenu] Failed to add slides:', err);
      toast.error(t('error_add_slide_failed', 'Failed to add slides'));
    }
  };

  const handleMoveToRoot = async () => {
    const targetIds = targetItems.map(i => i.id);
    await db.mediaPool.where('id').anyOf(targetIds).modify({ binId: undefined });
    toast.success(t('media_pool.moved_to_root', 'Moved to root'));
    onClose();
  };

  const handleMoveToBin = async (bin: IMediaBin) => {
    const targetIds = targetItems.map(i => i.id);
    await db.mediaPool.where('id').anyOf(targetIds).modify({ binId: bin.id });
    toast.success(t('media_pool.moved_to_bin', 'Moved to {{name}}', { name: bin.name }));
    onClose();
  };

  const handleSetAsSlideBackground = async (item: IMediaItem) => {
    if (!previewSlideId) return;
    try {
      const layer = createBackgroundLayerFromMedia(item);
      await updateSlideBackground(previewSlideId, [layer]);
      toast.success(t('media_pool.background_set', 'Set as slide background'));
    } catch (err) {
      console.error('[MediaPoolContextMenu] Failed to set background:', err);
      toast.error(t('error_update_background', 'Failed to update background'));
    }
  };

  const handleSetColorTag = async (colorTag?: MediaColorTag) => {
    const targetIds = targetItems.map(i => i.id);
    await db.mediaPool.where('id').anyOf(targetIds).modify({ colorTag });
  };

  const handleRenameItem = (item: IMediaItem) => {
    openModal(ModalType.PROMPT, {
      title: t('media_pool.rename', 'Rename Asset'),
      defaultValue: item.name,
      onSelection: (name: string | null) => {
        if (name) db.mediaPool.update(item.id, { name });
      }
    });
  };

  const handleDelete = () => {
    if (isMultiple) {
      handleBulkDelete();
    } else if (contextMenu?.kind === 'item') {
      openModal(ModalType.CONFIRM, {
        title: t('media_pool.delete', 'Delete Asset'),
        message: t('media_pool.confirm_delete', 'Delete this asset?'),
        onSelection: (confirmed: boolean) => {
          if (confirmed) MediaPersistenceService.deleteMedia(contextMenu.item.id);
        }
      });
    }
    onClose();
  };

  if (!contextMenu) return null;

  return (
    <ContextMenu x={contextMenu.x} y={contextMenu.y} onClose={onClose}>
      {contextMenu.kind === 'item' && (
        <>
          <MediaColorTagRow
            targetItems={targetItems}
            onSetColorTag={handleSetColorTag}
            onClose={onClose}
          />
          {isMultiple ? (
            <MultipleMediaMenuItems
              targetItems={targetItems}
              activePresentationId={activePresentationId}
              bins={bins}
              onCreatePresentation={handleCreatePresentation}
              onAddToActivePresentation={handleAddToActivePresentation}
              onMoveToRoot={handleMoveToRoot}
              onMoveToBin={handleMoveToBin}
              onClearSelection={onClearSelection}
              onDelete={handleDelete}
              onClose={onClose}
            />
          ) : (
            <SingleMediaMenuItems
              item={contextMenu.item}
              activePresentationId={activePresentationId}
              previewSlideId={previewSlideId}
              bins={bins}
              onQuickLook={onQuickLook}
              onRevealInFolder={handleRevealInFolder}
              onRelink={handleRelink}
              onRename={handleRenameItem}
              onCreatePresentation={handleCreatePresentation}
              onAddToActivePresentation={handleAddToActivePresentation}
              onSetAsSlideBackground={handleSetAsSlideBackground}
              onMoveToRoot={handleMoveToRoot}
              onMoveToBin={handleMoveToBin}
              onDelete={handleDelete}
              onClose={onClose}
            />
          )}
        </>
      )}
      {contextMenu.kind === 'bin' && (
        <>
          <ContextMenuItem
            icon={<Edit2 className="w-3 h-3" />}
            label={t('media_pool.rename_bin', 'Rename Bin')}
            onClick={() => {
              openModal(ModalType.PROMPT, {
                title: t('media_pool.rename_bin', 'Rename Bin'),
                defaultValue: contextMenu.bin.name,
                onSelection: (name: string | null) => {
                  if (name) db.mediaBins.update(contextMenu.bin.id, { name });
                }
              });
              onClose();
            }}
          />
          <ContextMenuItem
            icon={<Trash2 className="w-3 h-3" />}
            label={t('media_pool.delete_bin', 'Delete Bin')}
            danger
            onClick={() => {
              openModal(ModalType.CONFIRM, {
                title: t('media_pool.delete_bin', 'Delete Bin'),
                message: t('media_pool.confirm_delete_bin', 'Delete this bin and move items to root?'),
                onSelection: async (confirmed: boolean) => {
                  if (confirmed) {
                    await db.mediaPool.where('binId').equals(contextMenu.bin.id).modify({ binId: undefined });
                    await db.mediaBins.delete(contextMenu.bin.id);
                    if (activeBinId === contextMenu.bin.id) setActiveBinId(null);
                  }
                }
              });
              onClose();
            }}
          />
        </>
      )}
    </ContextMenu>
  );
};
