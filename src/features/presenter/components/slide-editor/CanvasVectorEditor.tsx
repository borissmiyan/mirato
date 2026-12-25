import React, { memo, useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Plus } from 'lucide-react';
import { ICanvasItem, IVectorNode } from '@/core/types';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { shapeItemToVectorNodes, findClosestSegmentInPath } from './renderers/vectorGeometry';
import {
  VectorDragTarget,
  VectorHoverSplit,
  commitNormalizedVectorPath,
  applyVectorNodeDrag,
  toggleVectorNodeCorner,
  insertVectorSplitNode,
  computeLocalVectorPoint,
} from './vectorEditorHelpers';

interface CanvasVectorEditorProps {
  item: ICanvasItem;
  slideId: string;
  canvasScale: number;
  onDone: () => void;
}

/**
 * Interactive Figma-Grade Vector Path Editor.
 * Displays editable anchor vertices, cubic Bezier handles, mirror symmetry,
 * and Alt-key handle break. Double click toggles sharp/smooth nodes.
 */
export const CanvasVectorEditor: React.FC<CanvasVectorEditorProps> = memo(({
  item,
  slideId,
  canvasScale,
  onDone,
}) => {
  const { t } = useTranslation();
  const safeScale = canvasScale > 0 ? canvasScale : 1;
  const counterScale = 1 / safeScale;

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [hoverSplit, setHoverSplit] = useState<VectorHoverSplit | null>(null);
  const dragRef = useRef<{
    target: VectorDragTarget;
    startX: number;
    startY: number;
    nodeInitial: IVectorNode;
    isAlt: boolean;
  } | null>(null);
  const rafRef = useRef<number | null>(null);

  const fallbackVector = useMemo(() => shapeItemToVectorNodes(item), [item]);
  const isAlreadyPath = item.type === 'path' && Boolean(item.path?.nodes && item.path.nodes.length > 0);
  const nodes = useMemo(() => {
    if (isAlreadyPath && item.path?.nodes) return item.path.nodes;
    return fallbackVector.nodes;
  }, [isAlreadyPath, item.path?.nodes, fallbackVector.nodes]);
  const isClosedPath = item.path?.isClosed ?? fallbackVector.isClosed;

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) || null;

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handleDone = useCallback(() => {
    commitNormalizedVectorPath(slideId, item.id, item);
    onDone();
  }, [slideId, item, onDone]);

  useEffect(() => {
    return () => {
      commitNormalizedVectorPath(slideId, item.id);
    };
  }, [slideId, item.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        e.stopImmediatePropagation();
        handleDone();
        return;
      }

      if ((e.key === 'Backspace' || e.key === 'Delete') && selectedNodeId) {
        if (nodes.length <= 2) return;
        e.preventDefault();
        const nextNodes = nodes.filter((n) => n.id !== selectedNodeId);
        usePresentationStore.getState().updateCanvasItem(slideId, item.id, {
          type: 'path',
          path: { nodes: nextNodes, isClosed: isClosedPath },
          shape: undefined,
        });
        usePresentationStore.getState().takeSnapshot(slideId).catch(console.error);
        setSelectedNodeId(null);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedNodeId, nodes, item.id, slideId, handleDone, isClosedPath]);

  const handlePointerDown = useCallback((
    e: React.PointerEvent,
    target: VectorDragTarget,
    node: IVectorNode
  ) => {
    e.preventDefault();
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);

    if (target.type === 'node') {
      setSelectedNodeId(node.id);
    }

    const itemEl = document.getElementById(`item-${item.id}`);
    const itemRect = itemEl ? itemEl.getBoundingClientRect() : null;
    const itemW = itemEl?.offsetWidth || itemRect?.width || 100;
    const itemH = itemEl?.offsetHeight || itemRect?.height || 100;
    const rad = ((item.rotation || 0) * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    dragRef.current = {
      target,
      startX: e.clientX,
      startY: e.clientY,
      nodeInitial: { ...node },
      isAlt: e.altKey,
    };

    const onPointerMove = (me: PointerEvent) => {
      if (!dragRef.current || !itemRect) return;

      const screenDx = me.clientX - dragRef.current.startX;
      const screenDy = me.clientY - dragRef.current.startY;
      const dxPct = ((screenDx * cos + screenDy * sin) / itemW) * 100;
      const dyPct = ((-screenDx * sin + screenDy * cos) / itemH) * 100;
      const initial = dragRef.current.nodeInitial;
      const isAlt = me.altKey || dragRef.current.isAlt;

      if (rafRef.current !== null) return;
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        if (!dragRef.current) return;
        const updatedNodes = applyVectorNodeDrag(nodes, initial, target, dxPct, dyPct, isAlt);
        usePresentationStore.getState().updateCanvasItem(slideId, item.id, {
          type: 'path',
          path: { nodes: updatedNodes, isClosed: isClosedPath },
          shape: undefined,
        });
      });
    };

    const onPointerUp = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      dragRef.current = null;
      usePresentationStore.getState().takeSnapshot(slideId).catch(console.error);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  }, [nodes, item.id, item.rotation, slideId, isClosedPath]);

  const handleNodeDoubleClick = useCallback((nodeId: string) => {
    const updated = toggleVectorNodeCorner(nodes, nodeId);
    usePresentationStore.getState().updateCanvasItem(slideId, item.id, {
      type: 'path',
      path: { nodes: updated, isClosed: isClosedPath },
      shape: undefined,
    });
    usePresentationStore.getState().takeSnapshot(slideId).catch(console.error);
  }, [nodes, item.id, slideId, isClosedPath]);

  const handleSvgPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current) {
      if (hoverSplit) setHoverSplit(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const itemEl = document.getElementById(`item-${item.id}`);
    const itemW = itemEl?.offsetWidth || rect.width;
    const itemH = itemEl?.offsetHeight || rect.height;
    const pt = computeLocalVectorPoint(e.clientX, e.clientY, rect, itemW, itemH, item.rotation || 0);
    setHoverSplit(findClosestSegmentInPath(pt, nodes, isClosedPath, 4.0));
  }, [nodes, isClosedPath, hoverSplit, item.id, item.rotation]);

  const handleInsertNode = useCallback((e: React.PointerEvent, split: VectorHoverSplit) => {
    e.preventDefault();
    e.stopPropagation();
    const res = insertVectorSplitNode(nodes, isClosedPath, split);
    if (!res) return;
    usePresentationStore.getState().updateCanvasItem(slideId, item.id, {
      type: 'path',
      path: { nodes: res.nextNodes, isClosed: isClosedPath },
      shape: undefined,
    });
    usePresentationStore.getState().takeSnapshot(slideId).catch(console.error);
    setSelectedNodeId(res.newNodeId);
    setHoverSplit(null);
  }, [nodes, isClosedPath, slideId, item.id]);

  return (
    <div
      className="absolute inset-0 pointer-events-auto z-50 overflow-visible"
      onPointerMove={handleSvgPointerMove}
      onPointerLeave={() => setHoverSplit(null)}
    >
      <div
        className="absolute -top-10 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-stone-900 border border-accent/40 shadow-xl pointer-events-auto select-none"
        style={{ transform: `translateX(-50%) scale(${counterScale})`, transformOrigin: 'bottom center' }}
      >
        <span className="text-[11px] font-semibold text-stone-200">{t('vector_mode', 'Vector Mode')}</span>
        <button
          onClick={handleDone}
          className="flex items-center gap-1 ml-1.5 px-2 py-0.5 rounded-full bg-accent text-accent-foreground text-[10px] font-bold hover:brightness-110 active:scale-95 transition-all cursor-pointer"
          title={t('done_enter_esc', 'Done (Enter / Esc)')}
        >
          <Check className="w-3 h-3" />
          <span>{t('done', 'Done')}</span>
        </button>
      </div>

      {selectedNode && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
          {selectedNode.handleIn && (
            <line
              x1={selectedNode.x} y1={selectedNode.y}
              x2={selectedNode.handleIn.x} y2={selectedNode.handleIn.y}
              stroke="var(--color-accent, #3b82f6)" strokeWidth={1} vectorEffect="non-scaling-stroke"
            />
          )}
          {selectedNode.handleOut && (
            <line
              x1={selectedNode.x} y1={selectedNode.y}
              x2={selectedNode.handleOut.x} y2={selectedNode.handleOut.y}
              stroke="var(--color-accent, #3b82f6)" strokeWidth={1} vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
      )}

      {selectedNode?.handleIn && (
        <div
          className="absolute w-2.5 h-2.5 rounded-full bg-white border border-accent ring-1 ring-black/40 pointer-events-auto cursor-pointer hover:scale-125 transition-transform"
          style={{ left: `${selectedNode.handleIn.x}%`, top: `${selectedNode.handleIn.y}%`, transform: `translate(-50%, -50%) scale(${counterScale})` }}
          onPointerDown={(e) => handlePointerDown(e, { type: 'handleIn', nodeId: selectedNode.id }, selectedNode)}
          title="Handle In (Alt to break symmetry)"
        />
      )}
      {selectedNode?.handleOut && (
        <div
          className="absolute w-2.5 h-2.5 rounded-full bg-white border border-accent ring-1 ring-black/40 pointer-events-auto cursor-pointer hover:scale-125 transition-transform"
          style={{ left: `${selectedNode.handleOut.x}%`, top: `${selectedNode.handleOut.y}%`, transform: `translate(-50%, -50%) scale(${counterScale})` }}
          onPointerDown={(e) => handlePointerDown(e, { type: 'handleOut', nodeId: selectedNode.id }, selectedNode)}
          title="Handle Out (Alt to break symmetry)"
        />
      )}

      {hoverSplit && (
        <div
          className="absolute w-4 h-4 rounded-full bg-accent text-accent-foreground flex items-center justify-center pointer-events-auto cursor-copy shadow-md hover:scale-125 transition-transform"
          style={{ left: `${hoverSplit.point.x}%`, top: `${hoverSplit.point.y}%`, transform: `translate(-50%, -50%) scale(${counterScale})` }}
          onPointerDown={(e) => handleInsertNode(e, hoverSplit)}
          title={t('insert_anchor_point', 'Insert anchor point (Click to split segment)')}
        >
          <Plus className="w-2.5 h-2.5 stroke-[3]" />
        </div>
      )}

      {nodes.map((node) => {
        const isSelected = selectedNodeId === node.id;
        const isSharp = node.isCorner ?? (!node.handleIn && !node.handleOut);
        return (
          <div
            key={node.id}
            className={`absolute pointer-events-auto cursor-pointer transition-transform hover:scale-125 ${
              isSharp ? 'w-2.5 h-2.5 rounded-xs' : 'w-3 h-3 rounded-full'
            } ${
              isSelected
                ? 'bg-accent border-2 border-white ring-2 ring-black/50 shadow-md'
                : 'bg-white border-2 border-accent ring-1 ring-black/40 shadow-xs'
            }`}
            style={{ left: `${node.x}%`, top: `${node.y}%`, transform: `translate(-50%, -50%) scale(${counterScale})` }}
            onPointerDown={(e) => handlePointerDown(e, { type: 'node', nodeId: node.id }, node)}
            onDoubleClick={() => handleNodeDoubleClick(node.id)}
            title="Anchor Node (Double-click to toggle smooth/corner, Drag to move, Delete to remove)"
          />
        );
      })}
    </div>
  );
});

CanvasVectorEditor.displayName = 'CanvasVectorEditor';
