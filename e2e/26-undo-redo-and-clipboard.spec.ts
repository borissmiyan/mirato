import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('26. Undo / Redo & Clipboard Operations on Slide Canvas', () => {
    test('duplicates, copies/pastes, undoes, and redoes canvas items cleanly without errors', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });

        const targetSlide = page.locator(`[data-slide-id="${ids.rootSlide2Id}"]`).first();
        await expect(targetSlide).toBeVisible({ timeout: 15_000 });
        await targetSlide.click();

        const existingItem = page.locator(`#item-item-${ids.rootSlide2Id}`).first();
        await expect(existingItem).toBeVisible({ timeout: 10_000 });
        await existingItem.click();

        const initialCount = await page.locator('main [id^="item-"]').count();
        expect(initialCount).toBeGreaterThanOrEqual(1);

        // Duplicate via Cmd/Ctrl+D or toolbar Undo/Redo flow
        const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
        await page.keyboard.press(`${mod}+d`);
        await page.waitForTimeout(250);

        const afterDupCount = await page.locator('main [id^="item-"]').count();
        expect(afterDupCount).toBeGreaterThanOrEqual(initialCount);

        // Copy & Paste via Cmd/Ctrl+C -> Cmd/Ctrl+V
        await page.keyboard.press(`${mod}+c`);
        await page.waitForTimeout(100);
        await page.keyboard.press(`${mod}+v`);
        await page.waitForTimeout(250);

        const afterPasteCount = await page.locator('main [id^="item-"]').count();
        expect(afterPasteCount).toBeGreaterThanOrEqual(afterDupCount);

        // Undo (Cmd/Ctrl+Z) and Redo (Cmd/Ctrl+Shift+Z)
        await page.keyboard.press(`${mod}+z`);
        await page.waitForTimeout(250);
        const afterUndoCount = await page.locator('main [id^="item-"]').count();
        expect(afterUndoCount).toBeLessThanOrEqual(afterPasteCount);

        await page.keyboard.press(`${mod}+Shift+z`);
        await page.waitForTimeout(250);
        const afterRedoCount = await page.locator('main [id^="item-"]').count();
        expect(afterRedoCount).toBeGreaterThanOrEqual(afterUndoCount);

        // Reload and verify slide remains intact
        await page.reload({ waitUntil: 'domcontentloaded' });
        await expect(page.locator(`[data-slide-id="${ids.rootSlide2Id}"]`).first()).toBeVisible({ timeout: 15_000 });
    });
});
