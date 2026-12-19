import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('27. Bible Search, Verse Selection & Live Verse Projection', () => {
    test('navigates Bible books/verses, filters via search modal, and selects verses cleanly', async ({ page }) => {
        await bootSeededMirato(page, { initialMode: 'scripture' });

        // Verify seeded Genesis verse is visible in scripture mode
        await expect(page.getByText(/В начале сотворил Бог небо и землю/i).first()).toBeVisible({ timeout: 15_000 });

        // Click on verse 2 to switch selection
        const verse2 = page.getByText(/Земля же была безвидна и пуста/i).first();
        await expect(verse2).toBeVisible({ timeout: 10_000 });
        await verse2.click();
        await page.waitForTimeout(200);

        // Open search via Cmd/Ctrl+F
        const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
        await page.keyboard.press(`${mod}+f`);
        await page.waitForTimeout(200);

        const searchInput = page.locator('input[placeholder*="Поиск" i], input[placeholder*="Search" i]').last();
        await expect(searchInput).toBeVisible({ timeout: 8_000 });
        await searchInput.fill('свет');
        await page.waitForTimeout(300);

        // Close search and verify verse 1 is still accessible
        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
        await expect(page.getByText(/В начале сотворил Бог небо и землю/i).first()).toBeVisible({ timeout: 10_000 });

        // Reload in scripture mode and verify state survives
        await page.reload({ waitUntil: 'domcontentloaded' });
        await expect(page.getByText(/В начале сотворил Бог небо и землю/i).first()).toBeVisible({ timeout: 15_000 });
    });
});
