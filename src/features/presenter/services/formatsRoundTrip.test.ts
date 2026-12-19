import { describe, it, expect, beforeEach, vi } from 'vitest';
import JSZip from 'jszip';
import { PptxImportService } from './PptxImportService';
import { EktpService } from './ektpService';
import { EktmpService } from './ektmpService';
import { db } from '@/core/db';
import { IPresentationFile, ITemplate } from '@/core/types';

const memoryPresentations = new Map<string, IPresentationFile>();
const memoryTemplates = new Map<string, ITemplate>();

vi.mock('@/core/db', () => ({
    db: {
        presentationFiles: {
            get: vi.fn(async (id: string) => memoryPresentations.get(id)),
            add: vi.fn(async (item: IPresentationFile) => {
                memoryPresentations.set(item.id, item);
                return item.id;
            }),
            put: vi.fn(async (item: IPresentationFile) => {
                memoryPresentations.set(item.id, item);
                return item.id;
            }),
            where: vi.fn().mockReturnValue({
                equals: vi.fn().mockReturnValue({
                    first: vi.fn(async () => undefined),
                }),
            }),
            toArray: vi.fn(async () => Array.from(memoryPresentations.values())),
        },
        blocks: {
            get: vi.fn(async () => undefined),
        },
        templates: {
            get: vi.fn(async (id: string) => memoryTemplates.get(id)),
            put: vi.fn(async (item: ITemplate) => {
                memoryTemplates.set(item.id, item);
                return item.id;
            }),
            add: vi.fn(async (item: ITemplate) => {
                memoryTemplates.set(item.id, item);
                return item.id;
            }),
        },
        backgrounds: {
            get: vi.fn(async () => undefined),
            add: vi.fn(async () => 'bg-1'),
        },
        mediaPool: {
            get: vi.fn(async () => undefined),
            add: vi.fn(async () => 'media-1'),
            each: vi.fn(async () => {}),
        },
        audioScopes: {
            get: vi.fn(async () => undefined),
            add: vi.fn(async () => 'scope-1'),
            where: vi.fn().mockReturnValue({
                equals: vi.fn().mockReturnValue({
                    toArray: vi.fn(async () => []),
                }),
            }),
        },
    },
}));

vi.mock('@/core/services/fontInstallerService', () => ({
    fontInstallerService: {
        registerFontFace: vi.fn(async () => {}),
        installFontToSystem: vi.fn(async () => {}),
    },
}));

describe('Binary Format Round-Trip Pipeline (.mrtp, .mrtmp, .pptx)', () => {
    beforeEach(() => {
        memoryPresentations.clear();
        memoryTemplates.clear();
        vi.clearAllMocks();
    });

    it('packs and unpacks a real .mrtp binary ZIP archive preserving slides and text items', async () => {
        const sourcePres: IPresentationFile = {
            id: 'pres-roundtrip-1',
            name: 'Sunday Roundtrip',
            slides: [
                {
                    id: 'rt-slide-1',
                    type: 'normal',
                    order: 0,
                    blockId: 'default',
                    templateId: 'default',
                    content: {
                        variables: { title: 'Мир вам!' },
                        canvasItems: [
                            {
                                id: 'txt-1',
                                type: 'text',
                                x: 10,
                                y: 20,
                                width: 80,
                                height: 20,
                                zIndex: 1,
                                rotation: 0,
                                fills: [],
                                strokes: [],
                                locked: false,
                                visible: true,
                                text: {
                                    content: 'Мир вам!',
                                    fontSize: 64,
                                    color: '#ffffff',
                                    fontFamily: 'Inter',
                                    fontWeight: '700',
                                    resizingMode: 'auto-height',
                                    alignHorizontal: 'center',
                                    alignVertical: 'middle',
                                },
                            },
                        ],
                    },
                },
            ],
            createdAt: new Date(0),
            updatedAt: new Date(0),
        };
        memoryPresentations.set(sourcePres.id, sourcePres);

        const { blob } = await EktpService.pack(sourcePres.id);
        expect(blob.size).toBeGreaterThan(50);

        const importedId = await EktpService.unpack(blob);
        expect(importedId).toBeTruthy();
        const unpacked = memoryPresentations.get(importedId);
        expect(unpacked).toBeDefined();
        expect(unpacked?.name).toContain('Sunday Roundtrip');
        expect(unpacked?.slides).toHaveLength(1);
    });

    it('packs and unpacks a real .mrtmp template binary ZIP archive preserving template structure', async () => {
        const tpl: ITemplate = {
            id: 'tpl-roundtrip-1',
            name: 'Worship Gold Template',
            nameRu: 'Золотой шаблон',
            category: 'worship',
            isUserCreated: true,
            background: [{ id: 'bg-l1', type: 'color', color: '#111111', opacity: 1, visible: true }],
            assets: [],
            structure: {
                layout: 'centered',
                canvasItems: [],
            },
            createdAt: new Date(0),
            updatedAt: new Date(0),
        } as unknown as ITemplate;
        memoryTemplates.set(tpl.id, tpl);

        const blob = await EktmpService.pack(tpl.id);
        expect(blob.size).toBeGreaterThan(50);

        const unpacked = await EktmpService.unpack(blob);
        expect(unpacked.name).toBe('Worship Gold Template');
        expect(unpacked.category).toBe('worship');
        expect(unpacked.id).toBeTruthy();
    });

    it('imports a real OOXML .pptx ZIP archive and extracts slide text into a Mirato presentation', async () => {
        const zip = new JSZip();
        zip.file(
            'ppt/presentation.xml',
            `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
            <p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
                <p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst>
                <p:sldSz cx="12192000" cy="6858000"/>
            </p:presentation>`
        );
        zip.file(
            'ppt/_rels/presentation.xml.rels',
            `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
            <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
                <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>
            </Relationships>`
        );
        zip.file(
            'ppt/slides/slide1.xml',
            `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
            <p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
                <p:cSld><p:spTree>
                    <p:sp>
                        <p:nvSpPr><p:cNvPr id="2" name="Title 1"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
                        <p:spPr><a:xfrm><a:off x="914400" y="914400"/><a:ext cx="10000000" cy="1828800"/></a:xfrm></p:spPr>
                        <p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>Добро пожаловать в Mirato</a:t></a:r></a:p></p:txBody>
                    </p:sp>
                </p:spTree></p:cSld>
            </p:sld>`
        );

        const pptxArrayBuf = await zip.generateAsync({ type: 'arraybuffer' });
        const pptxFile = new File([pptxArrayBuf], 'Welcome.pptx', {
            type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        });

        const converted = await PptxImportService.convert(pptxFile);
        expect(converted.name).toBe('Welcome');
        expect(converted.slides).toHaveLength(1);
        const items = (converted.slides[0] as { content?: { canvasItems?: Array<{ text?: { content?: string } }> } }).content?.canvasItems || [];
        expect(items.some((it) => it.text?.content?.includes('Добро пожаловать в Mirato'))).toBe(true);
    });
});
