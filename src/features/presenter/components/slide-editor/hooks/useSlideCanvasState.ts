import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db';
import { useAtom, useAtomValue } from 'jotai';
import {
    slideEditorDragActiveAtom,
    slideEditorPendingUpdateAtom,
    CanvasTool,
} from '@/core/store/uiAtoms';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { ICanvasItem, ICanvasSlide } from '@/core/types';
import { detectEqualSpacing } from '@/core/utils/canvasEqualSpacing';
import { calculateAutoFit } from '@/core/utils/canvasAutoFit';
import { groupAsBooleanOperation, IBooleanOperation } from '@/core/utils/canvasBooleanGroups';
import { tidyUpItems } from '@/core/utils/tidyUpUtils';
import { isEqual } from '@/core/utils/isEqual';

interface UseSlideCanvasStateProps {
    slideId: string;
    canvasItems: ICanvasItem[];
    selectedIds: string[];
    setSelectedIds: (ids: string[]) => void;
    setEditingId: (id: string | null) => void;
    setVectorEditingId: (id: string | null) => void;
    setToolAt: (tool: CanvasTool) => void;
    getContainerRect: () => DOMRect | { left: number; top: number; width: number; height: number };
}

export function useSlideCanvasState({
    slideId,
    canvasItems,
    selectedIds,
    setSelectedIds,
    setEditingId,
    setVectorEditingId,
    setToolAt,
    getContainerRect,
}: UseSlideCanvasStateProps) {
    const storeCanvasItems = usePresentationStore(
        useCallback(s => {
            const pres = s.selectedPresentation || s.activePresentation;
            const slide = pres?.slides?.find(it => it.id === slideId);
            return slide?.type === 'normal' ? (slide as ICanvasSlide).content?.canvasItems : undefined;
        }, [slideId])
    );

    const resolvedItems = storeCanvasItems !== undefined ? storeCanvasItems : canvasItems;
    const [localItems, setLocalItems] = useState<ICanvasItem[]>(resolvedItems);
    const dragActive = useAtomValue(slideEditorDragActiveAtom);
    const [pendingUpdate, setPendingUpdate] = useAtom(slideEditorPendingUpdateAtom);

    useEffect(() => {
        if (isEqual(localItems, resolvedItems)) return;
        if (resolvedItems.length !== localItems.length) {
            setLocalItems(resolvedItems);
            setPendingUpdate(false);
            return;
        }
        if (!dragActive && !pendingUpdate) {
            setLocalItems(resolvedItems);
        } else if (pendingUpdate) {
            const timer = setTimeout(() => setPendingUpdate(false), 150);
            return () => clearTimeout(timer);
        }
    }, [resolvedItems, dragActive, pendingUpdate, setPendingUpdate, localItems]);

    const equalSpacingMatches = useMemo(() => {
        if (!dragActive || selectedIds.length !== 1) return [];
        const dragged = resolvedItems.find(i => i.id === selectedIds[0]);
        if (!dragged) return [];
        const others = resolvedItems.filter(i => i.id !== dragged.id && i.visible !== false);
        return detectEqualSpacing(dragged, others);
    }, [dragActive, selectedIds, resolvedItems]);

    const handleDoubleClick = useCallback((e: React.MouseEvent, item: ICanvasItem) => {
        if (item.locked) return;
        if (selectedIds.length > 1 && item.groupId) {
            e.stopPropagation();
            setSelectedIds([item.id]);
            return;
        }
        if (item.type === 'text') {
            e.stopPropagation();
            setEditingId(item.id);
            setSelectedIds([item.id]);
            setToolAt('text');
            return;
        }
        if (item.type === 'shape' || item.type === 'stroke' || item.type === 'path') {
            e.stopPropagation();
            setVectorEditingId(item.id);
            setSelectedIds([item.id]);
        }
    }, [selectedIds, setEditingId, setVectorEditingId, setSelectedIds, setToolAt]);

    const handleHandleDoubleClick = useCallback((pos: string, item: ICanvasItem) => {
        const el = document.getElementById(`item-${item.id}`);
        const rect = getContainerRect();
        const updates = calculateAutoFit(pos, item, el?.scrollWidth || 0, el?.scrollHeight || 0, rect.width, rect.height);
        if (updates) {
            usePresentationStore.getState().updateCanvasItem(slideId, item.id, updates);
        }
    }, [slideId, getContainerRect]);

    const handleTextUpdate = useCallback((itemId: string, newContent: string) => {
        const currentText = resolvedItems.find(i => i.id === itemId)?.text;
        if (!currentText) return;
        usePresentationStore.getState().updateCanvasItem(slideId, itemId, {
            text: { ...currentText, content: newContent }
        });
    }, [slideId, resolvedItems]);

    const handleTextSave = useCallback(() => setEditingId(null), [setEditingId]);
    const handleCancel = useCallback(() => { setEditingId(null); setToolAt('select'); }, [setEditingId, setToolAt]);

    const renderItems = (dragActive || pendingUpdate) ? localItems : resolvedItems;

    const handleBooleanOp = useCallback((op: IBooleanOperation) => {
        if (selectedIds.length < 2) return;
        const updated = groupAsBooleanOperation(renderItems, selectedIds, op);
        usePresentationStore.getState().updateCanvasItemsOrder(slideId, updated).catch(console.error);
    }, [selectedIds, renderItems, slideId]);

    const handleTidyUp = useCallback(() => {
        const selected = renderItems.filter(i => selectedIds.includes(i.id));
        if (selected.length < 2) return;
        const tidied = tidyUpItems(selected);
        const updates = tidied.map(item => ({ id: item.id, updates: { x: item.x, y: item.y } }));
        if (updates.length > 0) {
            usePresentationStore.getState().updateCanvasItems(slideId, updates).catch(console.error);
        }
    }, [selectedIds, renderItems, slideId]);

    const canvasPres = usePresentationStore(s => s.selectedPresentation || s.activePresentation);
    const hasHymnalId = Boolean(canvasPres?.hymnalId || canvasPres?.metadata?.isHymnLibraryItem);
    const canvasHymnal = useLiveQuery(
        () => (canvasPres?.hymnalId ? db.hymnals.get(canvasPres.hymnalId) : undefined),
        [canvasPres?.hymnalId]
    );
    const isHymn = hasHymnalId && canvasHymnal?.isBuiltIn !== false;

    return {
        resolvedItems,
        localItems,
        setLocalItems,
        renderItems,
        dragActive,
        equalSpacingMatches,
        isHymn,
        handleDoubleClick,
        handleHandleDoubleClick,
        handleTextUpdate,
        handleTextSave,
        handleCancel,
        handleBooleanOp,
        handleTidyUp,
    };
}
