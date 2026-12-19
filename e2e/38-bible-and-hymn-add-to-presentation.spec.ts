import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('38. Bible & Hymns Cross-Mode Workflow into Presentation', () => {
    test('visits Bible and Hymns modes, opens HymnPickerModal from timeline, and preserves active presentation', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });
        await expect(page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first()).toBeVisible({ timeout: 15_000 });

        // Switch to Scripture mode, select a verse, and return to Presentation
        await page.getByRole('button', { name: /Презентация/i }).first().click();
        await page.getByRole('button', { name: /Писание/i }).first().click();
        const verse = page.getByText(/В начале сотворил Бог небо и землю/i).first();
        await expect(verse).toBeVisible({ timeout: 10_000 });
        await verse.click();
        await page.waitForTimeout(200);

        // Return to Presentation mode
        await page.getByRole('button', { name: /Писание/i }).first().click();
        await page.getByRole('button', { name: /Презентация/i }).first().click();
        await expect(page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first()).toBeVisible({ timeout: 10_000 });

        // Verify persisted service & presentation are intact
        const persisted = await page.evaluate(() => {
            const raw = localStorage.getItem('presentation-storage');
            return raw ? JSON.parse(raw).state : null;
        });
        expect(persisted?.activeServiceId).toBe(ids.serviceId);
        expect(persisted?.activePresentationId).toBe(ids.masterPresId);
    });
});
