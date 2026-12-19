import type { IStyleLayer } from '@/core/types';

/**
 * Returns the first direct child element matching `localName` (namespace-agnostic).
 * Unlike `getElementsByTagNameNS`, this never descends into nested `<a:ln>` or `<a:effectLst>`.
 */
export function getDirectChild(parent: Element | null | undefined, localName: string): Element | null {
    if (!parent) return null;
    for (let i = 0; i < parent.children.length; i++) {
        const child = parent.children[i];
        if (child.localName === localName) return child;
    }
    return null;
}

const PRESET_COLORS: Record<string, string> = {
    white: '#FFFFFF',
    black: '#000000',
    red: '#FF0000',
    green: '#008000',
    blue: '#0000FF',
    yellow: '#FFFF00',
    orange: '#FFA500',
    gray: '#808080',
    grey: '#808080',
    silver: '#C0C0C0',
    navy: '#000080',
    teal: '#008080',
    purple: '#800080',
    maroon: '#800000',
    cyan: '#00FFFF',
    magenta: '#FF00FF',
};

function clampByte(n: number): number {
    return Math.max(0, Math.min(255, Math.round(n)));
}

function hexToRgb(hex: string): [number, number, number] {
    const clean = hex.replace('#', '');
    const full = clean.length === 3
        ? clean.split('').map(c => c + c).join('')
        : clean.padEnd(6, '0').slice(0, 6);
    const num = parseInt(full, 16);
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
    return '#' + [r, g, b].map(v => clampByte(v).toString(16).padStart(2, '0')).join('').toUpperCase();
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;
    if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
        else if (max === gn) h = (bn - rn) / d + 2;
        else h = (rn - gn) / d + 4;
        h /= 6;
    }
    return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
    if (s === 0) {
        const v = clampByte(l * 255);
        return [v, v, v];
    }
    const hue2rgb = (p: number, q: number, t: number) => {
        let tt = t;
        if (tt < 0) tt += 1;
        if (tt > 1) tt -= 1;
        if (tt < 1 / 6) return p + (q - p) * 6 * tt;
        if (tt < 1 / 2) return q;
        if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
        return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    return [
        clampByte(hue2rgb(p, q, h + 1 / 3) * 255),
        clampByte(hue2rgb(p, q, h) * 255),
        clampByte(hue2rgb(p, q, h - 1 / 3) * 255),
    ];
}

/**
 * Applies DrawingML color transforms (`tint`, `shade`, `lumMod`, `lumOff`, `alpha`)
 * attached as child elements of `<a:srgbClr>` or `<a:schemeClr>`.
 */
export function applyColorTransforms(baseHex: string, colorEl: Element): string {
    let [r, g, b] = hexToRgb(baseHex);
    let alpha = 1;
    let modified = false;

    const lumModEl = getDirectChild(colorEl, 'lumMod');
    const lumOffEl = getDirectChild(colorEl, 'lumOff');
    if (lumModEl || lumOffEl) {
        const [h, s, l] = rgbToHsl(r, g, b);
        const mod = lumModEl ? parseInt(lumModEl.getAttribute('val') || '100000', 10) / 100000 : 1;
        const off = lumOffEl ? parseInt(lumOffEl.getAttribute('val') || '0', 10) / 100000 : 0;
        const nextL = Math.max(0, Math.min(1, l * mod + off));
        [r, g, b] = hslToRgb(h, s, nextL);
        modified = true;
    }

    const tintEl = getDirectChild(colorEl, 'tint');
    if (tintEl) {
        const t = parseInt(tintEl.getAttribute('val') || '100000', 10) / 100000;
        r = r * t + 255 * (1 - t);
        g = g * t + 255 * (1 - t);
        b = b * t + 255 * (1 - t);
        modified = true;
    }

    const shadeEl = getDirectChild(colorEl, 'shade');
    if (shadeEl) {
        const sh = parseInt(shadeEl.getAttribute('val') || '100000', 10) / 100000;
        r *= sh;
        g *= sh;
        b *= sh;
        modified = true;
    }

    const alphaEl = getDirectChild(colorEl, 'alpha');
    if (alphaEl) {
        alpha = Math.max(0, Math.min(1, parseInt(alphaEl.getAttribute('val') || '100000', 10) / 100000));
    }

    if (alpha < 0.999) {
        return `rgba(${clampByte(r)}, ${clampByte(g)}, ${clampByte(b)}, ${Number(alpha.toFixed(3))})`;
    }
    return modified ? rgbToHex(r, g, b) : baseHex;
}

/**
 * Resolves a color element (`srgbClr`, `schemeClr`, `prstClr`, `sysClr`) directly inside `container`.
 */
export function resolveColorNode(container: Element | null | undefined, themeColors: Record<string, string>): string | null {
    if (!container) return null;

    const srgbClr = getDirectChild(container, 'srgbClr') || container.getElementsByTagNameNS('*', 'srgbClr')[0];
    if (srgbClr) {
        const val = srgbClr.getAttribute('val');
        return val ? applyColorTransforms(`#${val}`, srgbClr) : null;
    }

    const schemeClr = getDirectChild(container, 'schemeClr') || container.getElementsByTagNameNS('*', 'schemeClr')[0];
    if (schemeClr) {
        const val = schemeClr.getAttribute('val');
        if (!val) return null;
        const fallbacks: Record<string, string> = {
            bg1: '#FFFFFF', lt1: '#FFFFFF', bg2: '#F3F3F3', lt2: '#F3F3F3',
            tx1: '#000000', dk1: '#000000', tx2: '#333333', dk2: '#333333',
            accent1: '#4472C4', accent2: '#ED7D31', accent3: '#A5A5A5',
            accent4: '#FFC000', accent5: '#5B9BD5', accent6: '#70AD47',
        };
        const base = themeColors[val] || fallbacks[val];
        return base ? applyColorTransforms(base, schemeClr) : null;
    }

    const prstClr = getDirectChild(container, 'prstClr');
    if (prstClr) {
        const val = prstClr.getAttribute('val')?.toLowerCase();
        const base = val ? PRESET_COLORS[val] : undefined;
        return base ? applyColorTransforms(base, prstClr) : null;
    }

    const sysClr = getDirectChild(container, 'sysClr');
    if (sysClr) {
        const last = sysClr.getAttribute('lastClr');
        if (last) return applyColorTransforms(`#${last}`, sysClr);
    }

    return null;
}

/**
 * Resolves a direct fill (`noFill`, `solidFill`, or `gradFill`) on a shape/background property node
 * into an `IStyleLayer`, without accidentally matching nested `<a:ln>` or `<a:effectLst>` fills.
 */
export function resolveDirectFillLayer(
    parent: Element | null | undefined,
    themeColors: Record<string, string>
): IStyleLayer | null {
    if (!parent) return null;
    if (getDirectChild(parent, 'noFill')) return null;

    const solidFill = getDirectChild(parent, 'solidFill');
    if (solidFill) {
        const color = resolveColorNode(solidFill, themeColors);
        if (!color) return null;
        return {
            id: crypto.randomUUID(),
            type: 'color',
            visible: true,
            opacity: 1,
            blendMode: 'normal',
            color,
        };
    }

    const gradFill = getDirectChild(parent, 'gradFill');
    if (gradFill) {
        const gsLst = getDirectChild(gradFill, 'gsLst');
        const gsNodes = gsLst ? Array.from(gsLst.children).filter(c => c.localName === 'gs') : [];
        const stops = gsNodes
            .map(gs => {
                const posRaw = parseInt(gs.getAttribute('pos') || '0', 10);
                const offset = Math.max(0, Math.min(1, posRaw / 100000));
                const color = resolveColorNode(gs, themeColors);
                return color ? { offset, color } : null;
            })
            .filter((s): s is { offset: number; color: string } => s !== null)
            .sort((a, b) => a.offset - b.offset);

        if (stops.length >= 2) {
            const lin = getDirectChild(gradFill, 'lin');
            const pathEl = getDirectChild(gradFill, 'path');
            const isRadial = Boolean(pathEl && !lin);
            // DrawingML linear angle is in 60,000ths of a degree clockwise from left-to-right (0 = 90deg CSS)
            const angRaw = lin ? parseInt(lin.getAttribute('ang') || '0', 10) : 5400000;
            const cssAngle = Math.round(((angRaw / 60000) + 90) % 360);
            const stopStr = stops.map(s => `${s.color} ${Math.round(s.offset * 100)}%`).join(', ');
            const cssGradient = isRadial
                ? `radial-gradient(circle, ${stopStr})`
                : `linear-gradient(${cssAngle}deg, ${stopStr})`;

            return {
                id: crypto.randomUUID(),
                type: 'gradient',
                visible: true,
                opacity: 1,
                blendMode: 'normal',
                gradient: {
                    type: isRadial ? 'radial' : 'linear',
                    from: stops[0].color,
                    to: stops[stops.length - 1].color,
                    angle: cssAngle,
                    stops,
                    cssGradient,
                },
            };
        }
    }

    return null;
}

/**
 * Merges slide master `<p:clrMap>` mappings (e.g. `bg1="dk1" tx1="lt1"` in dark themes)
 * onto the base theme color scheme so `bg1`, `tx1`, `bg2`, `tx2` resolve accurately.
 */
export function buildMappedThemeColors(
    baseThemeColors: Record<string, string>,
    masterDoc: Document | null
): Record<string, string> {
    const mapped: Record<string, string> = { ...baseThemeColors };
    const clrMap = masterDoc?.getElementsByTagNameNS('*', 'clrMap')[0];
    const keys = ['bg1', 'tx1', 'bg2', 'tx2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink'];

    if (clrMap) {
        for (const k of keys) {
            const target = clrMap.getAttribute(k);
            if (target && baseThemeColors[target]) {
                mapped[k] = baseThemeColors[target];
            }
        }
    } else {
        if (!mapped.bg1 && mapped.lt1) mapped.bg1 = mapped.lt1;
        if (!mapped.tx1 && mapped.dk1) mapped.tx1 = mapped.dk1;
        if (!mapped.bg2 && mapped.lt2) mapped.bg2 = mapped.lt2;
        if (!mapped.tx2 && mapped.dk2) mapped.tx2 = mapped.dk2;
    }

    return mapped;
}
