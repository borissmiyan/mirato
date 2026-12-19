import { describe, it, expect, vi, beforeEach } from 'vitest';
import JSZip from 'jszip';

const flattenMock = vi.fn();

vi.mock('./presentationExportUtils', () => ({
    flattenPresentationSlides: (...args: unknown[]) => flattenMock(...args),
    dataUrlToBytes: (dataUrl: string) => {
        const b64 = dataUrl.split(',')[1] || '';
        const bin = atob(b64);
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        return arr;
    },
    renderBackgroundToPngDataUrl: vi.fn(async () => null),
}));

import { PptxExportService } from './pptxExportService';

describe('PptxExportService (OOXML PowerPoint binary export)', () => {
    beforeEach(() => {
        flattenMock.mockReset();
    });

    it('generates a valid .pptx OOXML ZIP with slides, transitions, shapes, embedded images, and XML-escaped text', async () => {
        flattenMock.mockResolvedValue({
            presentation: { id: 'p-1', name: 'Sermon Deck' },
            slides: [
                {
                    solidBgColor: '#0A0B0C',
                    backgroundLayers: [],
                    transitionType: 'fade',
                    shapes: [
                        { shapeType: 'roundRect', x: 10, y: 10, width: 40, height: 20, fillColor: '#123456', strokeColor: '#FFFFFF', strokeWidth: 2 },
                    ],
                    images: [
                        {
                            x: 60,
                            y: 10,
                            width: 30,
                            height: 30,
                            mimeType: 'image/png',
                            dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
                        },
                    ],
                    textBlocks: [
                        {
                            text: 'Psalm 23 & <Peace>',
                            x: 10,
                            y: 40,
                            width: 80,
                            height: 30,
                            fontSize: 54,
                            fontFamily: 'Inter',
                            color: '#FFFFFF',
                            bold: true,
                            italic: false,
                            alignHorizontal: 'center',
                            alignVertical: 'middle',
                            lineHeight: 1.2,
                        },
                    ],
                },
            ],
        });

        const { name, data } = await PptxExportService.exportBytes('p-1');

        expect(name).toBe('Sermon Deck');
        const zip = await JSZip.loadAsync(data);
        const contentTypes = await zip.file('[Content_Types].xml')?.async('string');
        const presXml = await zip.file('ppt/presentation.xml')?.async('string');
        const slideXml = await zip.file('ppt/slides/slide1.xml')?.async('string');

        expect(contentTypes).toContain('application/vnd.openxmlformats-officedocument.presentationml.slide+xml');
        expect(presXml).toContain('p:sldIdLst');
        expect(slideXml).toContain('<p:fade/>');
        expect(slideXml).toContain('prst="roundRect"');
        expect(slideXml).toContain('Psalm 23 &amp; &lt;Peace&gt;');
        expect(zip.file('ppt/media/media1.png')).not.toBeNull();
    });
});
