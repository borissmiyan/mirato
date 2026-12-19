import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('33. Inline Text Editing & Anti-Collapse Persistence', () => {
    test('double-clicks canvas text item, edits Cyrillic content, stays non-collapsed, and persists across reload', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });

        const editableTile = page.locator(`[data-slide-id="${ids.rootSlide2Id}"]`).first();
        await expect(editableTile).toBeVisible({ timeout: 15_000 });
        await editableTile.click();

        const textItem = page.locator(`#item-item-${ids.rootSlide2Id}`).first();
        await expect(textItem).toBeVisible({ timeout: 10_000 });

        // Enter inline edit mode via double-click
        await textItem.dblclick();
        await page.waitForTimeout(250);

        const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
        await page.keyboard.press(`${mod}+a`);
        await page.keyboard.type('Благодать и мир вам!', { delay: 15 });
        await page.keyboard.press('Escape');
        await page.waitForTimeout(300);

        // Anti-collapse invariant: text box must remain visibly sized (> 20px x 12px)
        const box = await textItem.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.width).toBeGreaterThan(20);
        expect(box!.height).toBeGreaterThan(12);
        await expect(textItem).toContainText(/Благодать и мир вам!/i);

        // Reload and verify edited text persisted in IndexedDB
        await page.reload({ waitUntil: 'domcontentloaded' });
        const reloadedTile = page.locator(`[data-slide-id="${ids.rootSlide2Id}"]`).first();
        await expect(reloadedTile).toBeVisible({ timeout: 15_000 });
        await reloadedTile.click();
        await expect(page.locator(`#item-item-${ids.rootSlide2Id}`).first()).toContainText(/Благодать и мир вам!/i, { timeout: 10_000 });
    });
});
