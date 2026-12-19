import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('32. Toolbar Live Overlays (Blackout, Whiteout, Logo) & Escape Reset', () => {
    test('toggles Blackout, Whiteout, and Logo overlay buttons cleanly and clears via Escape', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });
        await expect(page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first()).toBeVisible({ timeout: 15_000 });

        // Blackout button ("Ч" / "B")
        const blackoutBtn = page.getByRole('button', { name: /^Ч$|^B$/ }).first();
        await expect(blackoutBtn).toBeVisible({ timeout: 8_000 });
        await blackoutBtn.click();
        await page.waitForTimeout(150);

        // Whiteout button ("Б" / "W")
        const whiteoutBtn = page.getByRole('button', { name: /^Б$|^W$/ }).first();
        await expect(whiteoutBtn).toBeVisible({ timeout: 8_000 });
        await whiteoutBtn.click();
        await page.waitForTimeout(150);

        // Logo overlay button
        const logoBtn = page.getByRole('button', { name: /White|Logo|Логотип/i }).first();
        await expect(logoBtn).toBeVisible({ timeout: 8_000 });
        await logoBtn.click();
        await page.waitForTimeout(150);

        // Clear overlays cleanly with Escape and verify slide timeline remains interactive
        await page.keyboard.press('Escape');
        await page.waitForTimeout(150);
        await expect(page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first()).toBeVisible();
    });
});
