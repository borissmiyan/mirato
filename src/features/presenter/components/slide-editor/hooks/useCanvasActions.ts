import { useCallback } from 'react';
import { useAtom } from 'jotai';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { ICanvasItem, ICustomGuide } from '@/core/types';
import {
    showCanvasRulersAtom,
    canvasCustomGuidesAtom,
    canvasZoomAtom,
    canvasOffsetAtom,
    CanvasTool,
} from '@/core/store/uiAtoms';
import { calculateAlignment, calculateDistribution, flipCanvasItems, CanvasAlignMode } from '@/core/utils/canvasDistribution';
import { calculateZoomToSelection } from '@/app/hooks/canvasHotkeyHelpers';
import { useCanvasShortcuts } from './useCanvasShortcuts';
import { useCanvasLayerActions } from './useCanvasLayerActions';

interface UseCanvasActionsProps {
    slideId: string;
    resolvedItems: ICanvasItem[];
    selectedIds: string[];
    setSelectedIds: (ids: string[]) => void;
    editingId: string | null;
    setEditingId: (id: string | null) => void;
    setToolAt: (tool: CanvasTool) => void;
    canvasTool?: CanvasTool;
    vectorEditingId?: string | null;
    setVectorEditingId?: (id: string | null) => void;
}

export function useCanvasActions({
    slideId,
    resolvedItems,
    selectedIds,
    setSelectedIds,
    editingId,
    setEditingId,
    setToolAt,
    canvasTool,
    vectorEditingId,
    setVectorEditingId,
}: UseCanvasActionsProps) {
    const [showRulers, setShowRulers] = useAtom(showCanvasRulersAtom);
    const [customGuides, setCustomGuides] = useAtom(canvasCustomGuidesAtom);
    const [, setZoom] = useAtom(canvasZoomAtom);
    const [, setOffset] = useAtom(canvasOffsetAtom);

    const layerActions = useCanvasLayerActions({ slideId, resolvedItems, selectedIds, setSelectedIds });

    const handleFlipH = useCallback(() => {
        if (selectedIds.length === 0) return;
        const selectedItems = resolvedItems.filter(i => selectedIds.includes(i.id));
        usePresentationStore.getState().updateCanvasItems(slideId, flipCanvasItems(selectedItems, 'horizontal'));
    }, [selectedIds, resolvedItems, slideId]);

    const handleFlipV = useCallback(() => {
        if (selectedIds.length === 0) return;
        const selectedItems = resolvedItems.filter(i => selectedIds.includes(i.id));
        usePresentationStore.getState().updateCanvasItems(slideId, flipCanvasItems(selectedItems, 'vertical'));
    }, [selectedIds, resolvedItems, slideId]);

    const handleZoomToSelection = useCallback(() => {
        if (selectedIds.length === 0) return;
        const selectedItems = resolvedItems.filter(i => selectedIds.includes(i.id));
        const fit = calculateZoomToSelection(selectedItems);
        if (fit) {
            setZoom(fit.zoom);
            setOffset(fit.offset);
        }
    }, [selectedIds, resolvedItems, setZoom, setOffset]);

    const handleZoomFit = useCallback(() => {
        setZoom(1.0);
        setOffset({ x: 0, y: 0 });
    }, [setZoom, setOffset]);

    const handleAddGuide = useCallback((guide: ICustomGuide) => {
        setCustomGuides(prev => [...prev, guide]);
    }, [setCustomGuides]);

    const handleUpdateGuide = useCallback((id: string, positionPct: number) => {
        setCustomGuides(prev => prev.map(g => g.id === id ? { ...g, positionPct } : g));
    }, [setCustomGuides]);

    const handleRemoveGuide = useCallback((id: string) => {
        setCustomGuides(prev => prev.filter(g => g.id !== id));
    }, [setCustomGuides]);

    const { isAltHeld, isShiftHeld } = useCanvasShortcuts({
        slideId, resolvedItems, selectedIds, setSelectedIds, editingId, setEditingId,
        setToolAt, canvasTool, vectorEditingId, setVectorEditingId, setShowRulers,
        handleZoomFit, handleZoomToSelection, handleFlipH, handleFlipV,
        ...layerActions,
    });

    const handleAlign = useCallback((mode: CanvasAlignMode, isShift?: boolean) => {
        const relativeToCanvas = isShift ?? isShiftHeld;
        if ((!relativeToCanvas && selectedIds.length < 2) || selectedIds.length === 0) return;
        const selectedItems = resolvedItems.filter(i => selectedIds.includes(i.id));
        usePresentationStore.getState().updateCanvasItems(slideId, calculateAlignment(selectedItems, mode, relativeToCanvas));
    }, [selectedIds, resolvedItems, slideId, isShiftHeld]);

    const handleDistribute = useCallback((axis: 'horizontal' | 'vertical') => {
        if (selectedIds.length < 3) return;
        const selectedItems = resolvedItems.filter(i => selectedIds.includes(i.id));
        usePresentationStore.getState().updateCanvasItems(slideId, calculateDistribution(selectedItems, axis));
    }, [selectedIds, resolvedItems, slideId]);

    const contextMenuHandlers = {
        onDuplicate: layerActions.handleDuplicate,
        onCopyStyle: layerActions.handleCopyStyle,
        onPasteStyle: layerActions.handlePasteStyle,
        onGroup: layerActions.handleGroup,
        onUngroup: layerActions.handleUngroup,
        onToggleMask: layerActions.handleToggleMask,
        onBringForward: layerActions.handleBringForward,
        onBringToFront: layerActions.handleBringToFront,
        onSendBackward: layerActions.handleSendBackward,
        onSendToBack: layerActions.handleSendToBack,
        onToggleLock: layerActions.handleToggleLock,
        onToggleVisibility: layerActions.handleToggleVisibility,
        onFlipH: handleFlipH,
        onFlipV: handleFlipV,
        onDelete: layerActions.handleDelete,
    };

    return {
        ...layerActions,
        canPasteStyle: !!layerActions.copiedStyle,
        showRulers, setShowRulers, customGuides,
        handleAddGuide, handleUpdateGuide, handleRemoveGuide,
        isAltHeld, isShiftHeld, contextMenuHandlers,
        handleAlign, handleDistribute, handleFlipH, handleFlipV, handleZoomToSelection, handleZoomFit,
    };
}
