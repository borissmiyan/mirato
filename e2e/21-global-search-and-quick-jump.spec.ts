import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('21. Global Search & Quick Jump (Cmd+F)', () => {
    test('opens quick search via Cmd+F, queries Bible & presentation content, and closes cleanly with Escape', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });
        await expect(page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first()).toBeVisible({ timeout: 15_000 });

        // Open global quick search with Cmd+F
        await page.keyboard.press('Meta+f');
        await page.waitForTimeout(200);

        const searchInput = page.locator('input[placeholder*="Поиск" i], input[placeholder*="Search" i]').last();
        await expect(searchInput).toBeVisible({ timeout: 8_000 });
        await searchInput.fill('свет');
        await page.waitForTimeout(300);

        // Close modal cleanly with Escape
        await page.keyboard.press('Escape');
        await page.waitForTimeout(150);
        await expect(page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first()).toBeVisible();
    });
});
