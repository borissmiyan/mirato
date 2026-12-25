import React from 'react';
import { useTranslation } from 'react-i18next';
import { Upload } from 'lucide-react';
import { IMediaItem, IMediaBin } from '@/core/types';
import { MediaPoolGridView, MediaPoolListView, MediaPoolTreeView, MediaViewMode } from './views';

interface MediaPoolViewSwitcherProps {
    viewMode: MediaViewMode;
    isOsDraggingOver: boolean;
    bins: IMediaBin[];
    allBins: IMediaBin[];
    mediaItems: IMediaItem[];
    visibleItems: IMediaItem[];
    selectedIds: Set<string>;
    activeBinId: string | null;
    searchQuery: string;
    draggingOverId: string | null;
    playingItemId: string | null;
    mediaTimes: Record<string, { current: number; duration: number }>;
    onSelectBin: (id: string | null) => void;
    onSetDraggingOverId: (id: string | null) => void;
    onBinDrop: (e: React.DragEvent, binId: string | undefined) => void;
    onBinContextMenu: (e: React.MouseEvent, bin: IMediaBin) => void;
    onImportDroppedFiles: (files: FileList | File[], binId?: string | null) => void;
    onItemClick: (id: string, e: React.MouseEvent) => void;
    onDoubleClick: (item: IMediaItem) => void;
    onHoverItem: (id: string | null) => void;
    onDragStart: (e: React.DragEvent, item: IMediaItem) => void;
    onItemContextMenu: (e: React.MouseEvent, item: IMediaItem) => void;
    onTogglePlayback: (e: React.MouseEvent, item: IMediaItem) => void;
    onPlaybackEnded: (itemId?: string) => void;
    onTimeUpdate: (itemId: string, current: number, duration: number) => void;
    onClearSearch: () => void;
    onImportMedia: () => void;
}

export const MediaPoolViewSwitcher: React.FC<MediaPoolViewSwitcherProps> = ({
    viewMode,
    isOsDraggingOver,
    bins,
    allBins,
    mediaItems,
    visibleItems,
    selectedIds,
    activeBinId,
    searchQuery,
    draggingOverId,
    playingItemId,
    mediaTimes,
    onSelectBin,
    onSetDraggingOverId,
    onBinDrop,
    onBinContextMenu,
    onImportDroppedFiles,
    onItemClick,
    onDoubleClick,
    onHoverItem,
    onDragStart,
    onItemContextMenu,
    onTogglePlayback,
    onPlaybackEnded,
    onTimeUpdate,
    onClearSearch,
    onImportMedia,
}) => {
    const { t } = useTranslation();

    return (
        <>
            {isOsDraggingOver && (
                <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-stone-950/85 backdrop-blur-md border-2 border-dashed border-accent/60 rounded-xl m-1 pointer-events-none animate-in fade-in duration-150">
                    <Upload className="w-10 h-10 text-accent animate-bounce mb-2" />
                    <p className="text-xs font-bold text-white tracking-wide">
                        {t('media_pool.drop_files', 'Drop files to import into media pool')}
                    </p>
                    <p className="text-[10px] text-stone-400 mt-1">
                        {t('media_pool.supported_formats', 'Images, Videos, Audio')}
                    </p>
                </div>
            )}

            {viewMode === 'grid' && (
                <MediaPoolGridView
                    bins={bins}
                    visibleItems={visibleItems}
                    selectedIds={selectedIds}
                    activeBinId={activeBinId}
                    searchQuery={searchQuery}
                    draggingOverId={draggingOverId}
                    playingItemId={playingItemId}
                    mediaTimes={mediaTimes}
                    onSelectBin={onSelectBin}
                    onSetDraggingOverId={onSetDraggingOverId}
                    onBinDrop={onBinDrop}
                    onBinContextMenu={onBinContextMenu}
                    onImportDroppedFiles={onImportDroppedFiles}
                    onItemClick={onItemClick}
                    onDoubleClick={onDoubleClick}
                    onHoverItem={onHoverItem}
                    onDragStart={onDragStart}
                    onItemContextMenu={onItemContextMenu}
                    onTogglePlayback={onTogglePlayback}
                    onPlaybackEnded={onPlaybackEnded}
                    onTimeUpdate={onTimeUpdate}
                    onClearSearch={onClearSearch}
                    onImportMedia={onImportMedia}
                />
            )}

            {viewMode === 'list' && (
                <MediaPoolListView
                    bins={bins}
                    visibleItems={visibleItems}
                    selectedIds={selectedIds}
                    activeBinId={activeBinId}
                    searchQuery={searchQuery}
                    draggingOverId={draggingOverId}
                    playingItemId={playingItemId}
                    mediaTimes={mediaTimes}
                    onSelectBin={onSelectBin}
                    onSetDraggingOverId={onSetDraggingOverId}
                    onBinDrop={onBinDrop}
                    onBinContextMenu={onBinContextMenu}
                    onImportDroppedFiles={onImportDroppedFiles}
                    onItemClick={onItemClick}
                    onDoubleClick={onDoubleClick}
                    onHoverItem={onHoverItem}
                    onDragStart={onDragStart}
                    onItemContextMenu={onItemContextMenu}
                    onTogglePlayback={onTogglePlayback}
                    onClearSearch={onClearSearch}
                    onImportMedia={onImportMedia}
                />
            )}

            {viewMode === 'tree' && (
                <MediaPoolTreeView
                    allBins={allBins}
                    mediaItems={mediaItems}
                    selectedIds={selectedIds}
                    playingItemId={playingItemId}
                    draggingOverId={draggingOverId}
                    mediaTimes={mediaTimes}
                    onSetDraggingOverId={onSetDraggingOverId}
                    onBinDrop={onBinDrop}
                    onBinContextMenu={onBinContextMenu}
                    onImportDroppedFiles={onImportDroppedFiles}
                    onItemClick={onItemClick}
                    onDoubleClick={onDoubleClick}
                    onDragStart={onDragStart}
                    onItemContextMenu={onItemContextMenu}
                    onTogglePlayback={onTogglePlayback}
                />
            )}
        </>
    );
};
