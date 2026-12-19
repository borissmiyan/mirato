import { describe, it, expect, vi, beforeEach } from 'vitest';

const flattenMock = vi.fn();
const renderJpegMock = vi.fn();

vi.mock('./presentationExportUtils', () => ({
    flattenPresentationSlides: (...args: unknown[]) => flattenMock(...args),
    renderSlideToJpegBytes: (...args: unknown[]) => renderJpegMock(...args),
}));

import { PdfExportService } from './pdfExportService';

describe('PdfExportService (zero-dependency PDF 1.4 writer)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('generates a valid multi-page PDF 1.4 binary with xref table, DCTDecode XObjects, and EOF marker', async () => {
        flattenMock.mockResolvedValue({
            presentation: { id: 'p-pdf', name: 'Sabbath Slides' },
            slides: [{ id: 's1' }, { id: 's2' }],
        });
        renderJpegMock
            .mockResolvedValueOnce(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x01, 0x02]))
            .mockResolvedValueOnce(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x03, 0x04]));

        const { name, data } = await PdfExportService.exportBytes('p-pdf');
        const text = new TextDecoder('latin1').decode(data);

        expect(name).toBe('Sabbath Slides');
        expect(text.startsWith('%PDF-1.4\n')).toBe(true);
        expect(text).toContain('/Type /Catalog /Pages 2 0 R');
        expect(text).toContain('/Type /Pages /Kids [3 0 R 6 0 R] /Count 2');
        expect(text).toContain('/Filter /DCTDecode /Length 6');
        expect(text).toContain('xref\n0 9\n');
        expect(text).toContain('trailer\n<< /Size 9 /Root 1 0 R >>');
        expect(text.trim().endsWith('%%EOF')).toBe(true);
    });
});
