import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import type { ICanvasSlide } from '@/core/types';
import { resolveBackground } from './pptxBackgroundResolver';
import type { PptxMediaEntry } from './pptxMediaExtractor';

function parseDoc(xml: string): Document {
    return new DOMParser().parseFromString(xml, 'application/xml');
}

function emptySlide(): ICanvasSlide {
    return {
        id: 's1',
        type: 'normal',
        blockId: 'b1',
        templateId: 'blank',
        order: 0,
        content: { variables: {}, canvasItems: [] },
    };
}

describe('pptxBackgroundResolver', () => {
    it('resolves image background from blipFill + ZIP mediaMap', () => {
        const slide = emptySlide();
        const slideDoc = parseDoc(`
            <p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"
                   xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
                   xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
                <p:cSld><p:bg><p:bgPr><a:blipFill><a:blip r:embed="rId2"/></a:blipFill></p:bgPr></p:bg></p:cSld>
            </p:sld>
        `);
        const zip = new JSZip();
        zip.file('ppt/media/bg1.jpg', new Uint8Array([1, 2, 3]));
        const mediaMap = new Map<string, PptxMediaEntry>([
            ['ppt/media/bg1.jpg', { id: 'media-bg-1', blob: new Blob(['jpg']), mimeType: 'image/jpeg' } as PptxMediaEntry],
        ]);

        const ok = resolveBackground(slide, slideDoc, null, null, { rId2: '../media/bg1.jpg' }, {}, {}, mediaMap, zip, {});
        expect(ok).toBe(true);
        expect(slide.backgroundOverride?.[0]).toMatchObject({
            type: 'image',
            image: { id: 'media-bg-1', isFromDb: true },
        });
    });

    it('resolves solid color from master slide when slide has no explicit bg', () => {
        const slide = emptySlide();
        const slideDoc = parseDoc('<p:sld xmlns:p="http://p"><p:cSld/></p:sld>');
        const masterDoc = parseDoc(`
            <p:sldMaster xmlns:p="http://p" xmlns:a="http://a">
                <p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="102030"/></a:solidFill></p:bgPr></p:bg></p:cSld>
            </p:sldMaster>
        `);

        const ok = resolveBackground(slide, slideDoc, null, masterDoc, {}, {}, {}, new Map(), new JSZip(), {});
        expect(ok).toBe(true);
        expect(slide.backgroundOverride?.[0]).toMatchObject({ type: 'color', color: '#102030' });
    });

    it('falls back to themeColors.bg1 when no slide, layout, or master bg is defined', () => {
        const slide = emptySlide();
        const slideDoc = parseDoc('<p:sld xmlns:p="http://p"><p:cSld/></p:sld>');

        const ok = resolveBackground(slide, slideDoc, null, null, {}, {}, {}, new Map(), new JSZip(), { bg1: '#FFFFFF' });
        expect(ok).toBe(true);
        expect(slide.backgroundOverride?.[0]).toMatchObject({ type: 'color', color: '#FFFFFF' });
    });
});
