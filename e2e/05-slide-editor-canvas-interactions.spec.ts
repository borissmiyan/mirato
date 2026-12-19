import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('05. Slide Editor Canvas Interactions & Zero-0px Invariant', () => {
    test('renders interactive canvas text item with non-zero bounding box and supports selection', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });

        // Switch to slide 3 which has an editable canvas text item (`item-e2e-root-s2`)
        const thirdTile = page.locator(`[data-slide-id="${ids.rootSlide2Id}"]`).first();
        await expect(thirdTile).toBeVisible({ timeout: 15_000 });
        await thirdTile.click();

        const canvasItem = page.locator(`#item-item-${ids.rootSlide2Id}`).first();
        await expect(canvasItem).toBeVisible({ timeout: 10_000 });

        // Anti-collapse invariant: text container must NEVER collapse to 0px width or height
        const box = await canvasItem.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.width).toBeGreaterThan(20);
        expect(box!.height).toBeGreaterThan(10);

        // Click item to select it and verify no crash on Undo/Redo shortcuts
        await canvasItem.click();
        await page.keyboard.press('Meta+z');
        await page.keyboard.press('Meta+Shift+z');
        await expect(canvasItem).toBeVisible();
    });
});
