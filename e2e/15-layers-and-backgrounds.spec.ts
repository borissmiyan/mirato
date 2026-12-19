import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('15. Multi-Layer Stacking, Grouping & Slide Backgrounds', () => {
    test('duplicates layers, opens design/background controls, groups & ungroups without errors', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });

        const thirdTile = page.locator(`[data-slide-id="${ids.rootSlide2Id}"]`).first();
        await expect(thirdTile).toBeVisible({ timeout: 15_000 });
        await thirdTile.click();

        const firstItem = page.locator(`#item-item-${ids.rootSlide2Id}`).first();
        await expect(firstItem).toBeVisible({ timeout: 10_000 });

        // Select text item on canvas and duplicate it via Cmd+D to create multi-layer stack
        await firstItem.click();
        await page.waitForTimeout(150);
        await page.keyboard.press('Meta+d');
        await page.waitForTimeout(250);

        // Open Slide Design panel and verify background/layer tabs render cleanly
        const designBtn = page.getByRole('button', { name: /Настройка|Design/i }).first();
        await expect(designBtn).toBeVisible();
        await designBtn.click();
        await page.waitForTimeout(250);

        // Verify Slide Design panel and canvas stay visible
        await expect(page.locator('[data-slide-design-panel="true"]').first()).toBeVisible({ timeout: 8_000 });
        await expect(page.locator('main').first()).toBeVisible();

        // Select the top-most duplicated item on canvas and test Group (Cmd+G) + Ungroup (Cmd+Shift+G)
        await page.locator('main [id^="item-"]').last().click({ force: true });
        await page.keyboard.press('Meta+a');
        await page.keyboard.press('Meta+g');
        await page.waitForTimeout(150);
        await page.keyboard.press('Meta+Shift+g');
        await page.waitForTimeout(150);

        await expect(page.locator('main').first()).toBeVisible();
    });
});
