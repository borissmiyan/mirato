import { describe, it, expect } from 'vitest';
import {
    getAttr,
    resolveColor,
    resolveBorder,
    resolveMasterTextStyleRPr,
} from './pptxXmlUtils';

function parseDoc(xml: string): Document {
    return new DOMParser().parseFromString(xml, 'application/xml');
}

describe('pptxXmlUtils (OOXML attributes, borders, master text styles)', () => {
    it('getAttr resolves attributes across OOXML namespaces and prefixes', () => {
        const doc = parseDoc(
            '<p:pic xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="rId7" name="Logo"/>',
        );
        expect(getAttr(doc.documentElement, 'embed')).toBe('rId7');
        expect(getAttr(doc.documentElement, 'name')).toBe('Logo');
        expect(getAttr(null, 'name')).toBeNull();
    });

    it('resolveColor respects noFill and resolves solidFill / direct schemeClr', () => {
        const noFill = parseDoc('<a:spPr xmlns:a="http://x"><a:noFill/><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill></a:spPr>').documentElement;
        expect(resolveColor(noFill, {})).toBeNull();

        const solid = parseDoc('<a:spPr xmlns:a="http://x"><a:solidFill><a:srgbClr val="00AAFF"/></a:solidFill></a:spPr>').documentElement;
        expect(resolveColor(solid, {})).toBe('#00AAFF');

        const fontRef = parseDoc('<a:fontRef xmlns:a="http://x"><a:schemeClr val="accent1"/></a:fontRef>').documentElement;
        expect(resolveColor(fontRef, { accent1: '#EAB308' })).toBe('#EAB308');
    });

    it('resolveBorder converts EMU stroke width to canvas px and ignores noFill lines', () => {
        const spPr = parseDoc('<a:spPr xmlns:a="http://x"><a:ln w="38100"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:ln></a:spPr>').documentElement;
        const border = resolveBorder(spPr, 6858000, 1080, {});
        expect(border).toEqual({ borderColor: '#FFFFFF', borderWidth: 6 });

        const noBorder = parseDoc('<a:spPr xmlns:a="http://x"><a:ln w="12700"><a:noFill/></a:ln></a:spPr>').documentElement;
        expect(resolveBorder(noBorder, 6858000, 1080, {})).toBeNull();
    });

    it('resolveMasterTextStyleRPr selects titleStyle, bodyStyle, and otherStyle by placeholder type and level', () => {
        const masterDoc = parseDoc(`
            <p:sldMaster xmlns:p="http://p" xmlns:a="http://a">
                <p:txStyles>
                    <p:titleStyle><a:lvl1pPr><a:defRPr sz="4400"/></a:lvl1pPr></p:titleStyle>
                    <p:bodyStyle><a:lvl2pPr><a:defRPr sz="2800"/></a:lvl2pPr></p:bodyStyle>
                    <p:otherStyle><a:defPPr><a:defRPr sz="1800"/></a:defPPr></p:otherStyle>
                </p:txStyles>
            </p:sldMaster>
        `);

        expect(resolveMasterTextStyleRPr(masterDoc, 'ctrTitle', 0)?.getAttribute('sz')).toBe('4400');
        expect(resolveMasterTextStyleRPr(masterDoc, 'body', 1)?.getAttribute('sz')).toBe('2800');
        expect(resolveMasterTextStyleRPr(masterDoc, 'footer', 0)?.getAttribute('sz')).toBe('1800');
    });
});
