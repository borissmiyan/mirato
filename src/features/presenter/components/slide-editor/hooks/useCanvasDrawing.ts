import React, { useRef, useState, useCallback } from 'react';
import { ICanvasItem, ShapeType } from '@/core/types';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { calculateShapeDragBounds, calculateLineDrag } from '../utils/canvasDrawingMath';
import {
  PenDragState,
  DrawingStartState,
  placePenPoint,
  updatePenHandleDrag,
  commitDrawnItem,
} from '../utils/canvasDrawingActions';

interface UseCanvasDrawingProps {
  slideId: string;
  canvasTool: string;
  setCanvasTool: (tool: string) => void;
  getContainerRect: () => { left: number; top: number; width: number; height: number } | DOMRect;
  setSelectedIds: (ids: string[]) => void;
  vectorEditingId: string | null;
  setVectorEditingId: (id: string | null) => void;
  resolvedItems: ICanvasItem[];
}

export interface DrawingPreview {
  type: 'shape' | 'line';
  shapeType?: ShapeType;
  left?: number;
  top?: number;
  width?: number;
  height?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
}

export function useCanvasDrawing({
  slideId,
  canvasTool,
  setCanvasTool,
  getContainerRect,
  setSelectedIds,
  vectorEditingId,
  setVectorEditingId,
  resolvedItems,
}: UseCanvasDrawingProps) {
  const [drawingPreview, setDrawingPreview] = useState<DrawingPreview | null>(null);
  const drawingStartRef = useRef<DrawingStartState | null>(null);
  const penDragRef = useRef<PenDragState | null>(null);

  const isDrawingTool = canvasTool === 'line' || canvasTool === 'stroke' || canvasTool.startsWith('shape:') || canvasTool === 'shape' || canvasTool === 'pen';

  const handleDrawingPointerDown = useCallback((e: React.PointerEvent) => {
    if (!isDrawingTool) return false;

    const rect = getContainerRect();
    const pctX = ((e.clientX - rect.left) / rect.width) * 100;
    const pctY = ((e.clientY - rect.top) / rect.height) * 100;

    if (canvasTool === 'pen') {
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      penDragRef.current = placePenPoint({
        slideId, pctX, pctY, vectorEditingId, resolvedItems,
        setSelectedIds, setVectorEditingId, setCanvasTool,
      });
      return true;
    }

    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    drawingStartRef.current = { clientX: e.clientX, clientY: e.clientY, pctX, pctY };
    return true;
  }, [isDrawingTool, canvasTool, getContainerRect, vectorEditingId, resolvedItems, slideId, setSelectedIds, setVectorEditingId, setCanvasTool]);

  const handleDrawingPointerMove = useCallback((e: React.PointerEvent) => {
    const rect = getContainerRect();
    const currPctX = ((e.clientX - rect.left) / rect.width) * 100;
    const currPctY = ((e.clientY - rect.top) / rect.height) * 100;

    if (penDragRef.current) {
      updatePenHandleDrag(slideId, penDragRef.current, currPctX, currPctY, resolvedItems);
      return;
    }

    if (!drawingStartRef.current) return;
    const start = drawingStartRef.current;

    if (canvasTool === 'line' || canvasTool === 'stroke') {
      const lineRes = calculateLineDrag(start, currPctX, currPctY, rect, e.shiftKey);
      setDrawingPreview({ type: 'line', x1: lineRes.x1, y1: lineRes.y1, x2: lineRes.x2, y2: lineRes.y2 });
    } else {
      const shapeType: ShapeType = canvasTool.startsWith('shape:')
        ? (canvasTool.replace('shape:', '') as ShapeType)
        : 'rect';
      const bounds = calculateShapeDragBounds(start, currPctX, currPctY, rect, e.altKey, e.shiftKey);
      setDrawingPreview({ type: 'shape', shapeType, left: bounds.left, top: bounds.top, width: bounds.width, height: bounds.height });
    }
  }, [canvasTool, getContainerRect, resolvedItems, slideId]);

  const handleDrawingPointerUp = useCallback((e: React.PointerEvent) => {
    if (penDragRef.current) {
      (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
      penDragRef.current = null;
      usePresentationStore.getState().takeSnapshot(slideId).catch(console.error);
      return;
    }

    if (!drawingStartRef.current) return;
    const start = drawingStartRef.current;
    drawingStartRef.current = null;
    (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
    setDrawingPreview(null);

    const rect = getContainerRect();
    const currPctX = ((e.clientX - rect.left) / rect.width) * 100;
    const currPctY = ((e.clientY - rect.top) / rect.height) * 100;

    commitDrawnItem({
      slideId, canvasTool, start,
      clientX: e.clientX, clientY: e.clientY,
      currPctX, currPctY, rect,
      altKey: e.altKey, shiftKey: e.shiftKey,
      setSelectedIds, setCanvasTool,
    });
  }, [canvasTool, getContainerRect, slideId, setSelectedIds, setCanvasTool]);

  return {
    isDrawingTool,
    drawingPreview,
    handleDrawingPointerDown,
    handleDrawingPointerMove,
    handleDrawingPointerUp,
  };
}
