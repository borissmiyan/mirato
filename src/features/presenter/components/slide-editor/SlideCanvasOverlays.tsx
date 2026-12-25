import React from 'react';
import { ICanvasItem, ICustomGuide } from '@/core/types';
import { CanvasAlignMode } from '@/core/utils/canvasDistribution';
import { IBooleanOperation } from '@/core/utils/canvasBooleanGroups';
import { RotateCursor } from './CanvasHandles';
import { CanvasSelectionFrame } from './CanvasSelectionFrame';
import { CanvasItemControls } from './CanvasItemControls';
import { CanvasGradientHandles } from './CanvasGradientHandles';
import { CanvasVectorEditor } from './CanvasVectorEditor';
import { CanvasSmartGuides } from './CanvasSmartGuides';
import { CanvasMarqueeBox, IMarqueeRect } from './CanvasMarqueeBox';
import { CanvasDistanceGuides } from './CanvasDistanceGuides';
import { CanvasHUD } from './CanvasHUD';
import { CanvasEqualSpacingGuides } from './CanvasEqualSpacingGuides';
import { CanvasMultiSelectionBox } from './CanvasMultiSelectionBox';
import { CanvasFloatingToolbar } from './CanvasFloatingToolbar';
import { CanvasSmartSelection } from './CanvasSmartSelection';
import { CanvasContextMenu } from './CanvasContextMenu';
import { CanvasSafeZones } from './CanvasSafeZones';
import { CanvasRulers } from './CanvasRulers';
import { CanvasDrawingPreview } from './CanvasDrawingPreview';
import { DrawingPreview } from './hooks/useCanvasDrawing';

interface SlideCanvasOverlaysProps {
    slideId: string;
    selectedIds: string[];
    renderItems: ICanvasItem[];
    resolvedItems: ICanvasItem[];
    hoveredItemId: string | null;
    getContainerRect: () => DOMRect | { left: number; top: number; width: number; height: number };
    canvasScale: number;
    dragActive: boolean;
    dragActiveMode: 'move' | 'resize' | 'rotate' | null;
    isAltHeld: boolean;
    activeGuides: React.ComponentProps<typeof CanvasSmartGuides>['guides'];
    equalSpacingMatches: React.ComponentProps<typeof CanvasEqualSpacingGuides>['matches'];
    marqueeBox: IMarqueeRect | null;
    drawingPreview: DrawingPreview | null;
    showSafeZones: boolean;
    showRulers: boolean;
    customGuides: ICustomGuide[];
    rotateCursorAngle: number | null;
    contextMenuPos: { x: number; y: number } | null;
    onCloseContextMenu: () => void;
    canPasteStyle: boolean;
    contextMenuHandlers: {
        onDuplicate: () => void;
        onCopyStyle: () => void;
        onPasteStyle: () => void;
        onGroup: () => void;
        onUngroup: () => void;
        onToggleMask: () => void;
        onBringForward: () => void;
        onBringToFront: () => void;
        onSendBackward: () => void;
        onSendToBack: () => void;
        onToggleLock: () => void;
        onToggleVisibility: () => void;
        onFlipH: () => void;
        onFlipV: () => void;
        onDelete: () => void;
    };
    onAlign: (mode: CanvasAlignMode, isShift?: boolean) => void;
    onDistribute: (axis: 'horizontal' | 'vertical') => void;
    onFlipH: () => void;
    onFlipV: () => void;
    onGroup: () => void;
    onUngroup: () => void;
    onToggleMask: () => void;
    onBooleanOp: (op: IBooleanOperation) => void;
    onTidyUp: () => void;
    onAddGuide: (guide: ICustomGuide) => void;
    onUpdateGuide: (id: string, positionPct: number) => void;
    onRemoveGuide: (id: string) => void;
}

export const SlideCanvasOverlays: React.FC<SlideCanvasOverlaysProps> = ({
    slideId,
    selectedIds,
    renderItems,
    resolvedItems,
    hoveredItemId,
    getContainerRect,
    canvasScale,
    dragActive,
    dragActiveMode,
    isAltHeld,
    activeGuides,
    equalSpacingMatches,
    marqueeBox,
    drawingPreview,
    showSafeZones,
    showRulers,
    customGuides,
    rotateCursorAngle,
    contextMenuPos,
    onCloseContextMenu,
    canPasteStyle,
    contextMenuHandlers,
    onAlign,
    onDistribute,
    onFlipH,
    onFlipV,
    onGroup,
    onUngroup,
    onToggleMask,
    onBooleanOp,
    onTidyUp,
    onAddGuide,
    onUpdateGuide,
    onRemoveGuide,
}) => {
    const selectedRenderItems = renderItems.filter(i => selectedIds.includes(i.id));

    return (
        <>
            <div className="absolute inset-0 overflow-visible pointer-events-none z-20">
                {selectedIds.length > 1 && (
                    <>
                        <CanvasMultiSelectionBox
                            selectedItems={selectedRenderItems}
                            slideId={slideId} getContainerRect={getContainerRect}
                            canvasScale={canvasScale} dragActive={dragActive} dragActiveMode={dragActiveMode} isAltHeld={isAltHeld}
                        />
                        <CanvasSmartSelection selectedItems={selectedRenderItems} slideId={slideId} canvasScale={canvasScale} />
                        {!isAltHeld && (
                            <CanvasFloatingToolbar
                                selectedItems={selectedRenderItems}
                                onAlign={onAlign} onDistribute={onDistribute}
                                onFlipH={onFlipH} onFlipV={onFlipV}
                                onGroup={onGroup} onUngroup={onUngroup}
                                onToggleMask={onToggleMask} onBooleanOp={onBooleanOp}
                                onTidyUp={onTidyUp} canvasScale={canvasScale}
                            />
                        )}
                    </>
                )}

                <CanvasSmartGuides guides={activeGuides} />
                <CanvasEqualSpacingGuides matches={equalSpacingMatches} canvasScale={canvasScale} />
                <CanvasMarqueeBox box={marqueeBox} />
                <CanvasDrawingPreview preview={drawingPreview} />

                <CanvasDistanceGuides
                    isActive={isAltHeld && selectedIds.length >= 1 && !dragActive}
                    selectedItems={selectedRenderItems}
                    targetItem={hoveredItemId ? resolvedItems.find(i => i.id === hoveredItemId) || null : null}
                    otherItems={resolvedItems} canvasScale={canvasScale}
                />

                {dragActive && dragActiveMode && (
                    <CanvasHUD selectedItems={selectedRenderItems} activeMode={dragActiveMode} />
                )}
            </div>

            {showSafeZones && <CanvasSafeZones />}

            <CanvasRulers
                isVisible={showRulers} customGuides={customGuides}
                onAddGuide={onAddGuide} onUpdateGuide={onUpdateGuide}
                onRemoveGuide={onRemoveGuide} getContainerRect={getContainerRect}
            />

            {rotateCursorAngle !== null && <RotateCursor angle={rotateCursorAngle} />}

            {contextMenuPos && (
                <CanvasContextMenu
                    x={contextMenuPos.x} y={contextMenuPos.y} onClose={onCloseContextMenu}
                    selectedIds={selectedIds} canvasItems={resolvedItems}
                    canPasteStyle={canPasteStyle} {...contextMenuHandlers}
                />
            )}
        </>
    );
};

interface SlideCanvasItemChromeProps {
    item: ICanvasItem;
    slideId: string;
    isHymn: boolean;
    isSelected: boolean;
    isEditing: boolean;
    isHovered: boolean;
    isMultiSelected: boolean;
    selectedCount: number;
    canvasScale: number;
    canvasTool: string;
    vectorEditingId: string | null;
    setVectorEditingId: (id: string | null) => void;
    dragActive: boolean;
    dragActiveMode: 'move' | 'resize' | 'rotate' | null;
    isAltHeld: boolean;
    onResizeStart: (e: React.MouseEvent, pos: string) => void;
    onRotateStart: (e: React.MouseEvent, pos: string) => void;
    onRotateHover: (angle: number | null) => void;
    onPivotStart: (e: React.MouseEvent) => void;
    onDoubleClickHandle: (pos: string) => void;
}

export const SlideCanvasItemChrome: React.FC<SlideCanvasItemChromeProps> = ({
    item, slideId, isHymn, isSelected, isEditing, isHovered, isMultiSelected, selectedCount,
    canvasScale, canvasTool, vectorEditingId, setVectorEditingId, dragActive, dragActiveMode,
    isAltHeld, onResizeStart, onRotateStart, onRotateHover, onPivotStart, onDoubleClickHandle,
}) => (
    <>
        {!isHymn && (
            <CanvasSelectionFrame
                isSelected={isSelected} isEditing={isEditing}
                isHovered={isHovered}
                borderRadius={item.borderRadius} canvasScale={canvasScale}
                itemScale={item.scale || 1} isMultiSelected={isMultiSelected}
            />
        )}

        {isSelected && !item.locked && !isEditing && vectorEditingId === item.id && canvasTool !== 'pen' && (
            <CanvasVectorEditor item={item} slideId={slideId} canvasScale={canvasScale} onDone={() => setVectorEditingId(null)} />
        )}

        {isSelected && !item.locked && !isEditing && vectorEditingId !== item.id && selectedCount === 1 && (
            <>
                <CanvasItemControls
                    item={item} slideId={slideId} canvasScale={canvasScale}
                    dragActive={dragActive} dragActiveMode={dragActiveMode} isAltHeld={isAltHeld}
                    onResizeStart={onResizeStart} onRotateStart={onRotateStart}
                    onRotateHover={onRotateHover} onPivotStart={onPivotStart}
                    onDoubleClickHandle={onDoubleClickHandle}
                />
                {!dragActive && <CanvasGradientHandles item={item} slideId={slideId} canvasScale={canvasScale} />}
            </>
        )}
    </>
);
