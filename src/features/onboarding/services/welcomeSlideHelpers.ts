import type { ICanvasItem } from '@/core/types';

/**
 * Self-contained warm sunrise mountain artwork encoded as an inline SVG data URL
 * so the Welcome Presentation's photo slide works 100% offline with zero network calls.
 */
const WELCOME_SUNRISE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="45%" stop-color="#312e81"/>
      <stop offset="78%" stop-color="#b45309"/>
      <stop offset="100%" stop-color="#fbbf24"/>
    </linearGradient>
    <radialGradient id="sun" cx="50%" cy="68%" r="36%">
      <stop offset="0%" stop-color="#fef3c7" stop-opacity="0.95"/>
      <stop offset="45%" stop-color="#f59e0b" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1600" height="900" fill="url(#sky)"/>
  <circle cx="800" cy="610" r="420" fill="url(#sun)"/>
  <path d="M0 680 L280 510 L540 620 L820 450 L1140 610 L1420 490 L1600 590 L1600 900 L0 900 Z" fill="#1c1917" opacity="0.62"/>
  <path d="M0 740 L220 620 L480 710 L760 590 L1050 720 L1340 610 L1600 710 L1600 900 L0 900 Z" fill="#0c0a09" opacity="0.88"/>
</svg>`;

export const WELCOME_SUNRISE_ARTWORK = `data:image/svg+xml;base64,${
    typeof btoa === 'function' ? btoa(WELCOME_SUNRISE_SVG) : Buffer.from(WELCOME_SUNRISE_SVG, 'utf-8').toString('base64')
}`;

export function makeTextItem(
    id: string,
    name: string,
    opts: {
        content: string;
        x: number;
        y: number;
        width: number;
        height: number;
        fontSize: number;
        fontFamily?: string;
        fontWeight?: string;
        color?: string;
        align?: 'left' | 'center' | 'right';
        zIndex: number;
        letterSpacing?: number;
        lineHeight?: number;
        shadow?: boolean;
    }
): ICanvasItem {
    return {
        id,
        type: 'text',
        name,
        x: opts.x,
        y: opts.y,
        width: opts.width,
        height: opts.height,
        rotation: 0,
        opacity: 1,
        fills: [],
        strokes: [],
        zIndex: opts.zIndex,
        locked: false,
        visible: true,
        text: {
            content: opts.content,
            fontFamily: opts.fontFamily ?? 'Inter',
            fontWeight: opts.fontWeight ?? '700',
            fontSize: opts.fontSize,
            color: opts.color ?? '#f5f2eb',
            resizingMode: 'auto-height',
            alignHorizontal: opts.align ?? 'center',
            alignVertical: 'middle',
            lineHeight: opts.lineHeight ?? 1.2,
            letterSpacing: opts.letterSpacing ?? 0,
            textFills: [{ id: `${id}-fill`, type: 'color', color: opts.color ?? '#f5f2eb', visible: true, opacity: 1, blendMode: 'normal' }],
        },
        effects: opts.shadow === false
            ? []
            : [
                {
                    id: `${id}-shadow`,
                    type: 'drop-shadow',
                    visible: true,
                    x: 0,
                    y: 4,
                    blur: 18,
                    color: 'rgba(0,0,0,0.45)',
                },
            ],
    };
}

export function makeShapeItem(
    id: string,
    name: string,
    opts: {
        shapeType: 'rect' | 'circle' | 'star' | 'polygon';
        x: number;
        y: number;
        width: number;
        height: number;
        color: string;
        opacity?: number;
        borderRadius?: number;
        borderColor?: string;
        borderWidth?: number;
        zIndex: number;
        starPoints?: number;
        innerRadius?: number;
        polygonSides?: number;
    }
): ICanvasItem {
    return {
        id,
        type: 'shape',
        name,
        x: opts.x,
        y: opts.y,
        width: opts.width,
        height: opts.height,
        rotation: 0,
        opacity: opts.opacity ?? 1,
        borderRadius: opts.borderRadius ?? 0,
        fills: [{ id: `${id}-fill`, type: 'color', color: opts.color, visible: true, opacity: 1, blendMode: 'normal' }],
        strokes: opts.borderColor
            ? [{ id: `${id}-stroke`, type: 'color', color: opts.borderColor, visible: true, opacity: 1, blendMode: 'normal' }]
            : [],
        borderColor: opts.borderColor,
        borderWidth: opts.borderWidth ?? 0,
        zIndex: opts.zIndex,
        locked: false,
        visible: true,
        shape: {
            shapeType: opts.shapeType,
            ...(opts.starPoints ? { starPoints: opts.starPoints, starRatio: 0.44 } : {}),
            ...(opts.innerRadius ? { innerRadius: opts.innerRadius } : {}),
            ...(opts.polygonSides ? { polygonSides: opts.polygonSides } : {}),
        },
    };
}
