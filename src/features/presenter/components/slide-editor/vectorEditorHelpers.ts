import { ICanvasItem, ICanvasSlide, IVectorNode } from '@/core/types';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { getMirroredHandle, splitBezierSegment } from './renderers/vectorGeometry';
import { normalizePathItemBounds } from './utils/createPathItem';

export type VectorDragTarget =
  | { type: 'node'; nodeId: string }
  | { type: 'handleOut'; nodeId: string }
  | { type: 'handleIn'; nodeId: string };

export interface VectorHoverSplit {
  segmentIndex: number;
  t: number;
  point: { x: number; y: number };
}

export function commitNormalizedVectorPath(slideId: string, itemId: string, fallbackItem?: ICanvasItem) {
  const pres = usePresentationStore.getState().selectedPresentation || usePresentationStore.getState().activePresentation;
  const slide = pres?.slides?.find((s) => s.id === slideId);
  const currentItem = (slide?.type === 'normal' ? (slide as ICanvasSlide).content?.canvasItems : undefined)
    ?.find((i) => i.id === itemId) || fallbackItem;

  if (!currentItem) return;
  const normalized = normalizePathItemBounds(currentItem);
  if (Object.keys(normalized).length > 0) {
    usePresentationStore.getState().updateCanvasItem(slideId, currentItem.id, normalized);
    usePresentationStore.getState().takeSnapshot(slideId).catch(console.error);
  }
}

export function applyVectorNodeDrag(
  nodes: IVectorNode[],
  initial: IVectorNode,
  target: VectorDragTarget,
  dxPct: number,
  dyPct: number,
  isAlt: boolean
): IVectorNode[] {
  return nodes.map((n) => {
    if (n.id !== initial.id) return n;

    if (target.type === 'node') {
      const newX = Math.round((initial.x + dxPct) * 10) / 10;
      const newY = Math.round((initial.y + dyPct) * 10) / 10;
      const shiftX = newX - initial.x;
      const shiftY = newY - initial.y;

      return {
        ...n,
        x: newX,
        y: newY,
        handleIn: initial.handleIn
          ? { x: initial.handleIn.x + shiftX, y: initial.handleIn.y + shiftY }
          : undefined,
        handleOut: initial.handleOut
          ? { x: initial.handleOut.x + shiftX, y: initial.handleOut.y + shiftY }
          : undefined,
      };
    }

    if (target.type === 'handleOut') {
      const initH = initial.handleOut || { x: initial.x, y: initial.y };
      const newOut = {
        x: Math.round((initH.x + dxPct) * 10) / 10,
        y: Math.round((initH.y + dyPct) * 10) / 10,
      };
      const newIn = !isAlt ? getMirroredHandle(n.x, n.y, newOut.x, newOut.y) : n.handleIn;
      return { ...n, handleOut: newOut, handleIn: newIn, isCorner: false };
    }

    if (target.type === 'handleIn') {
      const initH = initial.handleIn || { x: initial.x, y: initial.y };
      const newIn = {
        x: Math.round((initH.x + dxPct) * 10) / 10,
        y: Math.round((initH.y + dyPct) * 10) / 10,
      };
      const newOut = !isAlt ? getMirroredHandle(n.x, n.y, newIn.x, newIn.y) : n.handleOut;
      return { ...n, handleIn: newIn, handleOut: newOut, isCorner: false };
    }

    return n;
  });
}

export function toggleVectorNodeCorner(nodes: IVectorNode[], nodeId: string): IVectorNode[] {
  return nodes.map((n) => {
    if (n.id !== nodeId) return n;
    if (n.isCorner || (!n.handleIn && !n.handleOut)) {
      return {
        ...n,
        isCorner: false,
        handleIn: { x: n.x - 10, y: n.y },
        handleOut: { x: n.x + 10, y: n.y },
      };
    }
    return {
      ...n,
      isCorner: true,
      handleIn: undefined,
      handleOut: undefined,
    };
  });
}

export function insertVectorSplitNode(
  nodes: IVectorNode[],
  isClosedPath: boolean,
  split: VectorHoverSplit
): { nextNodes: IVectorNode[]; newNodeId: string } | null {
  const i = split.segmentIndex;
  const nextIdx = (i + 1) % nodes.length;
  const n1 = nodes[i];
  const n2 = nodes[nextIdx];
  if (!n1 || !n2) return null;

  const { updatedN1, newNode, updatedN2 } = splitBezierSegment(n1, n2, split.t);
  const nextNodes = [...nodes];
  nextNodes[i] = updatedN1;
  if (nextIdx === 0 && isClosedPath) {
    nextNodes[nextNodes.length - 1] = updatedN1;
    nextNodes[0] = updatedN2;
    nextNodes.push(newNode);
  } else {
    nextNodes[nextIdx] = updatedN2;
    nextNodes.splice(i + 1, 0, newNode);
  }
  return { nextNodes, newNodeId: newNode.id };
}

export function computeLocalVectorPoint(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  itemW: number,
  itemH: number,
  rotation: number
): { x: number; y: number } {
  const rad = (rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  const diffX = clientX - centerX;
  const diffY = clientY - centerY;
  const localX = diffX * cos + diffY * sin;
  const localY = -diffX * sin + diffY * cos;

  return {
    x: (localX / itemW + 0.5) * 100,
    y: (localY / itemH + 0.5) * 100,
  };
}
