import React from 'react';
import { ICanvasItem, IStyleLayer } from '@/core/types';
import { ensureLayers } from '@/core/utils/styleMigration';

export function resolveCanvasItemFills(item: ICanvasItem): IStyleLayer[] {
    const layers = ensureLayers(item.fills || []);
    if (layers.length > 0) return layers;

    if (item.type === 'text' && item.text?.color) {
        return [{
            id: `legacy-text-color-${item.id}`,
            type: 'color',
            visible: true,
            opacity: 1,
            blendMode: 'normal',
            color: item.text.color
        } as IStyleLayer];
    }
    if (item.type === 'image' && item.image) {
        return [{
            id: `legacy-img-${item.id}`,
            type: 'image',
            visible: true,
            opacity: 1,
            blendMode: 'normal',
            image: item.image
        } as IStyleLayer];
    }
    if (item.type === 'video' && item.video) {
        return [{
            id: `legacy-vid-${item.id}`,
            type: 'video',
            visible: true,
            opacity: 1,
            blendMode: 'normal',
            video: item.video
        } as IStyleLayer];
    }
    return layers;
}

export function getCanvasItemBorderRadius(item: ICanvasItem): string {
    if (item.lockBorderRadius !== false) {
        return `var(--item-border-radius, ${item.borderRadius ? `${item.borderRadius}px` : '0px'})`;
    }
    return `${item.borderRadiusTL ?? 0}px ${item.borderRadiusTR ?? 0}px ${item.borderRadiusBR ?? 0}px ${item.borderRadiusBL ?? 0}px`;
}

export function hasCanvasItemBorderRadius(item: ICanvasItem): boolean {
    if (item.lockBorderRadius !== false) return (item.borderRadius || 0) > 0;
    return (item.borderRadiusTL || 0) > 0 || (item.borderRadiusTR || 0) > 0 ||
        (item.borderRadiusBR || 0) > 0 || (item.borderRadiusBL || 0) > 0;
}

interface LineStrokeContentProps {
    item: ICanvasItem;
    idPrefix: string;
}

export const LineStrokeContent: React.FC<LineStrokeContentProps> = ({ item, idPrefix }) => {
    if (!item.stroke) return null;
    const strokeColor = item.stroke.color || '#ffffff';
    const strokeWidth = item.borderWidth ?? item.stroke.width ?? 1;

    return (
        <svg className="w-full h-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs>
                <marker id={`arrow-end-${idPrefix}-${item.id}`} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                    <path d="M 0 0 L 6 3 L 0 6 z" fill={strokeColor} />
                </marker>
                <marker id={`arrow-start-${idPrefix}-${item.id}`} markerWidth="6" markerHeight="6" refX="1" refY="3" orient="auto">
                    <path d="M 6 0 L 0 3 L 6 6 z" fill={strokeColor} />
                </marker>
                <marker id={`circle-end-${idPrefix}-${item.id}`} markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto">
                    <circle cx="3" cy="3" r="3" fill={strokeColor} />
                </marker>
                <marker id={`circle-start-${idPrefix}-${item.id}`} markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto">
                    <circle cx="3" cy="3" r="3" fill={strokeColor} />
                </marker>
                <marker id={`triangle-end-${idPrefix}-${item.id}`} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                    <polygon points="0,0 6,3 0,6" fill={strokeColor} />
                </marker>
                <marker id={`triangle-start-${idPrefix}-${item.id}`} markerWidth="6" markerHeight="6" refX="1" refY="3" orient="auto">
                    <polygon points="6,0 0,3 6,6" fill={strokeColor} />
                </marker>
            </defs>
            <line
                x1="0" y1="50"
                x2={item.stroke.x2} y2={item.stroke.y2 === 0 ? 50 : item.stroke.y2}
                stroke={strokeColor}
                strokeWidth={strokeWidth}
                strokeDasharray={item.stroke.dashArray}
                markerStart={item.stroke.startCap && item.stroke.startCap !== 'none' ? `url(#${item.stroke.startCap}-start-${idPrefix}-${item.id})` : undefined}
                markerEnd={item.stroke.endCap && item.stroke.endCap !== 'none' ? `url(#${item.stroke.endCap}-end-${idPrefix}-${item.id})` : undefined}
            />
        </svg>
    );
};
