import type { ICanvasSlide } from '@/core/types';
import { resolveBorder, BASE_HEIGHT } from './pptxXmlUtils';
import { getDirectChild } from './pptxColorUtils';
import { applyGroupTransform, PptxProcessingContext } from './pptxPictureProcessor';

/**
 * Converts a PowerPoint `<p:cxnSp>` (connector / diagonal decorative line) into a native vector path item.
 */
export function processConnector(
    cxnSp: Element,
    index: number,
    slide: ICanvasSlide,
    ctx: PptxProcessingContext
): void {
    const spPr = getDirectChild(cxnSp, 'spPr') || cxnSp.getElementsByTagNameNS('*', 'spPr')[0];
    const xfrm = spPr?.getElementsByTagNameNS('*', 'xfrm')[0];
    const off = xfrm?.getElementsByTagNameNS('*', 'off')[0];
    const ext = xfrm?.getElementsByTagNameNS('*', 'ext')[0];
    if (!off || !ext) return;

    const border = resolveBorder(spPr, ctx.slideHeight, BASE_HEIGHT, ctx.themeColors);
    if (!border) return;

    const mapped = applyGroupTransform(
        parseInt(off.getAttribute('x') || '0', 10),
        parseInt(off.getAttribute('y') || '0', 10),
        parseInt(ext.getAttribute('cx') || '0', 10),
        parseInt(ext.getAttribute('cy') || '0', 10),
        ctx.groupTransform
    );

    const x = (mapped.xEmu / ctx.slideWidth) * 100;
    const y = (mapped.yEmu / ctx.slideHeight) * 100;
    const w = Math.max(0.2, (mapped.wEmu / ctx.slideWidth) * 100);
    const h = Math.max(0.2, (mapped.hEmu / ctx.slideHeight) * 100);
    const rot = parseInt(xfrm?.getAttribute('rot') || '0', 10);
    const flipH = xfrm?.getAttribute('flipH') === '1' || xfrm?.getAttribute('flipH') === 'true';
    const flipV = xfrm?.getAttribute('flipV') === '1' || xfrm?.getAttribute('flipV') === 'true';
    const isReverseDiag = flipH !== flipV;

    slide.content.canvasItems = slide.content.canvasItems || [];
    slide.content.canvasItems.push({
        id: crypto.randomUUID(),
        type: 'path',
        x: x + w / 2,
        y: y + h / 2,
        width: w,
        height: h,
        rotation: rot / 60000,
        zIndex: index,
        pivotX: 50,
        pivotY: 50,
        locked: false,
        visible: true,
        fills: [],
        strokes: [{
            id: crypto.randomUUID(),
            type: 'color',
            visible: true,
            opacity: 1,
            blendMode: 'normal',
            color: border.borderColor,
            width: border.borderWidth,
        }],
        path: {
            isClosed: false,
            nodes: isReverseDiag
                ? [{ id: crypto.randomUUID(), x: 100, y: 0, isCorner: true }, { id: crypto.randomUUID(), x: 0, y: 100, isCorner: true }]
                : [{ id: crypto.randomUUID(), x: 0, y: 0, isCorner: true }, { id: crypto.randomUUID(), x: 100, y: 100, isCorner: true }],
        },
    });
}
