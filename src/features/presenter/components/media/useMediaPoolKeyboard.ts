import { useEffect } from 'react';
import { IMediaItem } from '@/core/types';

interface UseMediaPoolKeyboardParams {
    isMouseOverPool: boolean;
    quickLookItem: IMediaItem | null;
    hoveredItemId: string | null;
    selectedIds: Set<string>;
    visibleItems: IMediaItem[];
    setSelectedIds: (ids: Set<string>) => void;
    setQuickLookItem: (item: IMediaItem | null) => void;
}

/**
 * Handles Media Pool keyboard shortcuts: Cmd/Ctrl+A (select all),
 * Enter (open Quick Look on selected item), and Shift+Space (toggle Quick Look).
 */
export function useMediaPoolKeyboard({
    isMouseOverPool,
    quickLookItem,
    hoveredItemId,
    selectedIds,
    visibleItems,
    setSelectedIds,
    setQuickLookItem,
}: UseMediaPoolKeyboardParams): void {
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (quickLookItem && e.shiftKey && (e.key === ' ' || e.code === 'Space')) {
                e.preventDefault();
                e.stopPropagation();
                setQuickLookItem(null);
                return;
            }

            if (!isMouseOverPool) return;

            if ((e.metaKey || e.ctrlKey) && (e.key === 'a' || e.key === 'A')) {
                const activeEl = document.activeElement;
                if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')) {
                    return;
                }
                e.preventDefault();
                e.stopPropagation();
                setSelectedIds(new Set(visibleItems.map(i => i.id)));
                return;
            }

            if (e.key === 'Enter') {
                const activeEl = document.activeElement;
                if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')) {
                    return;
                }
                if (selectedIds.size > 0 && !quickLookItem) {
                    const firstSelectedId = Array.from(selectedIds)[0];
                    const target = visibleItems.find(i => i.id === firstSelectedId);
                    if (target) {
                        e.preventDefault();
                        setQuickLookItem(target);
                    }
                }
                return;
            }

            if (e.shiftKey && (e.key === ' ' || e.code === 'Space')) {
                e.preventDefault();
                e.stopPropagation();

                let targetItem: IMediaItem | undefined;
                if (hoveredItemId) {
                    targetItem = visibleItems.find(i => i.id === hoveredItemId);
                }
                if (!targetItem && selectedIds.size > 0) {
                    const firstSelectedId = Array.from(selectedIds)[0];
                    targetItem = visibleItems.find(i => i.id === firstSelectedId);
                }
                if (!targetItem && visibleItems.length > 0) {
                    targetItem = visibleItems[0];
                }

                if (targetItem) {
                    setQuickLookItem(targetItem);
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown, true);
        return () => window.removeEventListener('keydown', handleKeyDown, true);
    }, [isMouseOverPool, quickLookItem, hoveredItemId, selectedIds, visibleItems, setSelectedIds, setQuickLookItem]);
}
