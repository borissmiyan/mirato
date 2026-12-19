import { describe, it, expect } from 'vitest';
import { buildWelcomePresentation, WELCOME_PRESENTATION_ID } from './welcomeServiceSeeder';

describe('welcomeServiceSeeder', () => {
    it('builds a rich Welcome Presentation with text, shapes, offline photo artwork, and timer', () => {
        const pres = buildWelcomePresentation('ru');
        expect(pres.id).toBe(WELCOME_PRESENTATION_ID);
        expect(pres.slides).toHaveLength(4);

        const hero = pres.slides[0];
        expect(hero?.type).toBe('normal');
        if (hero?.type === 'normal') {
            const types = new Set((hero.content.canvasItems ?? []).map(i => i.type));
            expect(types.has('shape')).toBe(true);
            expect(types.has('text')).toBe(true);
        }

        const photoSlide = pres.slides[1];
        expect(photoSlide?.type).toBe('normal');
        if (photoSlide?.type === 'normal') {
            const bgImg = (photoSlide.backgroundOverride ?? []).find(l => l.type === 'image');
            expect(bgImg?.image?.url?.startsWith('data:image/svg+xml')).toBe(true);
        }

        const shapesSlide = pres.slides[2];
        expect(shapesSlide?.type).toBe('normal');
        if (shapesSlide?.type === 'normal') {
            const shapeTypes = new Set(
                (shapesSlide.content.canvasItems ?? [])
                    .filter(i => i.type === 'shape')
                    .map(i => i.shape?.shapeType)
            );
            expect(shapeTypes.has('polygon')).toBe(true);
            expect(shapeTypes.has('circle')).toBe(true);
            expect(shapeTypes.has('star')).toBe(true);
            expect(shapeTypes.has('rect')).toBe(true);
        }

        const timerSlide = pres.slides[3];
        expect(timerSlide?.type).toBe('normal');
        if (timerSlide?.type === 'normal') {
            expect(timerSlide.timerSettings?.duration).toBe(300);
        }
    });

    it('supports English localization cleanly', () => {
        const pres = buildWelcomePresentation('en');
        expect(pres.name).toContain('Welcome to Mirato');
    });
});
