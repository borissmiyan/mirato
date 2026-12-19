import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('01. Startup & Session Persistence (Service + Presentation + Slide)', () => {
    test('restores exact service, presentation, and selected slide across page reloads', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });

        // Timeline must render the seeded master presentation slides
        const firstTile = page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first();
        await expect(firstTile).toBeVisible({ timeout: 15_000 });

        // Select slide 3 (after nested presentation) and verify it persists across full reload
        const thirdTile = page.locator(`[data-slide-id="${ids.rootSlide2Id}"]`).first();
        await expect(thirdTile).toBeVisible();
        await thirdTile.click();

        // Confirm presentation-storage persisted exact service + presentation + slide
        const persistedBefore = await page.evaluate(() => {
            const raw = localStorage.getItem('presentation-storage');
            return raw ? JSON.parse(raw).state : null;
        });
        expect(persistedBefore?.activeServiceId).toBe(ids.serviceId);
        expect(persistedBefore?.activePresentationId).toBe(ids.masterPresId);
        expect(persistedBefore?.previewSlideId).toBe(ids.rootSlide2Id);

        // Full reload simulates closing and reopening Mirato
        await page.reload({ waitUntil: 'domcontentloaded' });
        await expect(page.locator(`[data-slide-id="${ids.rootSlide2Id}"]`).first()).toBeVisible({ timeout: 15_000 });
        await page.waitForTimeout(800);

        const persistedAfter = await page.evaluate(() => {
            const raw = localStorage.getItem('presentation-storage');
            return raw ? JSON.parse(raw).state : null;
        });
        expect(persistedAfter?.activeServiceId).toBe(ids.serviceId);
        expect(persistedAfter?.activePresentationId).toBe(ids.masterPresId);
        expect(persistedAfter?.previewSlideId).toBe(ids.rootSlide2Id);

        // Verify the preview stage shows slide 3 text (not blank or reset to slide 1)
        await expect(page.getByText('Финальный слайд после вложенной').first()).toBeVisible();
    });
});
