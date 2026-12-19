import { describe, it, expect, vi, beforeEach } from 'vitest';
import JSZip from 'jszip';
import { PptxImportService } from '../PptxImportService';
import type { ICanvasSlide } from '@/core/types';

vi.mock('../MediaPersistenceService', () => ({
    MediaPersistenceService: {
        importMediaBatch: vi.fn().mockResolvedValue([]),
    },
}));

vi.mock('jszip', () => {
    const mockJSZip = vi.fn();
    (mockJSZip as unknown as { loadAsync: ReturnType<typeof vi.fn> }).loadAsync = vi.fn();
    return { default: mockJSZip };
});

function buildMockZip(files: Record<string, string>) {
    return {
        file: vi.fn().mockImplementation((path: string) => {
            if (files[path]) {
                return { async: vi.fn().mockResolvedValue(files[path]) };
            }
            return null;
        }),
        filter: vi.fn().mockReturnValue([]),
    };
}

const SLICE_THEME_XML = `
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <a:themeElements>
    <a:clrScheme name="Slice">
      <a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1>
      <a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="146194"/></a:dk2>
      <a:lt2><a:srgbClr val="76DBF4"/></a:lt2>
      <a:accent1><a:srgbClr val="052F61"/></a:accent1>
    </a:clrScheme>
    <a:fontScheme name="Slice">
      <a:majorFont><a:latin typeface="Times New Roman"/></a:majorFont>
      <a:minorFont><a:latin typeface="Times New Roman"/></a:minorFont>
    </a:fontScheme>
  </a:themeElements>
</a:theme>`;

const SLICE_MASTER_XML = `
<p:sldMaster xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <p:cSld>
    <p:bg><p:bgPr><a:solidFill><a:srgbClr val="1B6FA8"/></a:solidFill></p:bgPr></p:bg>
    <p:spTree/>
  </p:cSld>
  <p:clrMap bg1="dk1" tx1="lt1" bg2="dk2" tx2="lt2" accent1="accent1"/>
  <p:txStyles>
    <p:titleStyle>
      <a:lvl1pPr algn="l">
        <a:defRPr sz="3600" cap="all">
          <a:solidFill><a:schemeClr val="tx1"/></a:solidFill>
        </a:defRPr>
      </a:lvl1pPr>
    </p:titleStyle>
    <p:bodyStyle>
      <a:lvl1pPr algn="l">
        <a:defRPr sz="2000" cap="none">
          <a:solidFill><a:schemeClr val="bg2"><a:lumMod val="75000"/></a:schemeClr></a:solidFill>
        </a:defRPr>
      </a:lvl1pPr>
    </p:bodyStyle>
  </p:txStyles>
</p:sldMaster>`;

const SLICE_LAYOUT_XML = `
<p:sldLayout xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:cxnSp>
        <p:nvCxnSpPr><p:cNvPr id="10" name="Diagonal Line"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr>
        <p:spPr>
          <a:xfrm flipH="1"><a:off x="8000000" y="0"/><a:ext cx="4000000" cy="6858000"/></a:xfrm>
          <a:prstGeom prst="line"><a:avLst/></a:prstGeom>
          <a:ln w="12700"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill></a:ln>
        </p:spPr>
      </p:cxnSp>
    </p:spTree>
  </p:cSld>
</p:sldLayout>`;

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

const SLIDE_RELS = `
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdLayout" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
</Relationships>`;

const LAYOUT_RELS = `
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdMaster" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`;

describe('PPTX Slice Theme Fidelity (connectors, cap=all, bodyStyle idx=1, bg1 white text, mixed align, rot)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('imports connectors, uppercase cap=all, bodyStyle color on idx=1, white bg1 text, per-paragraph align, and preserves rot', async () => {
        const slideXml = `
<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>
        <p:spPr><a:xfrm rot="21332071"><a:off x="500000" y="500000"/><a:ext cx="10000000" cy="1200000"/></a:xfrm></p:spPr>
        <p:txBody>
          <a:bodyPr/>
          <a:p><a:r><a:rPr lang="ru-RU"><a:solidFill><a:schemeClr val="bg1"/></a:solidFill></a:rPr><a:t>слово христово</a:t></a:r></a:p>
          <a:p><a:pPr algn="r"/><a:r><a:rPr lang="ru-RU"><a:solidFill><a:schemeClr val="bg1"/></a:solidFill></a:rPr><a:t>Колос 3:16</a:t></a:r></a:p>
        </p:txBody>
      </p:sp>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="3" name="Body"/><p:cNvSpPr/><p:nvPr><p:ph idx="1"/></p:nvPr></p:nvSpPr>
        <p:spPr><a:xfrm rot="475052"><a:off x="500000" y="2500000"/><a:ext cx="10000000" cy="1200000"/></a:xfrm></p:spPr>
        <p:txBody>
          <a:bodyPr/>
          <a:p><a:r><a:rPr lang="ru-RU" sz="6600"/><a:t>Обильных вам благословений!</a:t></a:r></a:p>
        </p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
</p:sld>`;

        (JSZip.loadAsync as ReturnType<typeof vi.fn>).mockResolvedValue(buildMockZip({
            'ppt/presentation.xml': PRES_XML,
            'ppt/_rels/presentation.xml.rels': PRES_RELS,
            'ppt/theme/theme1.xml': SLICE_THEME_XML,
            'ppt/slides/slide1.xml': slideXml,
            'ppt/slides/_rels/slide1.xml.rels': SLIDE_RELS,
            'ppt/slideLayouts/slideLayout1.xml': SLICE_LAYOUT_XML,
            'ppt/slideLayouts/_rels/slideLayout1.xml.rels': LAYOUT_RELS,
            'ppt/slideMasters/slideMaster1.xml': SLICE_MASTER_XML,
        }));

        const pres = await PptxImportService.convert(new File([''], 'slice.pptx'));
        expect(pres.slides).toHaveLength(1);
        const firstSlide = pres.slides[0] as ICanvasSlide;
        const items = firstSlide.content.canvasItems || [];

        // 1. Diagonal white connector from slideLayout1
        const connector = items.find(i => i.type === 'path');
        expect(connector).toBeDefined();
        expect(connector?.strokes?.[0]?.color?.toUpperCase()).toBe('#FFFFFF');
        expect(connector?.path?.nodes?.[0]).toMatchObject({ x: 100, y: 0 });
        expect(connector?.path?.nodes?.[1]).toMatchObject({ x: 0, y: 100 });

        // 2. Title: cap="all" -> UPPERCASE, bg1 -> #FFFFFF, mixed per-paragraph align, rot preserved
        const titleItem = items.find(i => i.type === 'text' && i.text?.content.includes('СЛОВО ХРИСТОВО'));
        expect(titleItem).toBeDefined();
        expect(titleItem?.text?.color?.toUpperCase()).toBe('#FFFFFF');
        expect(titleItem?.text?.content).toContain('text-align:left');
        expect(titleItem?.text?.content).toContain('text-align:right');
        expect(titleItem?.text?.content).toContain('КОЛОС 3:16');
        expect(titleItem?.rotation).toBeCloseTo(21332071 / 60000, 2);

        // 3. Body placeholder (<p:ph idx="1"/> without type): inherits bodyStyle dark-blue (#0F496F) and keeps rot
        const bodyItem = items.find(i => i.type === 'text' && i.text?.content.includes('Обильных вам благословений!'));
        expect(bodyItem).toBeDefined();
        expect(bodyItem?.text?.color?.toUpperCase()).toBe('#0F496F');
        expect(bodyItem?.rotation).toBeCloseTo(475052 / 60000, 2);
    });
});
