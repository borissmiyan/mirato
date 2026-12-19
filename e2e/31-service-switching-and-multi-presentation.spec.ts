import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('31. Multi-Presentation Switching & Persistence Within Active Service', () => {
    test('switches between presentations inside active service, updates timeline, and persists exact selection across reload', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });
        await expect(page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first()).toBeVisible({ timeout: 15_000 });

        // Open presentation picker dropdown at the bottom of the middle pane
        const presPickerBtn = page.getByRole('button', { name: /Воскресное служение/i }).first();
        await expect(presPickerBtn).toBeVisible({ timeout: 8_000 });
        await presPickerBtn.click();
        await page.waitForTimeout(200);

        // Switch to the second presentation seeded inside the same service
        const secondPresBtn = page.getByText(/Проповедь \(вторая преза\)/i).first();
        await expect(secondPresBtn).toBeVisible({ timeout: 8_000 });
        await secondPresBtn.click();
        await page.waitForTimeout(300);

        // Verify persisted state updated activePresentationId while keeping activeServiceId intact
        const persistedAfterSwitch = await page.evaluate(() => {
            const raw = localStorage.getItem('presentation-storage');
            return raw ? JSON.parse(raw).state : null;
        });
        expect(persistedAfterSwitch?.activeServiceId).toBe(ids.serviceId);
        expect(persistedAfterSwitch?.activePresentationId).toBe(ids.secondPresId);

        // Reload and verify the second presentation stays active
        await page.reload({ waitUntil: 'domcontentloaded' });
        await expect(page.locator('[data-slide-id]').first()).toBeVisible({ timeout: 15_000 });

        const persistedAfterReload = await page.evaluate(() => {
            const raw = localStorage.getItem('presentation-storage');
            return raw ? JSON.parse(raw).state : null;
        });
        expect(persistedAfterReload?.activeServiceId).toBe(ids.serviceId);
        expect(persistedAfterReload?.activePresentationId).toBe(ids.secondPresId);
    });
});
