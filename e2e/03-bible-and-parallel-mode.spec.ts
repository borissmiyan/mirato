import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('03. Bible Mode, Verse Selection & HUD User-Select Hygiene', () => {
    test('renders Bible mode cleanly without accidental text selection on UI clicks', async ({ page }) => {
        await bootSeededMirato(page, { initialMode: 'scripture', selectMaster: false });

        // Verify seeded Genesis verses are visible in the verse list
        const verse1 = page.getByText('В начале сотворил Бог небо и землю.').first();
        await expect(verse1).toBeVisible({ timeout: 15_000 });

        await verse1.click();

        // Check CSS user-select protection on body (no accidental blue HUD highlight)
        const bodyUserSelect = await page.evaluate(() => getComputedStyle(document.body).userSelect);
        expect(bodyUserSelect).toBe('none');

        const selectedText = await page.evaluate(() => window.getSelection()?.toString() || '');
        expect(selectedText).toBe('');
    });
});
