import { describe, it, expect, vi, beforeEach } from 'vitest';
import { stripHtmlToPlainText } from './export/presentationExportUtils';
import { resolvePptTargetPath } from './PptxImportService';
import { EktpService } from './ektpService';
import { db } from '@/core/db';
import type { ICanvasSlide, IPresentationFile } from '@/core/types';

vi.mock('@/core/db', () => ({
    db: {
        presentationFiles: { get: vi.fn(), add: vi.fn(), put: vi.fn(), where: vi.fn() },
        audioScopes: { where: vi.fn(() => ({ equals: vi.fn(() => ({ toArray: vi.fn(async () => []) })) })) },
        backgrounds: { get: vi.fn() },
        mediaPool: { get: vi.fn() },
    },
}));

describe('Export/Import & EktpService Contracts (Batch 1D)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('D-01: stripHtmlToPlainText removes HTML tags and decodes entities cleanly', () => {
        const html = '<div><span style="color:#fff">Привет &amp; Мир</span><br/>Строка &lt;2&gt;</div>';
        expect(stripHtmlToPlainText(html)).toBe('Привет & Мир\nСтрока <2>');
    });

    it('D-02: resolvePptTargetPath normalizes absolute /ppt/... and relative ../ paths', () => {
        expect(resolvePptTargetPath('/ppt/slides/slide1.xml')).toBe('ppt/slides/slide1.xml');
        expect(resolvePptTargetPath('slides/slide1.xml')).toBe('ppt/slides/slide1.xml');
        expect(resolvePptTargetPath('../slideLayouts/slideLayout1.xml')).toBe('ppt/slideLayouts/slideLayout1.xml');
        expect(resolvePptTargetPath('/ppt/slideMasters/slideMaster1.xml')).toBe('ppt/slideMasters/slideMaster1.xml');
    });

    it('D-03: EktpService.pack() does not infinite-loop on cyclic nested presentations A -> B -> A', async () => {
        const presA: IPresentationFile = {
            id: 'pres-A',
            name: 'A',
            slides: [{ id: 'sA', type: 'nested', order: 0, presentationId: 'pres-B' } as never],
            createdAt: new Date(),
            updatedAt: new Date(),
            lastOpened: new Date(),
        };
        const presB: IPresentationFile = {
            id: 'pres-B',
            name: 'B',
            slides: [{ id: 'sB', type: 'nested', order: 0, presentationId: 'pres-A' } as never],
            createdAt: new Date(),
            updatedAt: new Date(),
            lastOpened: new Date(),
        };

        vi.mocked(db.presentationFiles.get).mockImplementation((async (id: unknown) => {
            if (id === 'pres-A') return structuredClone(presA);
            if (id === 'pres-B') return structuredClone(presB);
            return undefined;
        }) as never);

        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const result = await EktpService.pack('pres-A');
        expect(result.blob).toBeInstanceOf(Blob);
        expect(warnSpy).toHaveBeenCalled();
        warnSpy.mockRestore();
    });

    it('D-03: EktpService split-mode preserves all slides even when slide.order has duplicates', async () => {
        const slides: ICanvasSlide[] = Array.from({ length: 105 }, (_, i) => ({
            id: `slide-${i}`,
            type: 'normal',
            order: i < 5 ? 0 : i, // intentional duplicate orders
            content: { canvasItems: [] },
        })) as unknown as ICanvasSlide[];

        const bigPres: IPresentationFile = {
            id: 'pres-big',
            name: 'Big Split Pres',
            slideStorageMode: 'split',
            slideIndex: slides.map((s) => ({ id: s.id, order: s.order, type: s.type })),
            slides,
            createdAt: new Date(),
            updatedAt: new Date(),
            lastOpened: new Date(),
        };

        vi.mocked(db.presentationFiles.get).mockResolvedValue(structuredClone(bigPres));

        const { blob } = await EktpService.pack('pres-big');
        const JSZip = (await import('jszip')).default;
        const zip = await JSZip.loadAsync(blob);
        const presJson = JSON.parse(await zip.file('presentation.json')!.async('string')) as IPresentationFile;

        expect(presJson.slideIndex).toHaveLength(105);
        expect(presJson.slideIndex?.[0].file).toBe('slide-0.json');
        expect(presJson.slideIndex?.[1].file).toBe('slide-1.json');
        expect(zip.file('slides/slide-0.json')).toBeTruthy();
        expect(zip.file('slides/slide-1.json')).toBeTruthy();
    });
});
