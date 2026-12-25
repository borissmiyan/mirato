import React, { useCallback, useRef, useState, useMemo } from 'react';
import { useAtom, useAtomValue, useSetAtom } from 'jotai';
import {
    slidePreviewHoveredAtom,
    latestInteractionAreaAtom,
    canvasToolAtom,
    canvasOffsetAtom,
    canvasSafeZonesAtom,
    canvasGridAtom,
    canvasEffectiveScaleAtom,
    canvasResolutionAtom,
    selectedCanvasItemIdsAtom,
    editingCanvasItemIdAtom,
    vectorEditingItemIdAtom,
} from '@/core/store/uiAtoms';
import { ICanvasItem } from '@/core/types';
import { useTranslation } from 'react-i18next';
import { cn } from '@/core/utils/cn';
import CanvasItemView from './CanvasItemView';
import { useCanvasInteraction } from '@/features/presenter/hooks/useCanvasInteraction';
import { CanvasGrid } from './CanvasGrid';
import { useCanvasActions } from './hooks/useCanvasActions';
import { useCanvasPanAndMarquee } from './hooks/useCanvasPanAndMarquee';
import { useCanvasDrawing } from './hooks/useCanvasDrawing';
import { useCanvasMediaDrop } from './hooks/useCanvasMediaDrop';
import { useSlideCanvasState } from './hooks/useSlideCanvasState';
import { getCanvasItemStyle } from './utils/itemStyle';
import { MaskGroupRenderer } from './renderers/MaskGroupRenderer';
import { BooleanGroupRenderer } from './renderers/BooleanGroupRenderer';
import { partitionMaskedItems } from '@/core/utils/canvasMasks';
import { partitionBooleanGroups } from '@/core/utils/canvasBooleanGroups';
import { SlideCanvasOverlays, SlideCanvasItemChrome } from './SlideCanvasOverlays';

interface SlideCanvasProps {
    slideId: string;
    canvasItems: ICanvasItem[];
}

/**
 * Canvas overlay on the slide display for drag/resize of positioned items.
 * Uses percentage-based coordinates to maintain consistency across scales.
 */
const SlideCanvas: React.FC<SlideCanvasProps> = ({ slideId, canvasItems }) => {
    const { t } = useTranslation();
    const [, setSlidePreviewHovered] = useAtom(slidePreviewHoveredAtom) as [boolean, (v: boolean) => void];
    const setLatestArea = useSetAtom(latestInteractionAreaAtom);
    const [canvasTool, setToolAt] = useAtom(canvasToolAtom);
    const [offset, setOffset] = useAtom(canvasOffsetAtom);

    const containerRef = useRef<HTMLDivElement>(null);
    const getContainerRect = useCallback(() => {
        return containerRef.current?.getBoundingClientRect() || { left: 0, top: 0, width: 1, height: 1 };
    }, []);

    const { isShiftDropActive, handleDragOver, handleDragLeave, handleDrop } = useCanvasMediaDrop({ slideId, getContainerRect });

    const [hoveredItemId, setHoveredItemId] = useState<string | null>(null);
    const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null);

    const [selectedIds, setSelectedIds] = useAtom(selectedCanvasItemIdsAtom);
    const [editingId, setEditingId] = useAtom(editingCanvasItemIdAtom) as [string | null, (v: string | null) => void];
    const [vectorEditingId, setVectorEditingId] = useAtom(vectorEditingItemIdAtom);
    const showSafeZones = useAtomValue(canvasSafeZonesAtom);
    const showGrid = useAtomValue(canvasGridAtom);
    const canvasScale = useAtomValue(canvasEffectiveScaleAtom);
    const canvasResolution = useAtomValue(canvasResolutionAtom);

    const {
        resolvedItems, localItems, setLocalItems, renderItems, dragActive, equalSpacingMatches,
        isHymn, handleDoubleClick, handleHandleDoubleClick, handleTextUpdate, handleTextSave,
        handleCancel, handleBooleanOp, handleTidyUp,
    } = useSlideCanvasState({
        slideId, canvasItems, selectedIds, setSelectedIds,
        setEditingId, setVectorEditingId, setToolAt, getContainerRect,
    });

    const actions = useCanvasActions({
        slideId, resolvedItems, selectedIds, setSelectedIds, editingId, setEditingId,
        setToolAt, canvasTool, vectorEditingId, setVectorEditingId,
    });

    const {
        handleMouseDown, rotateCursorAngle, setRotateCursorAngle, activeGuides, dragActiveMode,
    } = useCanvasInteraction(slideId, localItems, setLocalItems, getContainerRect, actions.customGuides, showGrid ? 2 : undefined);

    const sortedItems = [...renderItems].sort((a, b) => a.zIndex - b.zIndex);
    const { regularItems: unmaskedItems, maskGroups } = useMemo(() => partitionMaskedItems(sortedItems), [sortedItems]);
    const { regularItems, booleanGroups } = useMemo(() => partitionBooleanGroups(unmaskedItems), [unmaskedItems]);

    const {
        marqueeBox, marqueeMovedRef, panDownRef, isSpaceHeld,
        handlePointerDown, handlePointerMove, handlePointerUp,
    } = useCanvasPanAndMarquee({
        canvasTool, offset, setOffset, containerRef, getContainerRect, sortedItems, setSelectedIds, setLatestArea,
    });

    const {
        isDrawingTool, drawingPreview,
        handleDrawingPointerDown, handleDrawingPointerMove, handleDrawingPointerUp,
    } = useCanvasDrawing({
        slideId, canvasTool, setCanvasTool: setToolAt, getContainerRect,
        setSelectedIds, vectorEditingId, setVectorEditingId, resolvedItems,
    });

    const onCanvasPointerDown = (e: React.PointerEvent) => isDrawingTool ? handleDrawingPointerDown(e) : handlePointerDown(e);
    const onCanvasPointerMove = (e: React.PointerEvent) => isDrawingTool ? handleDrawingPointerMove(e) : handlePointerMove(e);
    const onCanvasPointerUp = (e: React.PointerEvent) => isDrawingTool ? handleDrawingPointerUp(e) : handlePointerUp(e);

    const handleCanvasClick = (e: React.MouseEvent) => {
        if (e.target === containerRef.current && canvasTool !== 'pan') {
            if (marqueeMovedRef.current) {
                marqueeMovedRef.current = false;
                return;
            }
            if (isDrawingTool) return;
            setSelectedIds([]);
            setEditingId(null);
            setVectorEditingId(null);
            setToolAt('select');
        }
    };

    const getItemStyle = getCanvasItemStyle;

    return (
        <div
            ref={containerRef}
            id="slide-canvas-container"
            className={cn(
                "absolute inset-0 z-20",
                isHymn ? "pointer-events-none" : ((canvasTool === 'pan' || isSpaceHeld) ? (panDownRef.current ? "cursor-grabbing" : "cursor-grab") : (isDrawingTool ? "cursor-crosshair" : (canvasTool === 'text' ? "cursor-text" : "cursor-default"))),
                isShiftDropActive && "ring-2 ring-accent ring-inset shadow-[inset_0_0_24px_rgba(var(--accent-rgb,147,51,234),0.3)] bg-accent/5 transition-all duration-150"
            )}
            onPointerDown={(e) => {
                if (isHymn) return;
                const active = document.activeElement;
                if (active instanceof HTMLElement && active.closest('[data-slide-design-panel="true"]')) {
                    active.blur();
                }
                onCanvasPointerDown(e);
            }}
            onPointerMove={isHymn ? undefined : onCanvasPointerMove}
            onPointerUp={isHymn ? undefined : onCanvasPointerUp}
            onClick={isHymn ? undefined : handleCanvasClick}
            onContextMenu={(e) => {
                if (isHymn) return;
                if (e.target === containerRef.current) {
                    e.preventDefault();
                    setContextMenuPos({ x: e.clientX, y: e.clientY });
                }
            }}
            onMouseEnter={() => {
                const active = document.activeElement;
                if (active instanceof HTMLElement && active.closest('[data-slide-design-panel="true"]')) {
                    active.blur();
                }
                setSlidePreviewHovered(true);
            }}
            onMouseLeave={() => setSlidePreviewHovered(false)}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
        >
            {showGrid && <CanvasGrid />}
            {isShiftDropActive && (
                <div className="absolute inset-x-0 bottom-4 flex justify-center pointer-events-none z-50 animate-in fade-in zoom-in-95 duration-150">
                    <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-stone-900 border border-accent/50 shadow-2xl text-white text-[11px] font-semibold">
                        <span className="w-2 h-2 rounded-full bg-accent animate-ping" />
                        {t('drop_as_background', 'Установить как фон слайда')}
                    </div>
                </div>
            )}

            {/* СЛОЙ 1: Визуальный контент слайда — строго обрезан рамкой 16:9 (overflow-hidden) */}
            <div
                className="absolute inset-0 overflow-hidden pointer-events-none z-10"
                style={{ imageRendering: canvasResolution === 'quarter' ? 'pixelated' : 'auto' }}
            >
                <MaskGroupRenderer maskGroups={maskGroups} />
                <BooleanGroupRenderer booleanGroups={booleanGroups} />
                {regularItems.map((item: ICanvasItem) => {
                    if (item.visible === false || item.type === 'text') return null;

                    return (
                        <div
                            key={`visual-${item.id}`}
                            id={`visual-${item.id}`}
                            className="absolute overflow-hidden"
                            style={getItemStyle(item, false, false, item.zIndex)}
                        >
                            <CanvasItemView item={item} isEditing={false} />
                        </div>
                    );
                })}
            </div>

            {/* СЛОЙ 2: Оверлей редактора — хендлеры, рамки, тулбар (overflow-visible, выходят за слайд) */}
            <div className="absolute inset-0 overflow-visible pointer-events-none z-20">
                {sortedItems.map((item: ICanvasItem) => {
                    if (item.visible === false) return null;
                    const isSelected = selectedIds.includes(item.id);
                    const isEditing = editingId === item.id;
                    const isAutoWidth = item.type === 'text' && item.text?.resizingMode === 'auto-width';
                    const isAutoHeight = item.type === 'text' && item.text?.resizingMode === 'auto-height';

                    return (
                        <div
                            key={item.id}
                            id={`item-${item.id}`}
                            className={cn(
                                "absolute overflow-visible",
                                isHymn ? "pointer-events-none select-none" : "pointer-events-auto",
                                !isHymn && (item.locked || canvasTool === 'pan') && "pointer-events-none opacity-60",
                                !isHymn && isEditing && "z-50"
                            )}
                            style={{
                                ...getItemStyle(item, isAutoWidth, isAutoHeight, (!isHymn && isEditing) ? 1000 : item.zIndex),
                                cursor: (isHymn || item.locked) ? 'default' : (isEditing ? 'text' : (canvasTool === 'text' && item.type === 'text' ? 'text' : 'default')),
                            }}
                            onPointerEnter={() => !isHymn && !dragActive && setHoveredItemId(item.id)}
                            onPointerLeave={() => !isHymn && setHoveredItemId(prev => prev === item.id ? null : prev)}
                            onMouseDown={(e) => { if (!isHymn) handleMouseDown(e, item, 'move'); }}
                            onContextMenu={(e) => {
                                if (isHymn) return;
                                e.preventDefault(); e.stopPropagation();
                                if (!selectedIds.includes(item.id)) setSelectedIds([item.id]);
                                setContextMenuPos({ x: e.clientX, y: e.clientY });
                            }}
                            onDoubleClick={(e) => { if (!isHymn) handleDoubleClick(e, item); }}
                            onDragStart={(e) => e.preventDefault()}
                        >
                            {(item.type === 'text' || isEditing) && (
                                <CanvasItemView item={item} isEditing={isEditing} onSave={handleTextSave} onInput={handleTextUpdate} onCancel={handleCancel} />
                            )}

                            <SlideCanvasItemChrome
                                item={item} slideId={slideId} isHymn={isHymn} isSelected={isSelected} isEditing={isEditing}
                                isHovered={!actions.isAltHeld && hoveredItemId === item.id}
                                isMultiSelected={selectedIds.length > 1 && isSelected} selectedCount={selectedIds.length}
                                canvasScale={canvasScale} canvasTool={canvasTool}
                                vectorEditingId={vectorEditingId} setVectorEditingId={setVectorEditingId}
                                dragActive={dragActive} dragActiveMode={dragActiveMode} isAltHeld={actions.isAltHeld}
                                onResizeStart={(e, pos) => handleMouseDown(e, item, 'resize', pos)}
                                onRotateStart={(e, pos) => handleMouseDown(e, item, 'rotate', pos)}
                                onRotateHover={setRotateCursorAngle} onPivotStart={(e) => handleMouseDown(e, item, 'pivot')}
                                onDoubleClickHandle={(pos) => handleHandleDoubleClick(pos, item)}
                            />
                        </div>
                    );
                })}
            </div>

            <SlideCanvasOverlays
                slideId={slideId} selectedIds={selectedIds} renderItems={renderItems} resolvedItems={resolvedItems}
                hoveredItemId={hoveredItemId} getContainerRect={getContainerRect} canvasScale={canvasScale}
                dragActive={dragActive} dragActiveMode={dragActiveMode} isAltHeld={actions.isAltHeld}
                activeGuides={activeGuides} equalSpacingMatches={equalSpacingMatches} marqueeBox={marqueeBox}
                drawingPreview={drawingPreview} showSafeZones={showSafeZones} showRulers={actions.showRulers}
                customGuides={actions.customGuides} rotateCursorAngle={rotateCursorAngle}
                contextMenuPos={contextMenuPos} onCloseContextMenu={() => setContextMenuPos(null)}
                canPasteStyle={actions.canPasteStyle} contextMenuHandlers={actions.contextMenuHandlers}
                onAlign={actions.handleAlign} onDistribute={actions.handleDistribute}
                onFlipH={actions.handleFlipH} onFlipV={actions.handleFlipV}
                onGroup={actions.handleGroup} onUngroup={actions.handleUngroup}
                onToggleMask={actions.handleToggleMask} onBooleanOp={handleBooleanOp} onTidyUp={handleTidyUp}
                onAddGuide={actions.handleAddGuide} onUpdateGuide={actions.handleUpdateGuide} onRemoveGuide={actions.handleRemoveGuide}
            />
        </div>
    );
};

export default SlideCanvas;
