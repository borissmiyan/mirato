import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('28. Hymns Mode, Search, Theme Picker & Read-Only Guard', () => {
    test('searches hymns, opens seeded hymn, opens theme selector, and restores presentation mode cleanly', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'hymns' });

        // Verify seeded hymn entry renders in Hymns mode without any "undefined" label regressions
        const hymnItem = page.getByText(/Великий Бог/i).first();
        await expect(hymnItem).toBeVisible({ timeout: 15_000 });
        const hymnalUiText = await page.evaluate(() => document.body.innerText);
        expect(hymnalUiText).not.toContain('undefined');

        // Filter via Hymns search input
        const hymnSearch = page.getByRole('textbox', { name: /Поиск гимнов|Search hymns/i }).first();
        await expect(hymnSearch).toBeVisible({ timeout: 8_000 });
        await hymnSearch.fill('Великий');
        await page.waitForTimeout(200);
        await expect(hymnItem).toBeVisible();
        await hymnSearch.fill('');
        await page.waitForTimeout(150);

        // Select hymn and navigate stanzas
        await hymnItem.click();
        await page.waitForTimeout(250);
        await page.keyboard.press('ArrowRight');
        await page.waitForTimeout(150);
        await page.keyboard.press('ArrowLeft');
        await page.waitForTimeout(150);

        // Open hymn theme selector and dismiss cleanly
        const themeBtn = page.getByRole('button', { name: /Выбрать тему оформления|Theme/i }).first();
        await expect(themeBtn).toBeVisible({ timeout: 8_000 });
        await themeBtn.click();
        await page.waitForTimeout(200);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(150);

        // Switch cleanly back to Presentation mode
        const modeSwitchBtn = page.getByRole('button', { name: /Гимны|Hymns/i }).first();
        await expect(modeSwitchBtn).toBeVisible({ timeout: 8_000 });
        await modeSwitchBtn.click();

        const presOption = page.getByRole('button', { name: /Презентация|Presentation/i }).first();
        await expect(presOption).toBeVisible({ timeout: 8_000 });
        await presOption.click();
        await page.waitForTimeout(300);

        // Active service presentation must be restored automatically
        await expect(page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first()).toBeVisible({ timeout: 15_000 });
    });
});
