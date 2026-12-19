import { describe, it, expect, vi, beforeEach } from 'vitest';
import JSZip from 'jszip';
import { PptxImportService } from '../PptxImportService';
import { resolveFontFamily } from '@/core/utils/fontResolver';

vi.mock('../MediaPersistenceService', () => ({
    MediaPersistenceService: {
        importMediaBatch: vi.fn().mockResolvedValue(['media-bg-1']),
    },
}));

vi.mock('jszip', () => {
    const mockJSZip = vi.fn();
    (mockJSZip as unknown as { loadAsync: ReturnType<typeof vi.fn> }).loadAsync = vi.fn();
    return { default: mockJSZip };
});

function buildMockZip(files: Record<string, string>, mediaPaths: string[] = []) {
    return {
        file: vi.fn().mockImplementation((path: string) => {
            if (files[path]) {
                return { async: vi.fn().mockResolvedValue(files[path]) };
            }
            if (mediaPaths.includes(path)) {
                return { name: path, async: vi.fn().mockResolvedValue(new Blob(['img'])) };
            }
            return null;
        }),
        filter: vi.fn().mockImplementation((pred: (path: string) => boolean) =>
            mediaPaths
                .filter(p => pred(p))
                .map(p => ({ name: p, async: vi.fn().mockResolvedValue(new Blob(['img'])) }))
        ),
    };
}

const PRES_XML = `
<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <p:sldSz cx="12192000" cy="6858000"/>
  <p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst>
</p:presentation>`;

const PRES_RELS = `
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>
  <Relationship Id="rIdTheme" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>
</Relationships>`;

const THEME_XML = `
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <a:themeElements>
    <a:clrScheme name="DarkChurch">
      <a:dk1><a:srgbClr val="111111"/></a:dk1>
      <a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
      <a:accent1><a:srgbClr val="F59E0B"/></a:accent1>
    </a:clrScheme>
    <a:fontScheme name="Modern">
      <a:majorFont><a:latin typeface="Montserrat"/></a:majorFont>
      <a:minorFont><a:latin typeface="Lora"/></a:minorFont>
    </a:fontScheme>
  </a:themeElements>
</a:theme>`;

const SLIDE_RELS = `
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdLayout" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rIdBg" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/bg.jpg"/>
</Relationships>`;

const LAYOUT_RELS = `
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdMaster" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`;

const MASTER_XML = `
<p:sldMaster xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <p:clrMap bg1="dk1" tx1="lt1" bg2="dk1" tx2="lt1" accent1="accent1"/>
  <p:txStyles>
    <p:titleStyle>
      <a:lvl1pPr><a:defRPr sz="4800" b="0"><a:latin typeface="+mj-lt"/><a:solidFill><a:schemeClr val="tx1"/></a:solidFill></a:defRPr></a:lvl1pPr>
    </p:titleStyle>
  </p:txStyles>
</p:sldMaster>`;

describe('PPTX Import Fidelity & Projector Monospace Resolution', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('resolves monospace fonts (Consolas, Menlo, Courier New, JetBrains Mono, mono alias) with sans-serif mono stack', () => {
        for (const name of ['mono', 'Consolas', 'Menlo', 'Courier New', 'JetBrains Mono', 'Inconsolata']) {
            const info = resolveFontFamily(name);
            expect(info.cssFontStack).toContain('monospace');
            expect(info.cssFontStack).toContain('"SF Mono"');
            expect(info.cssFontStack).not.toContain(', serif');
        }
    });

    it('imports bulleted/numbered lists, PowerPoint tables (<a:tbl>), and non-placeholder master decorations', async () => {
        const masterWithBar = `
        <p:sldMaster xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
          <p:clrMap bg1="dk1" tx1="lt1" accent1="accent1"/>
          <p:cSld>
            <p:spTree>
              <p:sp>
                <p:nvSpPr><p:cNvPr id="99" name="Footer Bar"/><p:nvPr/></p:nvSpPr>
                <p:spPr>
                  <a:xfrm><a:off x="0" y="6500000"/><a:ext cx="12192000" cy="358000"/></a:xfrm>
                  <a:solidFill><a:schemeClr val="accent1"/></a:solidFill>
                </p:spPr>
              </p:sp>
            </p:spTree>
          </p:cSld>
        </p:sldMaster>`;

        const slideWithListAndTable = `
        <p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
          <p:cSld>
            <p:spTree>
              <p:sp>
                <p:nvSpPr><p:cNvPr id="2" name="List"/><p:nvPr/></p:nvSpPr>
                <p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="6000000" cy="2000000"/></a:xfrm></p:spPr>
                <p:txBody>
                  <a:p><a:pPr><a:buChar char="•"/></a:pPr><a:r><a:t>First bullet</a:t></a:r></a:p>
                  <a:p><a:pPr><a:buAutoNum type="arabicPeriod"/></a:pPr><a:r><a:t>Numbered one</a:t></a:r></a:p>
                  <a:p><a:pPr><a:buAutoNum type="arabicPeriod"/></a:pPr><a:r><a:t>Numbered two</a:t></a:r></a:p>
                </p:txBody>
              </p:sp>
              <p:graphicFrame>
                <p:xfrm><a:off x="1000000" y="2500000"/><a:ext cx="8000000" cy="2000000"/></p:xfrm>
                <a:graphic><a:graphicData>
                  <a:tbl>
                    <a:tblGrid><a:gridCol w="4000000"/><a:gridCol w="4000000"/></a:tblGrid>
                    <a:tr h="1000000">
                      <a:tc><a:txBody><a:p><a:r><a:t>Time</a:t></a:r></a:p></a:txBody></a:tc>
                      <a:tc><a:txBody><a:p><a:r><a:t>Program</a:t></a:r></a:p></a:txBody></a:tc>
                    </a:tr>
                    <a:tr h="1000000">
                      <a:tc><a:txBody><a:p><a:r><a:t>10:00</a:t></a:r></a:p></a:txBody></a:tc>
                      <a:tc><a:txBody><a:p><a:r><a:t>Worship</a:t></a:r></a:p></a:txBody></a:tc>
                    </a:tr>
                  </a:tbl>
                </a:graphicData></a:graphic>
              </p:graphicFrame>
            </p:spTree>
          </p:cSld>
        </p:sld>`;

        const mockZip = buildMockZip({
            'ppt/presentation.xml': PRES_XML,
            'ppt/_rels/presentation.xml.rels': PRES_RELS,
            'ppt/theme/theme1.xml': THEME_XML,
            'ppt/slides/slide1.xml': slideWithListAndTable,
            'ppt/slides/_rels/slide1.xml.rels': SLIDE_RELS,
            'ppt/slideLayouts/slideLayout1.xml': '<p:sldLayout xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree/></p:cSld></p:sldLayout>',
            'ppt/slideLayouts/_rels/slideLayout1.xml.rels': LAYOUT_RELS,
            'ppt/slideMasters/slideMaster1.xml': masterWithBar,
        });

        vi.mocked(JSZip.loadAsync).mockResolvedValue(mockZip as unknown as JSZip);
        const result = await PptxImportService.convert(new File(['x'], 'table.pptx'));
        const items = (result.slides[0] as any).content.canvasItems;

        // Master decorative bar appears beneath slide content (negative zIndex)
        const bar = items.find((it: any) => it.type === 'shape');
        expect(bar).toBeDefined();
        expect(bar.zIndex).toBeLessThan(0);

        // List markers preserved
        const listItem = items.find((it: any) => it.type === 'text' && it.text.content.includes('First bullet'));
        expect(listItem.text.content).toBe('• First bullet\n1. Numbered one\n2. Numbered two');

        // 2x2 Table produces 4 aligned cells
        const cellTexts = items.filter((it: any) => it.type === 'text' && ['Time', 'Program', '10:00', 'Worship'].includes(it.text.content));
        expect(cellTexts).toHaveLength(4);
    });

    it('imports background image into slide.backgroundOverride, dark clrMap, master txStyles, bold preservation, inline styles, shapes, and group transforms', async () => {
        const slideXml = `
        <p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"
               xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
               xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
          <p:cSld>
            <p:bg>
              <p:bgPr>
                <a:blipFill><a:blip r:embed="rIdBg"/></a:blipFill>
              </p:bgPr>
            </p:bg>
            <p:spTree>
              <p:sp>
                <p:nvSpPr><p:cNvPr id="2" name="Title"/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>
                <p:spPr>
                  <a:xfrm><a:off x="0" y="0"/><a:ext cx="12192000" cy="2000000"/></a:xfrm>
                  <a:noFill/>
                  <a:ln w="12700"><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill></a:ln>
                </p:spPr>
                <p:txBody>
                  <a:bodyPr><a:normAutofit fontScale="50000"/></a:bodyPr>
                  <a:p>
                    <a:pPr><a:defRPr b="0"/></a:pPr>
                    <a:r><a:rPr b="1"/><a:t>Bold Title </a:t></a:r>
                    <a:r><a:rPr b="0"><a:solidFill><a:schemeClr val="accent1"><a:alpha val="50000"/></a:schemeClr></a:solidFill></a:rPr><a:t>Accent</a:t></a:r>
                  </a:p>
                </p:txBody>
              </p:sp>
              <p:sp>
                <p:nvSpPr><p:cNvPr id="3" name="Card"/><p:nvPr/></p:nvSpPr>
                <p:spPr>
                  <a:xfrm><a:off x="1000000" y="3000000"/><a:ext cx="4000000" cy="2000000"/></a:xfrm>
                  <a:prstGeom prst="roundRect"/>
                  <a:gradFill>
                    <a:gsLst>
                      <a:gs pos="0"><a:srgbClr val="112233"/></a:gs>
                      <a:gs pos="100000"><a:srgbClr val="445566"/></a:gs>
                    </a:gsLst>
                    <a:lin ang="5400000"/>
                  </a:gradFill>
                </p:spPr>
              </p:sp>
              <p:grpSp>
                <p:grpSpPr>
                  <a:xfrm>
                    <a:off x="6096000" y="0"/><a:ext cx="6096000" cy="3429000"/>
                    <a:chOff x="0" y="0"/><a:chExt cx="6096000" cy="3429000"/>
                  </a:xfrm>
                </p:grpSpPr>
                <p:sp>
                  <p:nvSpPr><p:cNvPr id="4" name="Grouped"/><p:nvPr/></p:nvSpPr>
                  <p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="3048000" cy="1714500"/></a:xfrm></p:spPr>
                  <p:txBody><a:p><a:r><a:t>In Group</a:t></a:r></a:p></p:txBody>
                </p:sp>
              </p:grpSp>
            </p:spTree>
          </p:cSld>
        </p:sld>`;

        const mockZip = buildMockZip(
            {
                'ppt/presentation.xml': PRES_XML,
                'ppt/_rels/presentation.xml.rels': PRES_RELS,
                'ppt/theme/theme1.xml': THEME_XML,
                'ppt/slides/slide1.xml': slideXml,
                'ppt/slides/_rels/slide1.xml.rels': SLIDE_RELS,
                'ppt/slideLayouts/slideLayout1.xml': '<p:sldLayout xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree/></p:cSld></p:sldLayout>',
                'ppt/slideLayouts/_rels/slideLayout1.xml.rels': LAYOUT_RELS,
                'ppt/slideMasters/slideMaster1.xml': MASTER_XML,
            },
            ['ppt/media/bg.jpg']
        );

        vi.mocked(JSZip.loadAsync).mockResolvedValue(mockZip as unknown as JSZip);
        const file = new File(['x'], 'deck.pptx');
        const result = await PptxImportService.convert(file);
        const slide = result.slides[0] as any;

        // 1. Background image goes into backgroundOverride (not fills: [] canvasItem)
        expect(slide.backgroundOverride).toHaveLength(1);
        expect(slide.backgroundOverride[0].type).toBe('image');
        expect(slide.backgroundOverride[0].image.id).toBe('media-bg-1');

        // 2. Title: inherits Montserrat + 48pt * 0.5 fontScale (24pt -> 48px), dark clrMap tx1=#FFFFFF, bold NOT overwritten by defRPr b="0", noFill does NOT leak border color into fills, inline span preserves alpha color
        const titleItem = slide.content.canvasItems[0];
        expect(titleItem.type).toBe('text');
        expect(titleItem.fills).toHaveLength(0);
        expect(titleItem.borderColor).toBe('#FF0000');
        expect(titleItem.text.fontFamily).toBe('Montserrat');
        expect(titleItem.text.fontSize).toBe(48);
        expect(titleItem.text.color).toBe('#FFFFFF');
        expect(titleItem.text.isBold).toBe(true);
        expect(titleItem.text.content).toContain('<span style="color:rgba(245, 158, 11, 0.5);font-weight:400">Accent</span>');

        // 3. Decorative shape without text is preserved with gradient fill + cornerRadius
        const shapeItem = slide.content.canvasItems[1];
        expect(shapeItem.type).toBe('shape');
        expect(shapeItem.shape.cornerRadius).toBe(16);
        expect(shapeItem.fills[0].type).toBe('gradient');
        expect(shapeItem.fills[0].gradient.from).toBe('#112233');
        expect(shapeItem.fills[0].gradient.to).toBe('#445566');

        // 4. Grouped item coordinates are offset by +50% X (6096000 / 12192000 = 50%, center = 50 + 25/2 = 62.5%)
        const groupedItem = slide.content.canvasItems[2];
        expect(groupedItem.text.content).toBe('In Group');
        expect(groupedItem.x).toBeCloseTo(62.5, 1);
    });
});
