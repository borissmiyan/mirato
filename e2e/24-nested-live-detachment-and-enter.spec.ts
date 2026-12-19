import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('24. Detached Live Mode & Nested-to-Root Boundary E2E', () => {
    test('toggles Linked -> Separate arrows mode, advances live past nested boundary, and launches root slide 0 cleanly via Enter', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });

        const slide0 = page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first();
        await expect(slide0).toBeVisible({ timeout: 15_000 });

        // Select slide 0 and start live via Enter
        await slide0.click();
        await page.keyboard.press('Enter');
        await page.waitForTimeout(200);

        // Must stay on root slide 0 (never jump into nested-in-nested!)
        await expect(page.getByText('В начале сотворил Бог небо и землю.').first()).toBeVisible();

        // Toggle Linked ("Связано") -> Separate ("Раздельно") mode on timeline
        const modeToggle = page.getByRole('button', { name: /Связано|Synced/i }).first();
        await expect(modeToggle).toBeVisible({ timeout: 8_000 });
        await modeToggle.click();
        await expect(page.getByRole('button', { name: /Раздельно|Separate/i }).first()).toBeVisible({ timeout: 5_000 });

        // Advance Live through the entire nested-in-nested tree in Separate mode while preview remains locked on slide 0
        for (let i = 0; i < 5; i++) {
            await page.waitForTimeout(100);
            await page.keyboard.press('ArrowRight');
        }
        // Preview must STILL show slide 0 because we are in Separate mode!
        await expect(page.getByText('В начале сотворил Бог небо и землю.').first()).toBeVisible();

        // Press H to sync Preview to the current Live slide -> must land on slide 3 ("Финальный слайд после вложенной")!
        await page.keyboard.press('h');
        await expect(page.getByText('Финальный слайд после вложенной').first()).toBeVisible({ timeout: 8_000 });
    });
});
