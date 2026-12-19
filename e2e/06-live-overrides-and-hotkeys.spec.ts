import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('06. Live Overrides & Detached Preview Hotkeys', () => {
    test('toggles Blackout (B), Whiteout (W), Logo (L), and detached preview navigation (Meta+ArrowRight / H)', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });

        const slide0 = page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first();
        await expect(slide0).toBeVisible({ timeout: 15_000 });
        await slide0.click();

        // Launch live via Enter on slide 0
        await page.keyboard.press('Enter');
        await page.waitForTimeout(200);

        // Toggle overrides B -> B, W -> W, L -> L cleanly without runtime errors
        for (const key of ['b', 'b', 'w', 'w', 'l', 'l']) {
            await page.keyboard.press(key);
            await page.waitForTimeout(100);
        }

        // Detached preview advance (Meta+ArrowRight) moves preview without losing live slide,
        // and pressing H syncs preview back to the live slide (root-s0)
        await page.keyboard.press('Meta+ArrowRight');
        await page.waitForTimeout(200);
        await page.keyboard.press('h');
        await expect(page.getByText('В начале сотворил Бог небо и землю.').first()).toBeVisible({ timeout: 8_000 });
    });
});
