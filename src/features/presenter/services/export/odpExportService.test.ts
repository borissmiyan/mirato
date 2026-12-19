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

import { OdpExportService } from './odpExportService';

describe('OdpExportService (OpenDocument Presentation binary export)', () => {
    beforeEach(() => {
        flattenMock.mockReset();
    });

    it('produces a valid .odp ZIP archive with mimetype, manifest, shapes, images, and XML-escaped text', async () => {
        flattenMock.mockResolvedValue({
            presentation: { id: 'p-1', name: 'Sabbath Service' },
            slides: [
                {
                    solidBgColor: '#112233',
                    backgroundLayers: [],
                    shapes: [
                        { shapeType: 'ellipse', x: 10, y: 20, width: 30, height: 40, fillColor: '#ff0000', strokeColor: '#ffffff' },
                    ],
                    images: [
                        {
                            x: 50,
                            y: 10,
                            width: 25,
                            height: 25,
                            mimeType: 'image/png',
                            dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
                        },
                    ],
                    textBlocks: [
                        {
                            text: 'John 3:16 & "Grace" <Light>\nSecond Line',
                            x: 5,
                            y: 5,
                            width: 90,
                            height: 20,
                            fontSize: 64,
                            fontFamily: 'Inter',
                            color: '#FFFFFF',
                            bold: true,
                            italic: false,
                            alignHorizontal: 'center',
                            alignVertical: 'middle',
                            lineHeight: 1.25,
                        },
                    ],
                },
            ],
        });

        const { name, data } = await OdpExportService.exportBytes('p-1');

        expect(name).toBe('Sabbath Service');
        expect(data.byteLength).toBeGreaterThan(200);

        const zip = await JSZip.loadAsync(data);
        const mimetype = await zip.file('mimetype')?.async('string');
        const manifest = await zip.file('META-INF/manifest.xml')?.async('string');
        const content = await zip.file('content.xml')?.async('string');

        expect(mimetype).toBe('application/vnd.oasis.opendocument.presentation');
        expect(manifest).toContain('content.xml');
        expect(manifest).toContain('Pictures/pic1.png');
        expect(zip.file('Pictures/pic1.png')).not.toBeNull();
        expect(content).toContain('draw:fill-color="#112233"');
        expect(content).toContain('draw:type="ellipse"');
        expect(content).toContain('John 3:16 &amp; &quot;Grace&quot; &lt;Light&gt;');
        expect(content).toContain('Second Line');
        expect(content).toContain('fo:font-size="32pt"');
    });
});
