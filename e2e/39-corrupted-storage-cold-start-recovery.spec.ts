import { test, expect } from './fixtures/strictTest';

test.describe('39. Corrupted LocalStorage & Stale IDs Cold-Start Recovery', () => {
    test('recovers cleanly from stale deleted service/presentation IDs without white screen or runtime errors', async ({ page }) => {
        await page.addInitScript(() => {
            localStorage.setItem('mirato_onboarding_completed_v1', 'true');
            localStorage.setItem('i18nextLng', 'ru');
            localStorage.setItem('app-mode', JSON.stringify('presentation'));
            // Simulate stale/deleted IDs left over from a deleted service
            localStorage.setItem(
                'presentation-storage',
                JSON.stringify({
                    state: {
                        activeServiceId: 'non-existent-service-999',
                        activePresentationId: 'non-existent-pres-999',
                        previewSlideId: 'non-existent-slide-999',
                    },
                    version: 0,
                }),
            );
        });

        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('#root')).toBeVisible({ timeout: 15_000 });
        await page.waitForTimeout(1000);

        // App must render interactive UI (Settings button + Mode Switcher) instead of crashing
        await expect(page.getByRole('button', { name: /Настройки|Settings/i }).first()).toBeVisible({ timeout: 15_000 });
        const box = await page.locator('#root').boundingBox();
        expect(box).not.toBeNull();
        expect(box!.width).toBeGreaterThan(600);
        expect(box!.height).toBeGreaterThan(400);
    });
});
