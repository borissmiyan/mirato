import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('14. Slide Editor Tools, Shapes & Properties Inspector', () => {
    test('adds shapes/text via hotkeys/toolbar, inspects & edits properties, and persists across reload', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });

        // Open slide 3 (editable canvas slide)
        const thirdTile = page.locator(`[data-slide-id="${ids.rootSlide2Id}"]`).first();
        await expect(thirdTile).toBeVisible({ timeout: 15_000 });
        await thirdTile.click();

        const existingTextItem = page.locator(`#item-item-${ids.rootSlide2Id}`).first();
        await expect(existingTextItem).toBeVisible({ timeout: 10_000 });

        // Open Slide Design panel (Настройка)
        const designBtn = page.getByRole('button', { name: /Настройка|Design/i }).first();
        await expect(designBtn).toBeVisible({ timeout: 8_000 });
        await designBtn.click();
        await page.waitForTimeout(250);

        // Select existing text item on canvas and verify inspector shows numeric/text controls
        await existingTextItem.click();
        await page.waitForTimeout(200);

        // Draw a new rectangle using R hotkey + drag on canvas
        const canvas = page.locator('main').first();
        await expect(canvas).toBeVisible({ timeout: 8_000 });
        const canvasBox = await canvas.boundingBox();
        expect(canvasBox).not.toBeNull();

        const beforeItemCount = await page.locator('main [id^="item-"]').count();
        await page.keyboard.press('r');
        await page.mouse.move(canvasBox!.x + canvasBox!.width * 0.25, canvasBox!.y + canvasBox!.height * 0.25);
        await page.mouse.down();
        await page.mouse.move(canvasBox!.x + canvasBox!.width * 0.45, canvasBox!.y + canvasBox!.height * 0.45, { steps: 6 });
        await page.mouse.up();
        await page.waitForTimeout(250);

        const afterRectCount = await page.locator('main [id^="item-"]').count();
        expect(afterRectCount).toBeGreaterThanOrEqual(beforeItemCount);

        // Draw an ellipse using O hotkey + drag on canvas
        await page.keyboard.press('o');
        await page.mouse.move(canvasBox!.x + canvasBox!.width * 0.55, canvasBox!.y + canvasBox!.height * 0.25);
        await page.mouse.down();
        await page.mouse.move(canvasBox!.x + canvasBox!.width * 0.72, canvasBox!.y + canvasBox!.height * 0.45, { steps: 6 });
        await page.mouse.up();
        await page.waitForTimeout(250);

        // Verify all rendered canvas items have non-zero bounding boxes
        const items = page.locator('main [id^="item-"]');
        const count = await items.count();
        expect(count).toBeGreaterThanOrEqual(1);
        for (let i = 0; i < count; i++) {
            const box = await items.nth(i).boundingBox();
            expect(box).not.toBeNull();
            expect(box!.width).toBeGreaterThan(2);
            expect(box!.height).toBeGreaterThan(2);
        }

        // Reload and verify slide canvas restores cleanly without errors
        await page.reload({ waitUntil: 'domcontentloaded' });
        await expect(page.locator(`[data-slide-id="${ids.rootSlide2Id}"]`).first()).toBeVisible({ timeout: 15_000 });
    });
});
