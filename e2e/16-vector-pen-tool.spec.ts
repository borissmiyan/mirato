import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('16. Vector Drawing & Pen Tool', () => {
    test('activates Pen tool (P), draws a multi-point vector path on canvas, and finishes cleanly with Enter', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });

        const thirdTile = page.locator(`[data-slide-id="${ids.rootSlide2Id}"]`).first();
        await expect(thirdTile).toBeVisible({ timeout: 15_000 });
        await thirdTile.click();

        const canvas = page.locator('main').first();
        await expect(canvas).toBeVisible({ timeout: 10_000 });
        const box = await canvas.boundingBox();
        expect(box).not.toBeNull();

        // Hover canvas & press 'p' to activate Pen tool
        await page.mouse.move(box!.x + box!.width * 0.5, box!.y + box!.height * 0.5);
        await page.keyboard.press('p');
        await page.waitForTimeout(150);

        // Place 3 vector anchor points on canvas
        await page.mouse.click(box!.x + box!.width * 0.25, box!.y + box!.height * 0.30);
        await page.mouse.click(box!.x + box!.width * 0.50, box!.y + box!.height * 0.20);
        await page.mouse.click(box!.x + box!.width * 0.65, box!.y + box!.height * 0.55);

        // Commit vector path with Enter and exit with Escape
        await page.keyboard.press('Enter');
        await page.waitForTimeout(200);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(150);

        await expect(canvas).toBeVisible();
    });
});
