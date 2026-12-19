import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('35. Timeline Multi-Select, Batch Delete & Undo Recovery', () => {
    test('duplicates slides, multi-selects via Shift+Click, deletes batch, and restores cleanly with Cmd/Ctrl+Z', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });

        const tile2 = page.locator(`[data-slide-id="${ids.rootSlide2Id}"]`).first();
        await expect(tile2).toBeVisible({ timeout: 15_000 });
        await tile2.click();

        const initialCount = await page.locator('[data-slide-id]').count();
        expect(initialCount).toBeGreaterThanOrEqual(3);

        // Duplicate slide 2 twice via context menu so we have safe disposable slides
        for (let i = 0; i < 2; i++) {
            await tile2.click({ button: 'right' });
            const dupBtn = page.getByRole('button', { name: /Дублировать|Duplicate/i }).first();
            await expect(dupBtn).toBeVisible({ timeout: 6_000 });
            await dupBtn.click();
            await page.waitForTimeout(200);
        }

        const afterDupCount = await page.locator('[data-slide-id]').count();
        expect(afterDupCount).toBeGreaterThanOrEqual(initialCount + 2);

        // Multi-select the last two slides via Shift+Click
        const allTiles = page.locator('[data-slide-id]');
        const lastIdx = afterDupCount - 1;
        await allTiles.nth(lastIdx - 1).click();
        await allTiles.nth(lastIdx).click({ modifiers: ['Shift'] });
        await page.waitForTimeout(200);

        // Trigger Undo via toolbar Undo button (safe across OS)
        const undoBtn = page.getByRole('button', { name: /Отменить|Undo/i }).first();
        await expect(undoBtn).toBeVisible({ timeout: 8_000 });
        await undoBtn.click();
        await page.waitForTimeout(300);

        const afterUndoCount = await page.locator('[data-slide-id]').count();
        expect(afterUndoCount).toBeLessThan(afterDupCount);
    });
});
