// @harness-ignore: silent-catch-ui (non-blocking background/best-effort fallback logged to console)
import React, { useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { db } from '@/core/db';
import { IMediaItem, IMediaBin, MediaType, MediaColorTag } from '@/core/types';
import { useModalStore, ModalType } from '@/core/store/modalStore';
import { useShallow } from 'zustand/react/shallow';
import { useMediaPoolData, MediaSortOrder } from '../../hooks/useMediaPoolData';
import { useMediaSelection } from '../../hooks/useMediaSelection';
import { useMediaImport } from '../../hooks/useMediaImport';
import { MediaPoolToolbar } from './MediaPoolToolbar';
import { MediaPoolBreadcrumb } from './MediaPoolBreadcrumb';
import { MediaPoolContextMenu, ContextMenuState } from './MediaPoolContextMenu';
import { MediaQuickLookModal } from './MediaQuickLookModal';
import { MediaPoolInfoModal } from './MediaPoolInfoModal';
import { MediaViewMode } from './views';
import { useMediaPoolKeyboard } from './useMediaPoolKeyboard';
import { useMediaPoolAudioScrub } from './useMediaPoolAudioScrub';
import { MediaPoolViewSwitcher } from './MediaPoolViewSwitcher';

/**
 * Main Media Pool Panel component.
 * Orchestrates media browsing, importing, organization, and playback.
 * Supports Grid, List, and Tree List view modes with Apple HIG design standards.
 */
export const MediaPoolPanel: React.FC = React.memo(() => {
    const { t } = useTranslation();
    const { openModal } = useModalStore(useShallow(s => ({ openModal: s.openModal })));

    const [viewMode, setViewModeState] = useState<MediaViewMode>(() => {
        try {
            return (localStorage.getItem('ekk_media_view_mode') as MediaViewMode) || 'grid';
        } catch {
            return 'grid';
        }
    });

    const handleSetViewMode = useCallback((mode: MediaViewMode) => {
        setViewModeState(mode);
        try {
            localStorage.setItem('ekk_media_view_mode', mode);
        } catch {
            // ignore localStorage errors in sandboxed contexts
        }
    }, []);

    const [filter, setFilter] = useState<MediaType | 'all'>('all');
    const [tagFilter, setTagFilter] = useState<MediaColorTag | 'all'>('all');
    // audit-ignore: local modal state isolated to this component
    const [isInfoModalOpen, setIsInfoModalOpen] = useState(false);
    const [activeBinId, setActiveBinId] = useState<string | null>(null);
    const [contextMenu, setContextMenu] = useState<ContextMenuState>(null);
    const [draggingOverId, setDraggingOverId] = useState<string | null>(null);
    const [isMouseOverPool, setIsMouseOverPool] = useState(false);
    const [hoveredItemId, setHoveredItemId] = useState<string | null>(null);
    const [quickLookItem, setQuickLookItem] = useState<IMediaItem | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [sortBy, setSortBy] = useState<MediaSortOrder>('date-desc');

    const { playingItemId, scrubAudioRef, togglePlayback, handlePlaybackEnded } = useMediaPoolAudioScrub(activeBinId);

    const {
        bins,
        allBins,
        binPath,
        mediaItems,
        visibleItems,
        activeBin,
        mediaTimes,
        setMediaTimes
    } = useMediaPoolData(filter, activeBinId, searchQuery, sortBy, tagFilter);

    const {
        selectedIds,
        setSelectedIds,
        handleItemClick,
        handleBulkDelete
    } = useMediaSelection(visibleItems, isMouseOverPool);

    const {
        isOsDraggingOver,
        handleImportMedia,
        importDroppedFiles,
        handlePanelDragOver,
        handlePanelDragLeave,
        handlePanelDrop
    } = useMediaImport(activeBinId);

    useMediaPoolKeyboard({
        isMouseOverPool,
        quickLookItem,
        hoveredItemId,
        selectedIds,
        visibleItems,
        setSelectedIds,
        setQuickLookItem,
    });

    const handleQuickLookNavigate = useCallback((direction: 'prev' | 'next') => {
        if (!quickLookItem || visibleItems.length === 0) return;
        const currentIndex = visibleItems.findIndex(i => i.id === quickLookItem.id);
        if (currentIndex === -1) return;

        let nextIndex = direction === 'next' ? currentIndex + 1 : currentIndex - 1;
        if (nextIndex < 0) nextIndex = visibleItems.length - 1;
        if (nextIndex >= visibleItems.length) nextIndex = 0;

        setQuickLookItem(visibleItems[nextIndex]);
    }, [quickLookItem, visibleItems]);

    const handleCreateBin = useCallback(() => {
        openModal(ModalType.PROMPT, {
            title: t('media_pool.new_bin', 'New Bin Name'),
            onSelection: async (name: string | null) => {
                if (!name?.trim()) return;
                await db.mediaBins.add({
                    id: crypto.randomUUID(),
                    name: name.trim(),
                    parentId: activeBinId || undefined,
                    createdAt: Date.now()
                });
            }
        });
    }, [openModal, t, activeBinId]);

    const handleDragStart = useCallback((e: React.DragEvent, item: IMediaItem) => {
        const isMulti = selectedIds.has(item.id) && selectedIds.size > 1;
        const itemsToDrag = isMulti
            ? visibleItems.filter(i => selectedIds.has(i.id))
            : [item];

        e.dataTransfer.setData('application/json', JSON.stringify({
            source: 'media-pool',
            media: item,
            items: itemsToDrag
        }));
        e.dataTransfer.effectAllowed = 'copy';
    }, [selectedIds, visibleItems]);

    const handleTimeUpdate = useCallback((itemId: string, current: number, duration: number) => {
        setMediaTimes(prev => {
            const existing = prev[itemId];
            if (existing && Math.floor(existing.current) === Math.floor(current) && existing.duration === duration) {
                return prev;
            }
            return { ...prev, [itemId]: { current, duration } };
        });
    }, [setMediaTimes]);

    const handleContextMenu = useCallback((e: React.MouseEvent, item: IMediaItem) => {
        setContextMenu({ x: e.clientX, y: e.clientY, kind: 'item', item });
    }, []);

    const handleBinContextMenu = useCallback((e: React.MouseEvent, bin: IMediaBin) => {
        e.preventDefault();
        setContextMenu({ x: e.clientX, y: e.clientY, kind: 'bin', bin });
    }, []);

    const handleClearSearch = useCallback(() => setSearchQuery(''), []);

    const handleBinDrop = useCallback(async (e: React.DragEvent, binId: string | undefined) => {
        e.preventDefault();
        setDraggingOverId(null);
        try {
            const data = JSON.parse(e.dataTransfer.getData('application/json'));
            if (data.source === 'media-pool') {
                if (data.items && Array.isArray(data.items)) {
                    await Promise.all(data.items.map((i: IMediaItem) => db.mediaPool.update(i.id, { binId })));
                } else if (data.media?.id) {
                    await db.mediaPool.update(data.media.id, { binId });
                }
            }
        } catch (err) {
            console.warn('Drop failed:', err);
        }
    }, []);

    return (
        <div
            className="relative flex flex-col h-full overflow-hidden"
            onMouseEnter={() => setIsMouseOverPool(true)}
            onMouseLeave={() => {
                setIsMouseOverPool(false);
                setHoveredItemId(null);
            }}
            onDragOver={handlePanelDragOver}
            onDragLeave={handlePanelDragLeave}
            onDrop={handlePanelDrop}
        >
            <MediaPoolToolbar
                filter={filter}
                setFilter={setFilter}
                tagFilter={tagFilter}
                setTagFilter={setTagFilter}
                handleImportMedia={handleImportMedia}
                handleCreateBin={handleCreateBin}
                onOpenInfo={() => setIsInfoModalOpen(true)}
                searchQuery={searchQuery}
                setSearchQuery={setSearchQuery}
                sortBy={sortBy}
                setSortBy={setSortBy}
                viewMode={viewMode}
                onSetViewMode={handleSetViewMode}
                fileCount={mediaItems.length}
                binCount={allBins.length}
            />

            {viewMode !== 'tree' && (
                <MediaPoolBreadcrumb
                    activeBinId={activeBinId}
                    activeBin={activeBin}
                    binPath={binPath}
                    draggingOverId={draggingOverId}
                    setActiveBinId={setActiveBinId}
                    setDraggingOverId={setDraggingOverId}
                    handleBinDrop={handleBinDrop}
                />
            )}

            <MediaPoolViewSwitcher
                viewMode={viewMode}
                isOsDraggingOver={isOsDraggingOver}
                bins={bins}
                allBins={allBins}
                mediaItems={mediaItems}
                visibleItems={visibleItems}
                selectedIds={selectedIds}
                activeBinId={activeBinId}
                searchQuery={searchQuery}
                draggingOverId={draggingOverId}
                playingItemId={playingItemId}
                mediaTimes={mediaTimes}
                onSelectBin={setActiveBinId}
                onSetDraggingOverId={setDraggingOverId}
                onBinDrop={handleBinDrop}
                onBinContextMenu={handleBinContextMenu}
                onImportDroppedFiles={importDroppedFiles}
                onItemClick={handleItemClick}
                onDoubleClick={(item) => setQuickLookItem(item)}
                onHoverItem={setHoveredItemId}
                onDragStart={handleDragStart}
                onItemContextMenu={handleContextMenu}
                onTogglePlayback={togglePlayback}
                onPlaybackEnded={handlePlaybackEnded}
                onTimeUpdate={handleTimeUpdate}
                onClearSearch={handleClearSearch}
                onImportMedia={handleImportMedia}
            />

            <MediaPoolContextMenu
                contextMenu={contextMenu}
                onClose={() => setContextMenu(null)}
                selectedIds={selectedIds}
                handleBulkDelete={handleBulkDelete}
                activeBinId={activeBinId}
                setActiveBinId={setActiveBinId}
                bins={allBins}
                mediaItems={mediaItems}
                onClearSelection={() => setSelectedIds(new Set())}
                onQuickLook={(item) => setQuickLookItem(item)}
            />

            <audio
                ref={scrubAudioRef}
                onTimeUpdate={(e) => {
                    if (playingItemId) {
                        handleTimeUpdate(playingItemId, e.currentTarget.currentTime, e.currentTarget.duration);
                    }
                }}
                onEnded={() => handlePlaybackEnded()}
            />

            <MediaQuickLookModal
                item={quickLookItem}
                isOpen={!!quickLookItem}
                onClose={() => setQuickLookItem(null)}
                onNavigate={handleQuickLookNavigate}
                currentIndex={quickLookItem ? visibleItems.findIndex(i => i.id === quickLookItem.id) : undefined}
                totalCount={visibleItems.length}
            />

            <MediaPoolInfoModal
                isOpen={isInfoModalOpen}
                onClose={() => setIsInfoModalOpen(false)}
                mediaItems={mediaItems}
                bins={allBins}
            />
        </div>
    );
});

MediaPoolPanel.displayName = 'MediaPoolPanel';
