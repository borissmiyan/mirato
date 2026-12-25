import { ICanvasItem, ShapeType } from '@/core/types';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { createCanvasItem } from '@/features/presenter/components/slide-properties/helpers';
import { normalizePathItemBounds } from './createPathItem';
import {
  calculateShapeDragBounds,
  calculateLineDrag,
  createInitialPenPathItem,
  configureShapeItemData,
} from './canvasDrawingMath';

export interface PenDragState {
  itemId: string;
  nodeId: string;
  startX: number;
  startY: number;
}

export interface DrawingStartState {
  clientX: number;
  clientY: number;
  pctX: number;
  pctY: number;
}

export function placePenPoint(params: {
  slideId: string;
  pctX: number;
  pctY: number;
  vectorEditingId: string | null;
  resolvedItems: ICanvasItem[];
  setSelectedIds: (ids: string[]) => void;
  setVectorEditingId: (id: string | null) => void;
  setCanvasTool: (tool: string) => void;
}): PenDragState | null {
  const { slideId, pctX, pctY, vectorEditingId, resolvedItems, setSelectedIds, setVectorEditingId, setCanvasTool } = params;
  const activePathItem = vectorEditingId
    ? resolvedItems.find((it) => it.id === vectorEditingId && it.type === 'path')
    : null;

  const newNodeId = crypto.randomUUID();

  if (!activePathItem) {
    const newPathItem = createInitialPenPathItem(newNodeId, pctX, pctY);
    usePresentationStore.getState().addCanvasItem(slideId, newPathItem);
    setSelectedIds([newPathItem.id]);
    setVectorEditingId(newPathItem.id);
    return { itemId: newPathItem.id, nodeId: newNodeId, startX: pctX, startY: pctY };
  }

  const existingNodes = activePathItem.path?.nodes || [];
  const firstNode = existingNodes[0];

  if (firstNode && Math.hypot(pctX - firstNode.x, pctY - firstNode.y) < 2.5) {
    const closedItem: ICanvasItem = {
      ...activePathItem,
      path: { nodes: existingNodes, isClosed: true },
    };
    const normalizedUpdates = normalizePathItemBounds(closedItem);
    usePresentationStore.getState().updateCanvasItem(slideId, activePathItem.id, {
      path: { nodes: existingNodes, isClosed: true },
      ...normalizedUpdates,
    });
    usePresentationStore.getState().takeSnapshot(slideId).catch(console.error);
    setCanvasTool('select');
    setVectorEditingId(null);
    return null;
  }

  const nextNodes = [
    ...existingNodes,
    { id: newNodeId, x: Math.round(pctX * 10) / 10, y: Math.round(pctY * 10) / 10, isCorner: true },
  ];
  usePresentationStore.getState().updateCanvasItem(slideId, activePathItem.id, {
    path: { nodes: nextNodes, isClosed: false },
  });
  return { itemId: activePathItem.id, nodeId: newNodeId, startX: pctX, startY: pctY };
}

export function updatePenHandleDrag(
  slideId: string,
  penDrag: PenDragState,
  currPctX: number,
  currPctY: number,
  resolvedItems: ICanvasItem[]
) {
  const { itemId, nodeId, startX, startY } = penDrag;
  const dx = currPctX - startX;
  const dy = currPctY - startY;
  if (Math.hypot(dx, dy) <= 0.4) return;

  const item = resolvedItems.find((it) => it.id === itemId);
  if (!item?.path?.nodes) return;

  const updatedNodes = item.path.nodes.map((n) => {
    if (n.id !== nodeId) return n;
    return {
      ...n,
      isCorner: false,
      handleOut: { x: Math.round((startX + dx) * 10) / 10, y: Math.round((startY + dy) * 10) / 10 },
      handleIn: { x: Math.round((startX - dx) * 10) / 10, y: Math.round((startY - dy) * 10) / 10 },
    };
  });
  usePresentationStore.getState().updateCanvasItem(slideId, itemId, {
    path: { ...item.path, nodes: updatedNodes },
  });
}

export function commitDrawnItem(params: {
  slideId: string;
  canvasTool: string;
  start: DrawingStartState;
  clientX: number;
  clientY: number;
  currPctX: number;
  currPctY: number;
  rect: { left: number; top: number; width: number; height: number } | DOMRect;
  altKey: boolean;
  shiftKey: boolean;
  setSelectedIds: (ids: string[]) => void;
  setCanvasTool: (tool: string) => void;
}) {
  const { slideId, canvasTool, start, clientX, clientY, currPctX, currPctY, rect, altKey, shiftKey, setSelectedIds, setCanvasTool } = params;
  const distPx = Math.hypot(clientX - start.clientX, clientY - start.clientY);
  const isLine = canvasTool === 'line' || canvasTool === 'stroke';

  if (isLine) {
    const item = createCanvasItem('stroke');
    if (distPx < 5) {
      item.x = Math.max(10, Math.min(90, start.pctX));
      item.y = Math.max(5, Math.min(95, start.pctY));
      item.width = 20;
      item.rotation = 0;
    } else {
      const lineRes = calculateLineDrag(start, currPctX, currPctY, rect, shiftKey);
      item.x = lineRes.x;
      item.y = lineRes.y;
      item.width = lineRes.width;
      item.rotation = lineRes.rotation;
    }
    usePresentationStore.getState().addCanvasItem(slideId, item);
    setSelectedIds([item.id]);
    setCanvasTool('select');
    usePresentationStore.getState().takeSnapshot(slideId).catch(console.error);
    return;
  }

  const shapeType: ShapeType = canvasTool.startsWith('shape:')
    ? (canvasTool.replace('shape:', '') as ShapeType)
    : 'rect';
  const item = createCanvasItem('shape');
  configureShapeItemData(item, shapeType);

  if (distPx < 5) {
    item.width = 20;
    item.height = 20;
    item.x = Math.max(10, Math.min(90, start.pctX));
    item.y = Math.max(10, Math.min(90, start.pctY));
  } else {
    const bounds = calculateShapeDragBounds(start, currPctX, currPctY, rect, altKey, shiftKey);
    item.width = bounds.width;
    item.height = bounds.height;
    item.x = bounds.x;
    item.y = bounds.y;
  }

  usePresentationStore.getState().addCanvasItem(slideId, item);
  setSelectedIds([item.id]);
  setCanvasTool('select');
  usePresentationStore.getState().takeSnapshot(slideId).catch(console.error);
}
