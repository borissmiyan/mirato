import React, { useRef, useId, memo, useMemo, useEffect } from 'react';
import { useAtomValue } from 'jotai';
import { selectedCanvasItemIdsAtom, fontPreviewFamilyAtom, fontPreviewWeightAtom } from '@/core/store/uiAtoms';
import { ICanvasItem } from '@/core/types';
import { cn } from '@/core/utils/cn';
import { ensureLayers, ensureEffects } from '@/core/utils/styleMigration';
import { getEffectsStyle } from '@/core/utils/effectUtils';
import { SlideBackground } from '../display/SlideBackground';
import { useTextFit } from '../../hooks/useTextFit';
import { resolveFontFamily } from '@/core/utils/fontResolver';
import { fontInstallerService } from '@/core/services/fontInstallerService';
import { Z_INDEX } from '@/core/constants/zIndex';

import InlineTextEditor from './InlineTextEditor';
import { TextRenderer } from './renderers/TextRenderer';
import { ShapeRenderer } from './renderers/ShapeRenderer';
import { PathRenderer } from './renderers/PathRenderer';
import { StrokeRenderer } from './renderers/StrokeRenderer';
import { EffectRenderer } from './renderers/EffectRenderer';
import { NoiseEffectRenderer } from './renderers/NoiseEffectRenderer';
import { getNormalizedShapePath } from './renderers/shapeGeometry';
import { nodesToNormalizedSVGPath } from './renderers/vectorGeometry';
import {
    LineStrokeContent,
    resolveCanvasItemFills,
    getCanvasItemBorderRadius,
    hasCanvasItemBorderRadius,
} from './CanvasItemViewHelpers';

interface CanvasItemViewProps {
    item: ICanvasItem;
    isPreview?: boolean;
    isEditing?: boolean;
    onSave?: (id: string, content: string) => void;
    onInput?: (id: string, content: string) => void;
    onCancel?: () => void;
}

/**
 * Renders a single canvas item based on its type.
 * Optimized with React.memo and modular sub-renderers.
 */
const CanvasItemView: React.FC<CanvasItemViewProps> = ({
    item,
    isPreview = false,
    isEditing = false,
    onSave = () => { },
    onInput = () => { },
    onCancel = () => { }
}) => {
    const rawIdPrefix = useId();
    const idPrefix = useMemo(() => rawIdPrefix.replace(/:/g, ''), [rawIdPrefix]);

    const containerRef = useRef<HTMLDivElement>(null);
    const textRef = useRef<HTMLDivElement>(null);

    const selectedIds = useAtomValue(selectedCanvasItemIdsAtom);
    const previewFontFamily = useAtomValue(fontPreviewFamilyAtom);
    const previewFontWeight = useAtomValue(fontPreviewWeightAtom);
    const isSelected = selectedIds.includes(item.id);
    const rawFontFamily = (isSelected && previewFontFamily) ? previewFontFamily : (item.text?.fontFamily || 'Inter');

    const resolvedFont = useMemo(() => resolveFontFamily(rawFontFamily), [rawFontFamily]);
    const activeFontFamily = resolvedFont.cssFontStack;
    const activeFontWeight = (isSelected && previewFontWeight)
        ? previewFontWeight
        : (item.text?.fontWeight || resolvedFont.inferredWeight || '400');

    const textData = item.type === 'text' ? item.text : undefined;
    const isText = Boolean(textData);

    useEffect(() => {
        if (!isText || !rawFontFamily) return;
        const style = textData?.isItalic ? 'italic' : 'normal';
        fontInstallerService.ensureFontLoaded(rawFontFamily, String(activeFontWeight), style).catch(() => {});
    }, [isText, rawFontFamily, activeFontWeight, textData?.isItalic]);

    const isStroke = item.type === 'stroke';
    const isPath = item.type === 'path';
    const isSquircle = item.type === 'shape' && item.shape?.shapeType === 'rect' && Boolean(item.shape?.cornerSmoothing && item.shape.cornerSmoothing > 0);
    const isNonRectShape = item.type === 'shape' && Boolean(item.shape?.shapeType && item.shape.shapeType !== 'rect');
    const isClippedShape = isNonRectShape || isSquircle || (isPath && Boolean(item.path?.isClosed));
    const clipId = `clip-${idPrefix}-${item.id}`;

    const normalizedClipPathD = useMemo(() => {
        if (!isClippedShape) return '';
        if (item.type === 'shape' && item.shape) {
            return getNormalizedShapePath(item.shape.shapeType, item.shape);
        }
        if (item.type === 'path' && item.path) {
            return nodesToNormalizedSVGPath(item.path.nodes, Boolean(item.path.isClosed));
        }
        return '';
    }, [isClippedShape, item.type, item.shape, item.path]);

    const isAutoHeightText = Boolean(textData && textData.resizingMode === 'auto-height');
    const isFlowText = Boolean(textData && (textData.resizingMode === 'auto-width' || isAutoHeightText));

    const fittedFontSize = useTextFit({
        containerRef,
        textRef,
        resizingMode: textData ? textData.resizingMode || 'auto-height' : 'fixed',
        originalFontSize: textData ? textData.fontSize : 16,
        content: textData ? textData.content : '',
        fontFamily: activeFontFamily,
    });

    const renderContent = () => {
        switch (item.type) {
            case 'text':
                return (
                    <div className={cn("relative overflow-visible", isFlowText ? (isAutoHeightText ? 'w-full' : '') : 'w-full h-full')}>
                        <TextRenderer
                            item={item}
                            containerRef={containerRef}
                            textRef={textRef}
                            fittedFontSize={fittedFontSize}
                            activeFontFamily={activeFontFamily}
                            activeFontWeight={activeFontWeight}
                            isEditing={isEditing}
                            idPrefix={idPrefix}
                        />
                        {isEditing && (
                            <div className="absolute inset-0" style={{ zIndex: Z_INDEX.CANVAS_EDITOR_OVERLAY }}>
                                <InlineTextEditor
                                    item={item}
                                    fittedFontSize={fittedFontSize}
                                    activeFontFamily={activeFontFamily}
                                    activeFontWeight={activeFontWeight}
                                    onSave={onSave}
                                    onInput={onInput}
                                    onCancel={onCancel}
                                />
                            </div>
                        )}
                    </div>
                );
            case 'image':
            case 'video':
            case 'shape':
                return <ShapeRenderer item={item} idPrefix={idPrefix} />;
            case 'path':
                return <PathRenderer item={item} idPrefix={idPrefix} />;
            case 'stroke':
                return <LineStrokeContent item={item} idPrefix={idPrefix} />;
            case 'effect':
                return item.effect ? <EffectRenderer effect={item.effect} /> : null;
            default:
                return null;
        }
    };

    const align = item.strokeAlign || 'center';
    const borderWidth = item.borderWidth || 0;
    const fills = useMemo(() => resolveCanvasItemFills(item), [item]);
    const strokes = ensureLayers(item.strokes);
    const borderRadius = getCanvasItemBorderRadius(item);
    const hasRadius = hasCanvasItemBorderRadius(item);

    const effects = useMemo(() => ensureEffects(item), [item]);
    const { filter, backdropFilter, boxShadow } = useMemo(() => getEffectsStyle(effects), [effects]);

    if (item.visible === false) return null;

    return (
        <div
            className={cn("overflow-visible", isFlowText ? (isAutoHeightText ? 'w-full relative' : 'relative') : 'w-full h-full relative')}
            style={{ opacity: item.opacity ?? 1 }}
        >
            <div
                className={cn(isFlowText ? 'overflow-visible' : 'absolute inset-0 w-full h-full overflow-visible')}
                style={{ filter: item.type === 'text' ? undefined : filter }}
            >
                {borderWidth > 0 && align === 'outside' && item.type !== 'text' && (
                    <div className="absolute inset-0 pointer-events-none overflow-visible" style={{ zIndex: Z_INDEX.CANVAS_ITEM_STROKE }}>
                        <StrokeRenderer item={item} strokes={strokes} align="outside" idPrefix={idPrefix} />
                    </div>
                )}

                <div
                    data-corner-radius
                    className={cn(isFlowText ? 'relative' : 'absolute inset-0')}
                    style={{
                        zIndex: Z_INDEX.CANVAS_ITEM,
                        borderRadius: isClippedShape || isStroke ? undefined : borderRadius,
                        boxShadow: isClippedShape || isStroke ? undefined : boxShadow,
                        backdropFilter: backdropFilter,
                        WebkitBackdropFilter: backdropFilter,
                        isolation: 'isolate',
                        overflow: 'visible',
                    }}
                >
                    {isClippedShape && normalizedClipPathD && (
                        <svg className="absolute inset-0 w-0 h-0 pointer-events-none" aria-hidden="true">
                            <defs>
                                <clipPath id={clipId} clipPathUnits="objectBoundingBox">
                                    <path d={normalizedClipPathD} />
                                </clipPath>
                            </defs>
                        </svg>
                    )}

                    {fills.length > 0 && !isText && !isStroke && !(isPath && !item.path?.isClosed) && (
                        <div
                            data-corner-radius
                            className="absolute inset-0"
                            style={{
                                zIndex: Z_INDEX.CANVAS_BACKGROUND,
                                borderRadius: isClippedShape ? undefined : borderRadius,
                                clipPath: isClippedShape ? `url(#${clipId})` : undefined,
                                WebkitClipPath: isClippedShape ? `url(#${clipId})` : undefined,
                                overflow: 'hidden',
                            }}
                        >
                            <SlideBackground background={fills} showOverlay={false} isPreview={isPreview} />
                        </div>
                    )}

                    <div
                        className={cn("relative overflow-visible", isFlowText ? (isAutoHeightText ? 'w-full' : '') : 'w-full h-full')}
                        style={{
                            zIndex: Z_INDEX.CANVAS_ITEM,
                            filter: item.type === 'text' ? filter : undefined
                        }}
                    >
                        {renderContent()}
                    </div>

                    {borderWidth > 0 && item.type !== 'text' && (align === 'inside' || align === 'center') && (
                        <div className="absolute inset-0 pointer-events-none overflow-visible" style={{ zIndex: Z_INDEX.CANVAS_ITEM_STROKE }}>
                            <StrokeRenderer item={item} strokes={strokes} align={align} idPrefix={idPrefix} />
                        </div>
                    )}
                </div>
            </div>

            {effects.filter((e) => e.type === 'noise' && e.visible).map((noise) => (
                <NoiseEffectRenderer
                    key={noise.id}
                    noise={noise}
                    borderRadius={borderRadius}
                    hasRadius={hasRadius}
                    idPrefix={idPrefix}
                />
            ))}
        </div>
    );
};

export default memo(CanvasItemView);
