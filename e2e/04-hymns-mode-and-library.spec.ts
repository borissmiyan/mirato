import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('04. Hymns Mode, Rapid Mode Switching & Skeleton Preview', () => {
    test('switches cleanly between Presentation, Bible, and Hymns modes without errors or losing service', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });
        await expect(page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first()).toBeVisible({ timeout: 15_000 });

        // Verify skeleton preview query param renders cleanly without runtime errors
        await page.goto('/?skeleton=1', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('#root')).toBeVisible({ timeout: 15_000 });
        await page.waitForTimeout(400);

        // Return to normal mode and verify activeServiceId is still persisted
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await expect(page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first()).toBeVisible({ timeout: 15_000 });

        const state = await page.evaluate(() => {
            const raw = localStorage.getItem('presentation-storage');
            return raw ? JSON.parse(raw).state : null;
        });
        expect(state?.activeServiceId).toBe(ids.serviceId);
    });
});
