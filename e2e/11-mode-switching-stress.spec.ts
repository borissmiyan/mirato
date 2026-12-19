import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('11. Stress Mode Switching (Presentation ↔ Bible ↔ Hymns)', () => {
    test('survives 21 consecutive mode switches without losing active service or triggering runtime errors', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });
        await expect(page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first()).toBeVisible({ timeout: 15_000 });

        const switchMode = async (currentLabel: RegExp, targetLabel: RegExp) => {
            const trigger = page.getByRole('button', { name: currentLabel }).first();
            await expect(trigger).toBeVisible({ timeout: 8_000 });
            await trigger.click();
            const option = page.getByRole('button', { name: targetLabel }).first();
            await expect(option).toBeVisible({ timeout: 5_000 });
            await option.click();
        };

        // 7 full cycles = 21 mode switches (Presentation -> Bible -> Hymns -> Presentation)
        for (let cycle = 0; cycle < 7; cycle++) {
            await switchMode(/Презентация/i, /Писание/i);
            await expect(page.getByText('В начале сотворил Бог небо и землю.').first()).toBeVisible({ timeout: 8_000 });

            await switchMode(/Писание/i, /Гимны/i);
            await expect(page.locator('#root')).toBeVisible();

            await switchMode(/Гимны/i, /Презентация/i);
            await expect(page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first()).toBeVisible({ timeout: 8_000 });
        }

        // Verify persisted service & presentation are 100% intact after stress loop
        const persisted = await page.evaluate(() => {
            const raw = localStorage.getItem('presentation-storage');
            return raw ? JSON.parse(raw).state : null;
        });
        expect(persisted?.activeServiceId).toBe(ids.serviceId);
        expect(persisted?.activePresentationId).toBe(ids.masterPresId);
    });
});
