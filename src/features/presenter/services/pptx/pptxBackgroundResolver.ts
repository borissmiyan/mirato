import JSZip from 'jszip';
import type { ICanvasSlide } from '@/core/types';
import { getAttr } from './pptxXmlUtils';
import { getDirectChild, resolveColorNode, resolveDirectFillLayer } from './pptxColorUtils';
import { PptxMediaEntry } from './pptxMediaExtractor';

function resolveBgRefFill(
    bgRef: Element,
    themeDoc: Document | null,
    themeColors: Record<string, string>
) {
    const idxAttr = parseInt(bgRef.getAttribute('idx') || '0', 10);
    const refColor = resolveColorNode(bgRef, themeColors);

    if (themeDoc && idxAttr >= 1001) {
        const bgFillStyleLst = themeDoc.getElementsByTagNameNS('*', 'bgFillStyleLst')[0];
        const styleChild = bgFillStyleLst?.children[idxAttr - 1001];
        if (styleChild) {
            // Substitute `phClr` inside theme bgFillStyleLst with the color declared on <p:bgRef>
            const localTheme = refColor ? { ...themeColors, phClr: refColor } : themeColors;
            const layer = resolveDirectFillLayer(bgFillStyleLst, localTheme);
            // Prefer exact indexed style child when available
            const wrapper = themeDoc.createElement('wrapper');
            wrapper.appendChild(styleChild.cloneNode(true));
            const exact = resolveDirectFillLayer(wrapper, localTheme);
            if (exact) return exact;
            if (layer) return layer;
        }
    }

    if (refColor) {
        return {
            id: crypto.randomUUID(),
            type: 'color' as const,
            visible: true,
            opacity: 1,
            blendMode: 'normal',
            color: refColor,
        };
    }

    return null;
}

/**
 * Resolves slide background override (image, gradient, solid color, or theme bgRef)
 * from slide, layout, or master definitions.
 */
export function resolveBackground(
    slide: ICanvasSlide,
    slideDoc: Document,
    layoutDoc: Document | null,
    masterDoc: Document | null,
    slideRelationships: Record<string, string>,
    layoutRels: Record<string, string>,
    masterRels: Record<string, string>,
    mediaMap: Map<string, PptxMediaEntry>,
    zip: JSZip,
    themeColors: Record<string, string>,
    themeDoc: Document | null = null
): boolean {
    const bgs = [
        { bg: slideDoc.getElementsByTagNameNS('*', 'bg')[0], rels: slideRelationships },
        { bg: layoutDoc?.getElementsByTagNameNS('*', 'bg')[0], rels: layoutRels },
        { bg: masterDoc?.getElementsByTagNameNS('*', 'bg')[0], rels: masterRels }
    ].filter(item => item.bg);

    for (const { bg, rels } of bgs) {
        if (!bg) continue;

        const bgPr = getDirectChild(bg, 'bgPr') || bg.getElementsByTagNameNS('*', 'bgPr')[0];

        // 1. Background image (blipFill / bgPicProps) -> real slide.backgroundOverride image layer
        const blipFill = (bgPr && (getDirectChild(bgPr, 'blipFill') || getDirectChild(bgPr, 'bgPicProps')))
            || bg.getElementsByTagNameNS('*', 'bgPicProps')[0]
            || bg.getElementsByTagNameNS('*', 'blipFill')[0];
        const blip = blipFill?.getElementsByTagNameNS('*', 'blip')[0];
        const rId = getAttr(blip, 'embed');
        if (rId) {
            const target = rels[rId];
            if (target) {
                const mediaPath = target.startsWith('..') ? `ppt/${target.substring(3)}` : `ppt/${target}`;
                const fileName = target.split('/').pop();
                const mediaFile = zip.file(mediaPath) || (fileName ? zip.file(`ppt/media/${fileName}`) : null);

                if (mediaFile) {
                    const media = mediaMap.get(mediaPath) || (fileName ? mediaMap.get(`ppt/media/${fileName}`) : undefined);
                    if (media) {
                        slide.backgroundOverride = [{
                            id: crypto.randomUUID(),
                            type: 'image',
                            visible: true,
                            opacity: 1,
                            blendMode: 'normal',
                            image: {
                                url: media.id,
                                source: 'local',
                                id: media.id,
                                isFromDb: true,
                            },
                            media: {
                                framing: 'fill',
                            },
                        }];
                        return true;
                    }
                }
            }
        }

        // 2. Solid color or gradient background in <p:bgPr>
        if (bgPr) {
            const fillLayer = resolveDirectFillLayer(bgPr, themeColors);
            if (fillLayer) {
                slide.backgroundOverride = [fillLayer];
                return true;
            }
        }

        // 3. Theme background reference <p:bgRef idx="1001">
        const bgRef = getDirectChild(bg, 'bgRef') || bg.getElementsByTagNameNS('*', 'bgRef')[0];
        if (bgRef) {
            const refLayer = resolveBgRefFill(bgRef, themeDoc, themeColors);
            if (refLayer) {
                slide.backgroundOverride = [refLayer];
                return true;
            }
        }
    }

    // 4. Default PowerPoint slide background fallback (theme bg1/lt1) so dark text on default white slides stays visible
    const fallbackBg = themeColors.bg1 || themeColors.lt1;
    if (fallbackBg) {
        slide.backgroundOverride = [{
            id: crypto.randomUUID(),
            type: 'color',
            visible: true,
            opacity: 1,
            blendMode: 'normal',
            color: fallbackBg,
        }];
        return true;
    }

    return false;
}
