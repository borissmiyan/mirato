import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('08. Visual Regression & Layout Stability Gate', () => {
    test('main presentation workspace renders within viewport bounds without horizontal overflow', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });
        await expect(page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first()).toBeVisible({ timeout: 15_000 });

        const rootBox = await page.locator('#root').boundingBox();
        expect(rootBox).not.toBeNull();
        expect(rootBox!.width).toBeGreaterThanOrEqual(1200);
        expect(rootBox!.height).toBeGreaterThanOrEqual(700);

        const hasHorizontalOverflow = await page.evaluate(() => {
            return document.documentElement.scrollWidth > window.innerWidth + 2;
        });
        expect(hasHorizontalOverflow).toBe(false);

        if (process.env.VISUAL_REGRESSION === 'true') {
            await expect(page).toHaveScreenshot('mirato-presentation-workspace.png', {
                maxDiffPixelRatio: 0.05,
                animations: 'disabled',
            });
        }
    });
});
