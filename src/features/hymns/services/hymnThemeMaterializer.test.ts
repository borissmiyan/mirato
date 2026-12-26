import { describe, it, expect } from 'vitest';
import type { ICanvasSlide, IPresentationFile } from '@/core/types';
import type { IHymnTheme } from '@/core/types/hymn';
import { SOURCE_THEME_ID } from './hymnThemeConstants';
import {
    materializeTheme,
    resolveHymnThemeFromList,
    materializeHymnPresentation,
} from './hymnThemeMaterializer';

function makeSlide(id: string, order: number, width = 60): ICanvasSlide {
    return {
        id,
        type: 'normal',
        blockId: 'b-1',
        order,
        templateId: 'blank',
        backgroundOverride: [{ id: 'src-bg', type: 'color', color: '#001122', visible: true, opacity: 1, blendMode: 'normal' }],
        content: {
            variables: {},
            canvasItems: [
                {
                    id: `txt-${id}`,
                    type: 'text',
                    x: 50,
                    y: 50,
                    width,
                    height: 40,
                    rotation: 0,
                    zIndex: 1,
                    locked: false,
                    visible: true,
                    fills: [],
                    strokes: [],
                    text: {
                        content: 'Свят, Свят, Свят',
                        fontSize: 48,
                        fontFamily: 'Inter',
                        fontWeight: '400',
                        resizingMode: 'fixed',
                        alignHorizontal: 'center',
                        alignVertical: 'middle',
                    },
                },
            ],
        },
    };
}

const sampleTheme: IHymnTheme = {
    id: 'gold-cathedral',
    name: 'Gold Cathedral',
    isDefault: false,
    background: [{ id: 'bg-gold', type: 'color', color: '#1a1205', visible: true, opacity: 1, blendMode: 'normal' }],
    textStyle: {
        fontFamily: 'Georgia',
        fontSize: 64,
        color: '#F5E6C8',
        alignHorizontal: 'center',
        alignVertical: 'middle',
        lineHeight: 1.3,
    },
    textAnchor: 'bottom-left',
};

describe('hymnThemeMaterializer', () => {
    it('leaves source slide untouched when SOURCE_THEME_ID is selected', () => {
        const slide = makeSlide('s0', 0);
        const res = materializeTheme(slide, { ...sampleTheme, id: SOURCE_THEME_ID }, 0);
        expect(res.background[0].color).toBe('#001122');
        expect(res.canvasItems[0].width).toBe(60);
    });

    it('enforces bold (700) on first slide and regular (400) on subsequent slides with anchor geometry', () => {
        const first = materializeTheme(makeSlide('s0', 0), sampleTheme, 0);
        const second = materializeTheme(makeSlide('s1', 1), sampleTheme, 1);

        expect(first.canvasItems[0].text?.fontWeight).toBe('700');
        expect(first.canvasItems[0].text?.isBold).toBe(true);
        expect(first.canvasItems[0].x).toBe(7);
        expect(first.canvasItems[0].y).toBe(88);
        expect(first.canvasItems[0].pivotX).toBe(0);
        expect(first.canvasItems[0].pivotY).toBe(100);

        expect(second.canvasItems[0].text?.fontWeight).toBe('400');
        expect(second.canvasItems[0].text?.isBold).toBe(false);
    });

    it('expands narrow legacy .mrtp text boxes (<88% width) when theme has no explicit textAnchor', () => {
        const themeNoAnchor: IHymnTheme = { ...sampleTheme, textAnchor: undefined };
        const res = materializeTheme(makeSlide('s0', 0, 58), themeNoAnchor, 0);
        expect(res.canvasItems[0].width).toBe(90);
        expect(res.canvasItems[0].height).toBeGreaterThanOrEqual(82);
    });

    it('resolves theme from list and materializes full hymn presentation', () => {
        expect(resolveHymnThemeFromList(SOURCE_THEME_ID, [sampleTheme])).toBeNull();
        expect(resolveHymnThemeFromList('gold-cathedral', [sampleTheme])?.id).toBe('gold-cathedral');

        const pres: IPresentationFile = {
            id: 'hymn-1',
            name: 'Гимн 1',
            createdAt: new Date(),
            updatedAt: new Date(),
            slides: [makeSlide('s0', 0), makeSlide('s1', 1)],
        };

        const materialized = materializeHymnPresentation(pres, sampleTheme);
        expect(materialized.slides).toHaveLength(2);
        const s0 = materialized.slides[0] as ICanvasSlide;
        const s1 = materialized.slides[1] as ICanvasSlide;
        expect(s0.backgroundOverride?.[0].color).toBe('#1a1205');
        expect(s0.content.canvasItems?.[0].text?.fontWeight).toBe('700');
        expect(s1.content.canvasItems?.[0].text?.fontWeight).toBe('400');
    });
});
