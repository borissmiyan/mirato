import { getDirectChild, resolveColorNode } from './pptxColorUtils';

const BASE_WIDTH = 1920;
export const BASE_HEIGHT = 1080;

/**
 * Retrieves attribute value in an XML namespace-agnostic manner.
 */
export function getAttr(el: Element | null | undefined, attrName: string): string | null {
    if (!el) return null;
    const namespaces = [
        'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
        'http://schemas.openxmlformats.org/drawingml/2006/main',
        'http://schemas.openxmlformats.org/presentationml/2006/main'
    ];
    for (const ns of namespaces) {
        const val = el.getAttributeNS(ns, attrName);
        if (val !== null && val !== '') return val;
    }
    return el.getAttribute(attrName) ||
        el.getAttribute(`r:${attrName}`) ||
        el.getAttribute(`p:${attrName}`) ||
        el.getAttribute(`a:${attrName}`);
}

/**
 * Resolves color from a direct `<a:solidFill>` child (or direct color node inside `<a:fontRef>`),
 * respecting `<a:noFill/>` and DrawingML color transforms (`lumMod`, `lumOff`, `tint`, `shade`, `alpha`).
 */
export function resolveColor(element: Element | undefined | null, themeColors: Record<string, string>): string | null {
    if (!element) return null;
    if (getDirectChild(element, 'noFill')) return null;

    const directSolidFill = getDirectChild(element, 'solidFill');
    if (directSolidFill) {
        return resolveColorNode(directSolidFill, themeColors);
    }

    // Support direct color child nodes (e.g. inside `<a:fontRef>` or `<p:bgRef>`)
    if (
        getDirectChild(element, 'srgbClr')
        || getDirectChild(element, 'schemeClr')
        || getDirectChild(element, 'prstClr')
        || getDirectChild(element, 'sysClr')
    ) {
        return resolveColorNode(element, themeColors);
    }

    return null;
}

/**
 * Resolves fontRef style color defined on shape level.
 */
export function resolveShapeStyleColor(sp: Element, themeColors: Record<string, string>): string | null {
    const style = getDirectChild(sp, 'style') || sp.getElementsByTagNameNS('*', 'style')[0];
    if (!style) return null;
    const fontRef = getDirectChild(style, 'fontRef') || style.getElementsByTagNameNS('*', 'fontRef')[0];
    return fontRef ? resolveColor(fontRef, themeColors) : null;
}

/**
 * Extracts border outline stroke styling from spPr line elements.
 */
export function resolveBorder(
    spPrEl: Element | null | undefined,
    slideHeight: number,
    baseHeight: number,
    themeColors: Record<string, string>
): { borderColor: string; borderWidth: number } | null {
    if (!spPrEl) return null;
    const ln = getDirectChild(spPrEl, 'ln') || spPrEl.getElementsByTagNameNS('*', 'ln')[0];
    if (!ln || getDirectChild(ln, 'noFill')) return null;
    const wAttr = ln.getAttribute('w');
    const borderWidth = wAttr ? Math.max(1, Math.round((parseInt(wAttr, 10) / slideHeight) * baseHeight)) : 1;
    const borderColor = resolveColor(ln, themeColors);
    if (!borderColor) return null;
    return { borderColor, borderWidth };
}

/**
 * Extracts the paragraph properties (`<a:lvlNpPr>` / `<a:defPPr>`) from slideMaster `<p:txStyles>`
 * (`titleStyle` / `bodyStyle` / `otherStyle`) for a given placeholder type, optional idx, and paragraph level.
 */
export function resolveMasterTextStylePPr(
    masterDoc: Document | null,
    phType: string | null | undefined,
    level: number = 0,
    phIdx?: string | null
): Element | null {
    if (!masterDoc) return null;
    const txStyles = masterDoc.getElementsByTagNameNS('*', 'txStyles')[0];
    if (!txStyles) return null;

    const norm = (phType || '').toLowerCase();
    const styleTag = (norm === 'title' || norm === 'ctrtitle')
        ? 'titleStyle'
        : (norm === 'body' || norm === 'subtitle' || norm === 'obj' || (!norm && Boolean(phIdx)))
            ? 'bodyStyle'
            : 'otherStyle';

    const styleEl = getDirectChild(txStyles, styleTag) || txStyles.getElementsByTagNameNS('*', styleTag)[0];
    if (!styleEl) return null;

    const lvlNum = Math.max(1, Math.min(9, level + 1));
    return getDirectChild(styleEl, `lvl${lvlNum}pPr`)
        || getDirectChild(styleEl, 'lvl1pPr')
        || getDirectChild(styleEl, 'defPPr');
}

/**
 * Extracts the default run properties (`<a:defRPr>`) from slideMaster `<p:txStyles>`
 * (`titleStyle` / `bodyStyle` / `otherStyle`) for a given placeholder type and paragraph level.
 */
export function resolveMasterTextStyleRPr(
    masterDoc: Document | null,
    phType: string | null | undefined,
    level: number = 0,
    phIdx?: string | null
): Element | null {
    const lvlEl = resolveMasterTextStylePPr(masterDoc, phType, level, phIdx);
    return lvlEl ? getDirectChild(lvlEl, 'defRPr') : null;
}

export interface ParsedFormatting {
    rBold: boolean;
    rItalic: boolean;
    rUnderline: boolean;
    rStrike: boolean;
    rColor: string | null;
    rSize: number | null;
    rFont: string | null;
    rCap: 'all' | 'small' | 'none' | null;
}

/**
 * Resolves hierarchical font styling and formatting flags from runs, paragraph defaults,
 * placeholder inheritance, and slide master txStyles — ensuring explicit run-level flags
 * are never overwritten by inherited parent defaults.
 */
export function parseFormatting(
    rPr: Element | null,
    defRPr: Element | null,
    endParaRPr: Element | null,
    inheritedSps: Element[],
    themeMajorFont: string,
    themeMinorFont: string,
    themeColors: Record<string, string>,
    masterTxStyleRPr: Element | null = null
): ParsedFormatting {
    let rBold: boolean | null = null;
    let rItalic: boolean | null = null;
    let rUnderline: boolean | null = null;
    let rStrike: boolean | null = null;
    let rColor: string | null = null;
    let rSize: number | null = null;
    let rFont: string | null = null;
    let rCap: 'all' | 'small' | 'none' | null = null;

    const checkEl = (el: Element | null | undefined) => {
        if (!el) return;

        if (rBold === null) {
            const b = el.getAttribute('b');
            if (b === '1' || b === 'true') rBold = true;
            else if (b === '0' || b === 'false') rBold = false;
        }

        if (rItalic === null) {
            const i = el.getAttribute('i');
            if (i === '1' || i === 'true') rItalic = true;
            else if (i === '0' || i === 'false') rItalic = false;
        }

        if (rUnderline === null) {
            const u = el.getAttribute('u');
            if (u && u !== 'none') rUnderline = true;
            else if (u === 'none') rUnderline = false;
        }

        if (rStrike === null) {
            const strike = el.getAttribute('strike');
            if (strike && strike !== 'noStrike') rStrike = true;
            else if (strike === 'noStrike') rStrike = false;
        }

        if (rCap === null) {
            const cap = el.getAttribute('cap');
            if (cap === 'all' || cap === 'small' || cap === 'none') {
                rCap = cap;
            }
        }

        if (rSize === null) {
            const sz = el.getAttribute('sz');
            if (sz) {
                const parsed = parseInt(sz, 10) / 100;
                if (Number.isFinite(parsed) && parsed > 0) rSize = parsed;
            }
        }

        if (rFont === null) {
            const fontEl = getDirectChild(el, 'latin')
                || getDirectChild(el, 'cs')
                || getDirectChild(el, 'ea')
                || el.getElementsByTagNameNS('*', 'latin')[0];
            const typeface = fontEl?.getAttribute('typeface');
            if (typeface) {
                if (typeface.startsWith('+mj')) {
                    rFont = themeMajorFont;
                } else if (typeface.startsWith('+mn')) {
                    rFont = themeMinorFont;
                } else {
                    rFont = typeface;
                }
            }
        }

        if (rColor === null) {
            rColor = resolveColor(el, themeColors);
        }
    };

    // Strict specificity order: run -> paragraph default -> endPara -> layout/master placeholders -> master txStyles
    checkEl(rPr);
    checkEl(defRPr);
    checkEl(endParaRPr);

    for (const sp of inheritedSps) {
        const inheritedTxBody = sp.getElementsByTagNameNS('*', 'txBody')[0];
        if (inheritedTxBody) {
            const lstStyle = getDirectChild(inheritedTxBody, 'lstStyle');
            const lvl1 = lstStyle ? getDirectChild(lstStyle, 'lvl1pPr') : null;
            checkEl(lvl1 ? getDirectChild(lvl1, 'defRPr') : null);

            const bodyPara = inheritedTxBody.getElementsByTagNameNS('*', 'p')[0];
            const bodyDefRPr = bodyPara?.getElementsByTagNameNS('*', 'pPr')[0]?.getElementsByTagNameNS('*', 'defRPr')[0];
            checkEl(bodyDefRPr);

            const bodyRPr = bodyPara?.getElementsByTagNameNS('*', 'rPr')[0];
            checkEl(bodyRPr);
        }
        if (rColor === null) {
            rColor = resolveShapeStyleColor(sp, themeColors);
        }
    }

    checkEl(masterTxStyleRPr);

    return {
        rBold: rBold ?? false,
        rItalic: rItalic ?? false,
        rUnderline: rUnderline ?? false,
        rStrike: rStrike ?? false,
        rColor,
        rSize,
        rFont,
        rCap,
    };
}
