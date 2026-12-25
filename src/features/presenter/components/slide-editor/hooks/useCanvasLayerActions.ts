import { useCallback } from 'react';
import { useAtom } from 'jotai';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { ICanvasItem } from '@/core/types';
import { copiedCanvasStyleAtom } from '@/core/store/uiAtoms';
import {
    extractCanvasStyle,
    applyCanvasStyle,
    bringForward,
    bringToFront,
    sendBackward,
    sendToBack,
    groupCanvasItems,
    ungroupCanvasItems,
} from '@/core/utils/canvasLayers';
import { toggleCanvasMask } from '@/core/utils/canvasMasks';

interface UseCanvasLayerActionsProps {
    slideId: string;
    resolvedItems: ICanvasItem[];
    selectedIds: string[];
    setSelectedIds: (ids: string[]) => void;
}

export function useCanvasLayerActions({
    slideId,
    resolvedItems,
    selectedIds,
    setSelectedIds,
}: UseCanvasLayerActionsProps) {
    const [copiedStyle, setCopiedStyle] = useAtom(copiedCanvasStyleAtom);

    const handleDuplicate = useCallback(async () => {
        if (selectedIds.length === 0) return;
        const newIds = await usePresentationStore.getState().duplicateCanvasItems(slideId, selectedIds);
        if (newIds && newIds.length > 0) setSelectedIds(newIds);
    }, [slideId, selectedIds, setSelectedIds]);

    const handleCopyStyle = useCallback(() => {
        if (selectedIds.length === 0) return;
        const source = resolvedItems.find(i => i.id === selectedIds[0]);
        if (source) setCopiedStyle(extractCanvasStyle(source));
    }, [selectedIds, resolvedItems, setCopiedStyle]);

    const handlePasteStyle = useCallback(() => {
        if (!copiedStyle || selectedIds.length === 0) return;
        const updates = selectedIds
            .map(id => {
                const target = resolvedItems.find(i => i.id === id);
                return target ? { id, updates: applyCanvasStyle(target, copiedStyle) } : null;
            })
            .filter((u): u is NonNullable<typeof u> => u !== null);
        if (updates.length > 0) {
            usePresentationStore.getState().updateCanvasItems(slideId, updates);
        }
    }, [copiedStyle, selectedIds, slideId, resolvedItems]);

    const handleGroup = useCallback(() => {
        if (selectedIds.length < 2) return;
        const updated = groupCanvasItems(resolvedItems, selectedIds, crypto.randomUUID());
        usePresentationStore.getState().updateCanvasItemsOrder(slideId, updated);
    }, [selectedIds, slideId, resolvedItems]);

    const handleUngroup = useCallback(() => {
        if (selectedIds.length === 0) return;
        const updated = ungroupCanvasItems(resolvedItems, selectedIds);
        usePresentationStore.getState().updateCanvasItemsOrder(slideId, updated);
    }, [selectedIds, slideId, resolvedItems]);

    const handleToggleMask = useCallback(() => {
        if (selectedIds.length === 0) return;
        const updated = toggleCanvasMask(resolvedItems, selectedIds[0]);
        usePresentationStore.getState().updateCanvasItemsOrder(slideId, updated);
    }, [selectedIds, slideId, resolvedItems]);

    const updateOrder = useCallback((reorderFn: (items: ICanvasItem[], ids: string[]) => ICanvasItem[]) => {
        if (selectedIds.length === 0) return;
        const updated = reorderFn(resolvedItems, selectedIds);
        usePresentationStore.getState().updateCanvasItemsOrder(slideId, updated);
    }, [selectedIds, slideId, resolvedItems]);

    const handleBringForward = useCallback(() => updateOrder(bringForward), [updateOrder]);
    const handleBringToFront = useCallback(() => updateOrder(bringToFront), [updateOrder]);
    const handleSendBackward = useCallback(() => updateOrder(sendBackward), [updateOrder]);
    const handleSendToBack = useCallback(() => updateOrder(sendToBack), [updateOrder]);

    const handleToggleLock = useCallback(() => {
        if (selectedIds.length === 0) return;
        const anyLocked = selectedIds.some(id => resolvedItems.find(i => i.id === id)?.locked);
        usePresentationStore.getState().updateCanvasItems(slideId, selectedIds.map(id => ({ id, updates: { locked: !anyLocked } })));
    }, [selectedIds, slideId, resolvedItems]);

    const handleToggleVisibility = useCallback(() => {
        if (selectedIds.length === 0) return;
        const anyHidden = selectedIds.some(id => resolvedItems.find(i => i.id === id)?.visible === false);
        usePresentationStore.getState().updateCanvasItems(slideId, selectedIds.map(id => ({ id, updates: { visible: anyHidden } })));
    }, [selectedIds, slideId, resolvedItems]);

    const handleDelete = useCallback(() => {
        if (selectedIds.length === 0) return;
        usePresentationStore.getState().removeCanvasItem(slideId, selectedIds);
        setSelectedIds([]);
    }, [selectedIds, slideId, setSelectedIds]);

    return {
        copiedStyle,
        handleDuplicate,
        handleCopyStyle,
        handlePasteStyle,
        handleGroup,
        handleUngroup,
        handleToggleMask,
        handleBringForward,
        handleBringToFront,
        handleSendBackward,
        handleSendToBack,
        handleToggleLock,
        handleToggleVisibility,
        handleDelete,
    };
}
