import type { ICanvasSlide, IStyleLayer } from '@/core/types';
import { getDirectChild, resolveColorNode, resolveDirectFillLayer } from './pptxColorUtils';
import { parseFormatting, BASE_HEIGHT } from './pptxXmlUtils';
import { applyGroupTransform, PptxProcessingContext } from './pptxPictureProcessor';

/**
 * Resolves a border color & width from `<a:tcPr>` cell borders (`lnL`, `lnR`, `lnT`, `lnB`).
 */
function resolveCellBorder(
    tcPr: Element | null,
    slideHeight: number,
    themeColors: Record<string, string>
): { borderColor: string; borderWidth: number } | null {
    if (!tcPr) return null;
    for (const side of ['lnB', 'lnT', 'lnL', 'lnR']) {
        const ln = getDirectChild(tcPr, side);
        if (!ln || getDirectChild(ln, 'noFill')) continue;
        const solidFill = getDirectChild(ln, 'solidFill');
        const color = solidFill ? resolveColorNode(solidFill, themeColors) : null;
        if (color) {
            const wAttr = ln.getAttribute('w');
            const borderWidth = wAttr ? Math.max(1, Math.round((parseInt(wAttr, 10) / slideHeight) * BASE_HEIGHT)) : 1;
            return { borderColor: color, borderWidth };
        }
    }
    return null;
}

/**
 * Converts a PowerPoint `<p:graphicFrame>` containing an `<a:tbl>` table into an aligned grid
 * of editable canvas items preserving column widths, row heights, spans, fills, borders, and text styles.
 */
export function processGraphicFrame(
    graphicFrame: Element,
    baseZ: number,
    slide: ICanvasSlide,
    ctx: PptxProcessingContext
): void {
    const tbl = graphicFrame.getElementsByTagNameNS('*', 'tbl')[0];
    if (!tbl) return;

    const xfrm = getDirectChild(graphicFrame, 'xfrm') || graphicFrame.getElementsByTagNameNS('*', 'xfrm')[0];
    const off = xfrm?.getElementsByTagNameNS('*', 'off')[0];
    const ext = xfrm?.getElementsByTagNameNS('*', 'ext')[0];
    if (!off || !ext) return;

    const mapped = applyGroupTransform(
        parseInt(off.getAttribute('x') || '0', 10),
        parseInt(off.getAttribute('y') || '0', 10),
        parseInt(ext.getAttribute('cx') || '0', 10),
        parseInt(ext.getAttribute('cy') || '0', 10),
        ctx.groupTransform
    );

    const tblGrid = getDirectChild(tbl, 'tblGrid');
    const colEls = tblGrid ? Array.from(tblGrid.children).filter(c => c.localName === 'gridCol') : [];
    const colWidths = colEls.map(c => Math.max(1, parseInt(c.getAttribute('w') || '0', 10)));
    const totalColW = colWidths.reduce((a, b) => a + b, 0) || mapped.wEmu;

    const rowEls = Array.from(tbl.children).filter(c => c.localName === 'tr');
    if (rowEls.length === 0 || colWidths.length === 0) return;

    const rowHeights = rowEls.map(r => Math.max(1, parseInt(r.getAttribute('h') || '0', 10)));
    const totalRowH = rowHeights.reduce((a, b) => a + b, 0) || mapped.hEmu;

    const scaleX = mapped.wEmu / totalColW;
    const scaleY = mapped.hEmu / totalRowH;

    slide.content.canvasItems = slide.content.canvasItems || [];
    let zOffset = 0;

    let curY = mapped.yEmu;
    for (let rIdx = 0; rIdx < rowEls.length; rIdx++) {
        const tr = rowEls[rIdx];
        const rowH = rowHeights[rIdx] * scaleY;
        const cells = Array.from(tr.children).filter(c => c.localName === 'tc');

        let curX = mapped.xEmu;
        for (let cIdx = 0; cIdx < cells.length && cIdx < colWidths.length; cIdx++) {
            const tc = cells[cIdx];
            const colW = colWidths[cIdx] * scaleX;

            // Skip merged continuation cells
            if (tc.getAttribute('hMerge') === '1' || tc.getAttribute('vMerge') === '1') {
                curX += colW;
                continue;
            }

            const gridSpan = Math.max(1, parseInt(tc.getAttribute('gridSpan') || '1', 10));
            const rowSpan = Math.max(1, parseInt(tc.getAttribute('rowSpan') || '1', 10));

            let cellW = 0;
            for (let s = 0; s < gridSpan && cIdx + s < colWidths.length; s++) {
                cellW += colWidths[cIdx + s] * scaleX;
            }
            let cellH = 0;
            for (let s = 0; s < rowSpan && rIdx + s < rowHeights.length; s++) {
                cellH += rowHeights[rIdx + s] * scaleY;
            }

            const xPct = (curX / ctx.slideWidth) * 100;
            const yPct = (curY / ctx.slideHeight) * 100;
            const wPct = (cellW / ctx.slideWidth) * 100;
            const hPct = (cellH / ctx.slideHeight) * 100;

            const tcPr = getDirectChild(tc, 'tcPr');
            const fills: IStyleLayer[] = [];
            const cellFill = resolveDirectFillLayer(tcPr, ctx.themeColors);
            if (cellFill) {
                fills.push(cellFill);
            } else if (rIdx === 0) {
                // Subtle header tint fallback when PowerPoint relies on built-in tableStyleId
                fills.push({
                    id: crypto.randomUUID(),
                    type: 'color',
                    visible: true,
                    opacity: 0.14,
                    blendMode: 'normal',
                    color: ctx.themeColors.accent1 || '#4472C4',
                });
            }

            const border = resolveCellBorder(tcPr, ctx.slideHeight, ctx.themeColors) || {
                borderColor: 'rgba(255, 255, 255, 0.18)',
                borderWidth: 1,
            };

            const txBody = getDirectChild(tc, 'txBody');
            const paras = txBody ? Array.from(txBody.getElementsByTagNameNS('*', 'p')) : [];
            const lines: string[] = [];
            let fontFamily = ctx.themeMinorFont;
            let ptSize = rIdx === 0 ? 18 : 16;
            let textColor: string | null = null;
            let isBold = rIdx === 0;
            let isItalic = false;
            let parsedFirst = false;

            for (const p of paras) {
                let line = '';
                const pPr = getDirectChild(p, 'pPr');
                const defRPr = pPr ? getDirectChild(pPr, 'defRPr') : null;
                for (const node of Array.from(p.childNodes)) {
                    const el = node as Element;
                    if (el.localName === 'r') {
                        const t = el.getElementsByTagNameNS('*', 't')[0]?.textContent || '';
                        line += t;
                        if (t.trim() && !parsedFirst) {
                            const rPr = getDirectChild(el, 'rPr');
                            const fmt = parseFormatting(rPr, defRPr, null, [], ctx.themeMajorFont, ctx.themeMinorFont, ctx.themeColors);
                            if (fmt.rFont) fontFamily = fmt.rFont;
                            if (fmt.rSize) ptSize = fmt.rSize;
                            if (fmt.rColor) textColor = fmt.rColor;
                            if (rPr?.getAttribute('b') !== null) isBold = fmt.rBold;
                            isItalic = fmt.rItalic;
                            parsedFirst = true;
                        }
                    } else if (el.localName === 'br') {
                        line += '\n';
                    }
                }
                lines.push(line);
            }

            const cellText = lines.join('\n').trim();
            const firstAlgn = paras[0]?.getElementsByTagNameNS('*', 'pPr')[0]?.getAttribute('algn');
            const alignHorizontal: 'left' | 'center' | 'right' | 'justify' =
                firstAlgn === 'ctr' ? 'center' : firstAlgn === 'r' ? 'right' : firstAlgn === 'just' ? 'justify' : 'left';
            const scaledFontSize = Math.max(12, Math.round(ptSize * (BASE_HEIGHT / ctx.slideHeightPt)));
            const resolvedColor = textColor || ctx.themeColors.tx1 || ctx.themeColors.dk1 || '#FFFFFF';

            slide.content.canvasItems.push({
                id: crypto.randomUUID(),
                type: 'text',
                x: xPct + wPct / 2,
                y: yPct + hPct / 2,
                width: wPct,
                height: hPct,
                rotation: 0,
                zIndex: baseZ + (++zOffset) * 0.001,
                pivotX: 50,
                pivotY: 50,
                locked: false,
                visible: true,
                fills,
                strokes: [],
                borderColor: border.borderColor,
                borderWidth: border.borderWidth,
                text: {
                    content: cellText || ' ',
                    fontFamily,
                    fontWeight: isBold ? 'bold' : 'normal',
                    fontSize: scaledFontSize,
                    color: resolvedColor,
                    textFills: [{ id: crypto.randomUUID(), type: 'color', visible: true, opacity: 1, blendMode: 'normal', color: resolvedColor }],
                    resizingMode: 'fixed',
                    alignHorizontal,
                    alignVertical: 'middle',
                    isBold,
                    isItalic,
                    isUnderline: false,
                    isStrikethrough: false,
                },
            });

            curX += colW;
        }
        curY += rowH;
    }
}
