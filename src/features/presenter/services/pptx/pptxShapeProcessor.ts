import type { ICanvasSlide, IStyleLayer } from '@/core/types';
import {
    resolveShapeStyleColor,
    resolveBorder,
    parseFormatting,
    resolveMasterTextStylePPr,
    resolveMasterTextStyleRPr,
    BASE_HEIGHT,
} from './pptxXmlUtils';
import { getDirectChild, resolveDirectFillLayer } from './pptxColorUtils';
import { getInheritedShape } from './pptxShapeInheritance';
import { applyGroupTransform, processPic, PptxProcessingContext } from './pptxPictureProcessor';

function escapeHtml(text: string): string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function mapPresetGeometry(prst?: string | null): { shapeType: 'rect' | 'circle' | 'triangle' | 'diamond' | 'star'; cornerRadius?: number } {
    const p = (prst || '').toLowerCase();
    if (p === 'ellipse' || p === 'oval') return { shapeType: 'circle' };
    if (p === 'triangle' || p === 'rtriangle' || p === 'rttriangle') return { shapeType: 'triangle' };
    if (p === 'diamond') return { shapeType: 'diamond' };
    if (p.startsWith('star')) return { shapeType: 'star' };
    if (p === 'roundrect' || p === 'round1rect' || p === 'round2samerect') {
        return { shapeType: 'rect', cornerRadius: 16 };
    }
    return { shapeType: 'rect' };
}

interface ParsedRun {
    text: string;
    bold: boolean;
    italic: boolean;
    underline: boolean;
    strike: boolean;
    color: string | null;
    sizePt: number | null;
    font: string | null;
    cap: 'all' | 'small' | 'none' | null;
}

interface ParsedParagraph {
    algn: 'left' | 'center' | 'right' | 'justify' | null;
    runs: ParsedRun[];
}

function mapPptxAlign(algn?: string | null): 'left' | 'center' | 'right' | 'justify' | null {
    if (algn === 'ctr') return 'center';
    if (algn === 'l') return 'left';
    if (algn === 'r') return 'right';
    if (algn === 'just') return 'justify';
    return null;
}

/**
 * In dark PowerPoint themes (e.g. "Slice" where clrMap has `bg1="dk1" tx1="lt1"`),
 * authors picking "White, Background 1" from the UI palette emit `<a:schemeClr val="bg1"/>`
 * on text runs, expecting white (`lt1`) against the non-white slide background.
 */
function hasDirectBg1TextColor(rPr: Element | null | undefined): boolean {
    if (!rPr) return false;
    const solidFill = getDirectChild(rPr, 'solidFill');
    if (!solidFill) return false;
    const schemeClr = getDirectChild(solidFill, 'schemeClr');
    return schemeClr?.getAttribute('val') === 'bg1';
}

function isDarkClrMapInvertedBg1(themeColors: Record<string, string>, slide: ICanvasSlide): boolean {
    const bg1 = (themeColors['bg1'] || '').toUpperCase();
    const tx1 = (themeColors['tx1'] || '').toUpperCase();
    if (bg1 !== '#000000' || tx1 !== '#FFFFFF') return false;
    const firstBg = slide.backgroundOverride?.[0];
    if (!firstBg) return true;
    return firstBg.type !== 'color' || (firstBg.color || '').toUpperCase() !== '#FFFFFF';
}

/**
 * Converts a PowerPoint shape (text box or filled/stroked vector shape) into canvas items.
 */
export async function processShape(
    sp: Element,
    index: number,
    slide: ICanvasSlide,
    ctx: PptxProcessingContext
): Promise<void> {
    const spPr = getDirectChild(sp, 'spPr') || sp.getElementsByTagNameNS('*', 'spPr')[0];
    const directBlipFill = spPr ? getDirectChild(spPr, 'blipFill') : null;
    if (directBlipFill) {
        await processPic(sp, index, slide, ctx);
        return;
    }

    const nvPr = sp.getElementsByTagNameNS('*', 'nvPr')[0];
    const ph = nvPr?.getElementsByTagNameNS('*', 'ph')[0];
    const phType = ph?.getAttribute('type');
    const phIdx = ph?.getAttribute('idx');

    let xfrm = spPr?.getElementsByTagNameNS('*', 'xfrm')[0];

    if ((!xfrm || !xfrm.getElementsByTagNameNS('*', 'off')[0] || !xfrm.getElementsByTagNameNS('*', 'ext')[0]) && ph) {
        const layoutSp = getInheritedShape(phType, phIdx, ctx.layoutDoc);
        if (layoutSp) {
            const lSpPr = layoutSp.getElementsByTagNameNS('*', 'spPr')[0];
            const lXfrm = lSpPr?.getElementsByTagNameNS('*', 'xfrm')[0];
            if (lXfrm && lXfrm.getElementsByTagNameNS('*', 'off')[0] && lXfrm.getElementsByTagNameNS('*', 'ext')[0]) {
                xfrm = lXfrm;
            }
        }
        if (!xfrm) {
            const masterSp = getInheritedShape(phType, phIdx, ctx.masterDoc);
            if (masterSp) {
                const mSpPr = masterSp.getElementsByTagNameNS('*', 'spPr')[0];
                const mXfrm = mSpPr?.getElementsByTagNameNS('*', 'xfrm')[0];
                if (mXfrm && mXfrm.getElementsByTagNameNS('*', 'off')[0] && mXfrm.getElementsByTagNameNS('*', 'ext')[0]) {
                    xfrm = mXfrm;
                }
            }
        }
    }

    const inheritedSps: Element[] = [];
    if (ph) {
        const layoutSp = getInheritedShape(phType, phIdx, ctx.layoutDoc);
        if (layoutSp) inheritedSps.push(layoutSp);
        const masterSp = getInheritedShape(phType, phIdx, ctx.masterDoc);
        if (masterSp) inheritedSps.push(masterSp);
    }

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

    const x = (mapped.xEmu / ctx.slideWidth) * 100;
    const y = (mapped.yEmu / ctx.slideHeight) * 100;
    const w = (mapped.wEmu / ctx.slideWidth) * 100;
    const h = (mapped.hEmu / ctx.slideHeight) * 100;
    const rot = parseInt(xfrm?.getAttribute('rot') || '0', 10);

    // Resolve shape fills (solidFill or gradFill, never leaking from <a:ln>)
    const fills: IStyleLayer[] = [];
    const directFill = resolveDirectFillLayer(spPr, ctx.themeColors);
    if (directFill) fills.push(directFill);

    // Resolve border stroke
    let border: { borderColor: string; borderWidth: number } | null = null;
    const spPrs = [spPr];
    for (const isp of inheritedSps) {
        spPrs.push(isp.getElementsByTagNameNS('*', 'spPr')[0]);
    }
    for (const pr of spPrs) {
        if (pr) {
            border = resolveBorder(pr, ctx.slideHeight, BASE_HEIGHT, ctx.themeColors);
            if (border) break;
        }
    }

    const txBody = sp.getElementsByTagNameNS('*', 'txBody')[0];
    const paragraphs = txBody ? Array.from(txBody.getElementsByTagNameNS('*', 'p')) : [];

    // Check normAutofit fontScale (e.g. fontScale="80000" -> 0.8x)
    const bodyPr = txBody?.getElementsByTagNameNS('*', 'bodyPr')[0];
    const normAutofit = bodyPr ? getDirectChild(bodyPr, 'normAutofit') : null;
    const fontScaleAttr = normAutofit?.getAttribute('fontScale');
    const fontScale = fontScaleAttr ? Math.max(0.25, Math.min(2, parseInt(fontScaleAttr, 10) / 100000)) : 1;

    const isTitlePlaceholder = phType?.toLowerCase() === 'title' || phType?.toLowerCase() === 'ctrtitle';
    const defaultFont = isTitlePlaceholder ? ctx.themeMajorFont : ctx.themeMinorFont;
    const defaultPtSize = isTitlePlaceholder ? 44 : 18;

    const parsedParagraphs: ParsedParagraph[] = [];
    const listCounters = new Map<number, number>();
    const invertDarkBg1Text = isDarkClrMapInvertedBg1(ctx.themeColors, slide);
    let hasAnyText = false;

    for (const para of paragraphs) {
        const pPr = getDirectChild(para, 'pPr') || para.getElementsByTagNameNS('*', 'pPr')[0];
        const lvl = parseInt(pPr?.getAttribute('lvl') || '0', 10) || 0;
        const defRPr = pPr ? getDirectChild(pPr, 'defRPr') : null;
        const endParaRPr = getDirectChild(para, 'endParaRPr');
        const masterRPr = resolveMasterTextStyleRPr(ctx.masterDoc, phType, lvl, phIdx);
        const masterPPr = resolveMasterTextStylePPr(ctx.masterDoc, phType, lvl, phIdx);

        // Per-paragraph horizontal alignment (direct pPr -> inherited layout/master placeholder -> master txStyles)
        let paraAlgnAttr = pPr?.getAttribute('algn') || null;
        if (!paraAlgnAttr) {
            for (const isp of inheritedSps) {
                const ispPara = isp.getElementsByTagNameNS('*', 'p')[0];
                paraAlgnAttr = ispPara?.getElementsByTagNameNS('*', 'pPr')[0]?.getAttribute('algn') || null;
                if (paraAlgnAttr) break;
            }
        }
        if (!paraAlgnAttr) {
            paraAlgnAttr = masterPPr?.getAttribute('algn') || null;
        }

        // Resolve PowerPoint list bullet / auto-numbering markers
        let bulletPrefix = '';
        if (pPr && !getDirectChild(pPr, 'buNone')) {
            const buChar = getDirectChild(pPr, 'buChar');
            const buAutoNum = getDirectChild(pPr, 'buAutoNum');
            if (buChar) {
                const ch = buChar.getAttribute('char') || '•';
                bulletPrefix = `${ch} `;
            } else if (buAutoNum) {
                const startAt = parseInt(buAutoNum.getAttribute('startAt') || '1', 10) || 1;
                const nextNum = (listCounters.get(lvl) ?? (startAt - 1)) + 1;
                listCounters.set(lvl, nextNum);
                const numType = buAutoNum.getAttribute('type') || 'arabicPeriod';
                bulletPrefix = numType.includes('ParenR') ? `${nextNum}) ` : `${nextNum}. `;
            }
        }

        const paraRuns: ParsedRun[] = [];
        for (const node of Array.from(para.childNodes)) {
            const el = node as Element;
            if (el.localName === 'r') {
                const t = el.getElementsByTagNameNS('*', 't')[0]?.textContent || '';
                if (!t) continue;
                if (t.trim()) hasAnyText = true;
                const rPr = getDirectChild(el, 'rPr') || el.getElementsByTagNameNS('*', 'rPr')[0];
                const fmt = parseFormatting(
                    rPr,
                    defRPr,
                    endParaRPr,
                    inheritedSps,
                    ctx.themeMajorFont,
                    ctx.themeMinorFont,
                    ctx.themeColors,
                    masterRPr
                );
                let runColor = fmt.rColor;
                if (invertDarkBg1Text && hasDirectBg1TextColor(rPr)) {
                    runColor = ctx.themeColors['lt1'] || '#FFFFFF';
                }
                if (!runColor) {
                    runColor = resolveShapeStyleColor(sp, ctx.themeColors);
                    for (const isp of inheritedSps) {
                        if (!runColor) runColor = resolveShapeStyleColor(isp, ctx.themeColors);
                    }
                }
                const rawRunText = bulletPrefix && paraRuns.length === 0 ? `${bulletPrefix}${t}` : t;
                if (bulletPrefix && paraRuns.length === 0) bulletPrefix = '';
                const runText = fmt.rCap === 'all' ? rawRunText.toUpperCase() : rawRunText;
                paraRuns.push({
                    text: runText,
                    bold: fmt.rBold,
                    italic: fmt.rItalic,
                    underline: fmt.rUnderline,
                    strike: fmt.rStrike,
                    color: runColor,
                    sizePt: fmt.rSize,
                    font: fmt.rFont,
                    cap: fmt.rCap,
                });
            } else if (el.localName === 'br') {
                paraRuns.push({
                    text: '\n',
                    bold: false,
                    italic: false,
                    underline: false,
                    strike: false,
                    color: null,
                    sizePt: null,
                    font: null,
                    cap: null,
                });
            }
        }
        parsedParagraphs.push({
            algn: mapPptxAlign(paraAlgnAttr),
            runs: paraRuns,
        });
    }

    slide.content.canvasItems = slide.content.canvasItems || [];

    // Pure decorative vector shape (cards, callouts, bars, circles) without text
    if (!hasAnyText) {
        if (fills.length === 0 && !border) return;
        const prstGeom = spPr ? getDirectChild(spPr, 'prstGeom') : null;
        const { shapeType, cornerRadius } = mapPresetGeometry(prstGeom?.getAttribute('prst'));
        slide.content.canvasItems.push({
            id: crypto.randomUUID(),
            type: 'shape',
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
            fills,
            strokes: [],
            ...(border ? { borderColor: border.borderColor, borderWidth: border.borderWidth } : {}),
            shape: {
                shapeType,
                ...(cornerRadius ? { cornerRadius } : {}),
            },
        });
        return;
    }

    // Vertical Anchor
    let anchor = bodyPr?.getAttribute('anchor');
    if (!anchor) {
        for (const isp of inheritedSps) {
            const ispBodyPr = isp.getElementsByTagNameNS('*', 'bodyPr')[0];
            anchor = ispBodyPr?.getAttribute('anchor');
            if (anchor) break;
        }
    }
    let alignVertical: 'top' | 'middle' | 'bottom' = 'middle';
    if (anchor === 't') alignVertical = 'top';
    if (anchor === 'b') alignVertical = 'bottom';

    // Horizontal Alignment (first non-empty paragraph or first paragraph)
    const firstNonEmptyPara = parsedParagraphs.find(p => p.runs.some(r => r.text.trim().length > 0)) || parsedParagraphs[0];
    const alignHorizontal: 'left' | 'center' | 'right' | 'justify' = firstNonEmptyPara?.algn || 'left';

    // Base block style comes from the first non-whitespace run
    const allNonEmptyRuns = parsedParagraphs.flatMap(p => p.runs).filter(r => r.text.trim().length > 0);
    const primaryRun = allNonEmptyRuns[0];

    const fontFamily = primaryRun?.font || defaultFont;
    const ptSize = (primaryRun?.sizePt || defaultPtSize) * fontScale;
    const scaledFontSize = Math.max(10, Math.round(ptSize * (BASE_HEIGHT / ctx.slideHeightPt)));
    const textColor = primaryRun?.color || ctx.themeColors['tx1'] || ctx.themeColors['dk1'] || '#000000';
    const isBold = primaryRun?.bold ?? false;
    const isItalic = primaryRun?.italic ?? false;
    const isUnderline = primaryRun?.underline ?? false;
    const isStrikethrough = primaryRun?.strike ?? false;

    const hasMixedAlign = parsedParagraphs.some(
        p => p.runs.some(r => r.text.trim().length > 0) && p.algn && p.algn !== alignHorizontal
    );

    // Detect if any run differs from the primary run; if not, keep clean plain text
    const hasMixedInlineStyles = hasMixedAlign || allNonEmptyRuns.some(r =>
        r.bold !== isBold
        || r.italic !== isItalic
        || r.underline !== isUnderline
        || r.strike !== isStrikethrough
        || (r.color && r.color !== textColor)
        || (r.font && r.font !== fontFamily)
        || (r.sizePt && Math.abs(r.sizePt * fontScale - ptSize) >= 1)
    );

    const contentLines = parsedParagraphs.map(para => {
        const { runs, algn } = para;
        if (!hasMixedInlineStyles) {
            return runs.map(r => r.text).join('');
        }
        const innerHtml = runs.map(r => {
            if (r.text === '\n') return '<br>';
            const escaped = escapeHtml(r.text);
            const styles: string[] = [];
            if (r.color && r.color !== textColor) styles.push(`color:${r.color}`);
            if (r.font && r.font !== fontFamily) styles.push(`font-family:"${r.font.replace(/"/g, '')}"`);
            if (r.sizePt && Math.abs(r.sizePt * fontScale - ptSize) >= 1) {
                const runPx = Math.max(10, Math.round(r.sizePt * fontScale * (BASE_HEIGHT / ctx.slideHeightPt)));
                styles.push(`font-size:${runPx}px`);
            }
            if (r.bold !== isBold) styles.push(`font-weight:${r.bold ? '700' : '400'}`);
            if (r.italic !== isItalic) styles.push(`font-style:${r.italic ? 'italic' : 'normal'}`);
            const decos: string[] = [];
            if (r.underline && !isUnderline) decos.push('underline');
            if (r.strike && !isStrikethrough) decos.push('line-through');
            if (decos.length > 0) styles.push(`text-decoration:${decos.join(' ')}`);
            return styles.length > 0 ? `<span style="${styles.join(';')}">${escaped}</span>` : escaped;
        }).join('');

        if (hasMixedAlign) {
            const pAlign = algn || alignHorizontal;
            return `<div style="text-align:${pAlign}">${innerHtml || '<br>'}</div>`;
        }
        return innerHtml;
    });

    const fullText = hasMixedAlign
        ? contentLines.join('')
        : (hasMixedInlineStyles ? contentLines.join('<br>') : contentLines.join('\n'));

    slide.content.canvasItems.push({
        id: crypto.randomUUID(),
        type: 'text',
        x: x + w / 2, y: y + h / 2,
        width: w, height: h,
        rotation: rot / 60000,
        zIndex: index,
        pivotX: 50, pivotY: 50,
        locked: false, visible: true,
        fills, strokes: [],
        ...(border ? { borderColor: border.borderColor, borderWidth: border.borderWidth } : {}),
        text: {
            content: fullText,
            fontFamily,
            fontWeight: isBold ? 'bold' : 'normal',
            fontSize: scaledFontSize || 32,
            color: textColor,
            textFills: [{ id: crypto.randomUUID(), type: 'color', visible: true, opacity: 1, blendMode: 'normal', color: textColor }],
            resizingMode: 'fixed',
            alignHorizontal,
            alignVertical,
            isBold,
            isItalic,
            isUnderline,
            isStrikethrough,
        }
    });
}
