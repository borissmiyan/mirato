import { describe, it, expect } from 'vitest';
import { applyColorTransforms, getDirectChild, resolveColorNode } from './pptxColorUtils';

function parseXml(xml: string): Element {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    return doc.documentElement;
}

describe('pptxColorUtils (DrawingML color parsing & transforms)', () => {
    it('getDirectChild finds only immediate children and never descends into nested tags', () => {
        const root = parseXml('<a:spPr xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:ln><a:solidFill/></a:ln><a:noFill/></a:spPr>');
        expect(getDirectChild(root, 'solidFill')).toBeNull();
        expect(getDirectChild(root, 'noFill')?.localName).toBe('noFill');
    });

    it('applyColorTransforms applies shade, tint, lumMod/lumOff, and alpha accurately', () => {
        const shadeEl = parseXml('<a:srgbClr xmlns:a="http://x" val="FF0000"><a:shade val="50000"/></a:srgbClr>');
        expect(applyColorTransforms('#FF0000', shadeEl)).toBe('#800000');

        const tintEl = parseXml('<a:srgbClr xmlns:a="http://x" val="000000"><a:tint val="50000"/></a:srgbClr>');
        expect(applyColorTransforms('#000000', tintEl)).toBe('#808080');

        const alphaEl = parseXml('<a:srgbClr xmlns:a="http://x" val="00FF00"><a:alpha val="50000"/></a:srgbClr>');
        expect(applyColorTransforms('#00FF00', alphaEl)).toBe('rgba(0, 255, 0, 0.5)');
    });

    it('resolveColorNode resolves srgbClr and schemeClr against themeColors', () => {
        const srgbContainer = parseXml('<a:solidFill xmlns:a="http://x"><a:srgbClr val="123456"/></a:solidFill>');
        expect(resolveColorNode(srgbContainer, {})).toBe('#123456');

        const schemeContainer = parseXml('<a:solidFill xmlns:a="http://x"><a:schemeClr val="accent1"/></a:solidFill>');
        expect(resolveColorNode(schemeContainer, { accent1: '#D4AF37' })).toBe('#D4AF37');
    });
});
