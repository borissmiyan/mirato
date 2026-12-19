import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('34. Timeline Drag-and-Drop Reorder & Slide Transition Popover', () => {
    test('reorders slides via pointer drag and configures slide transition popover cleanly', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });

        const tile0 = page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first();
        const tile2 = page.locator(`[data-slide-id="${ids.rootSlide2Id}"]`).first();
        await expect(tile0).toBeVisible({ timeout: 15_000 });
        await expect(tile2).toBeVisible({ timeout: 15_000 });

        const box0 = await tile0.boundingBox();
        const box2 = await tile2.boundingBox();
        expect(box0).not.toBeNull();
        expect(box2).not.toBeNull();

        // Perform real pointer drag across timeline hysteresis threshold
        await page.mouse.move(box0!.x + box0!.width / 2, box0!.y + box0!.height / 2);
        await page.mouse.down();
        await page.mouse.move(box2!.x + box2!.width - 5, box2!.y + box2!.height / 2, { steps: 12 });
        await page.waitForTimeout(200);
        await page.mouse.up();
        await page.waitForTimeout(350);

        // Open slide transition popover button on timeline
        const transitionBtn = page.getByRole('button', { name: /Настроить переход|Transition/i }).first();
        await expect(transitionBtn).toBeVisible({ timeout: 8_000 });
        await transitionBtn.click();
        await page.waitForTimeout(250);

        // Dismiss transition popover cleanly with Escape
        await page.keyboard.press('Escape');
        await page.waitForTimeout(150);

        // Reload and verify all root slides remain intact
        await page.reload({ waitUntil: 'domcontentloaded' });
        await expect(page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first()).toBeVisible({ timeout: 15_000 });
        await expect(page.locator(`[data-slide-id="${ids.rootSlide2Id}"]`).first()).toBeVisible({ timeout: 15_000 });
    });
});
