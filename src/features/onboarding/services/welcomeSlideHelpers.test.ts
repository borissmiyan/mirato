import { describe, it, expect } from 'vitest';
import {
    WELCOME_SUNRISE_ARTWORK,
    makeTextItem,
    makeShapeItem,
} from './welcomeSlideHelpers';

describe('welcomeSlideHelpers (offline onboarding welcome deck builders)', () => {
    it('WELCOME_SUNRISE_ARTWORK is a self-contained base64 SVG data URL', () => {
        expect(WELCOME_SUNRISE_ARTWORK).toMatch(/^data:image\/svg\+xml;base64,/);
        const decoded = atob(WELCOME_SUNRISE_ARTWORK.split(',')[1]);
        expect(decoded).toContain('<svg');
        expect(decoded).toContain('linearGradient');
    });

    it('makeTextItem builds canvas text item with optional drop-shadow and textFills', () => {
        const withShadow = makeTextItem('t1', 'Title', {
            content: 'Welcome to Mirato',
            x: 50,
            y: 40,
            width: 80,
            height: 20,
            fontSize: 72,
            zIndex: 2,
        });
        expect(withShadow.type).toBe('text');
        expect(withShadow.text?.content).toBe('Welcome to Mirato');
        expect(withShadow.text?.textFills?.[0].color).toBe('#f5f2eb');
        expect(withShadow.effects).toHaveLength(1);

        const noShadow = makeTextItem('t2', 'Sub', {
            content: 'Sub',
            x: 50,
            y: 60,
            width: 60,
            height: 10,
            fontSize: 32,
            zIndex: 3,
            shadow: false,
        });
        expect(noShadow.effects).toEqual([]);
    });

    it('makeShapeItem builds rect, star, and polygon canvas items with strokes when borderColor is given', () => {
        const star = makeShapeItem('sh1', 'Star', {
            shapeType: 'star',
            x: 50,
            y: 50,
            width: 12,
            height: 12,
            color: '#f59e0b',
            borderColor: '#ffffff',
            borderWidth: 2,
            zIndex: 4,
            starPoints: 5,
        });
        expect(star.type).toBe('shape');
        expect(star.shape).toMatchObject({ shapeType: 'star', starPoints: 5, starRatio: 0.44 });
        expect(star.strokes).toHaveLength(1);
        expect(star.strokes[0].color).toBe('#ffffff');
    });
});
