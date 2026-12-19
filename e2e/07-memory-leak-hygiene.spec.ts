import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('07. E2E Memory Leak & Resource Hygiene Gate', () => {
    test('repeated slide & presentation navigation does not leak excessive JS heap', async ({ page, browserName }) => {
        // @allow-conditional-skip: CDP HeapProfiler is Chromium-only
        test.skip(browserName !== 'chromium', 'CDP HeapProfiler is only available in Chromium');

        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });
        await expect(page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first()).toBeVisible({ timeout: 15_000 });

        const client = await page.context().newCDPSession(page);
        await client.send('HeapProfiler.enable');
        await client.send('HeapProfiler.collectGarbage');
        await page.waitForTimeout(300);

        const getHeapSizeMb = async (): Promise<number> => {
            await client.send('HeapProfiler.collectGarbage');
            const evalRes = await client.send('Runtime.evaluate', {
                expression: 'window.performance && window.performance.memory ? window.performance.memory.usedJSHeapSize : 0',
                returnByValue: true,
            });
            const bytes = typeof evalRes.result.value === 'number' ? evalRes.result.value : 0;
            return bytes / (1024 * 1024);
        };

        const initialHeapMb = await getHeapSizeMb();

        // Repeatedly traverse forward & backward through nested presentations
        for (let cycle = 0; cycle < 3; cycle++) {
            for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
            for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowLeft');
        }

        await page.waitForTimeout(400);
        const finalHeapMb = await getHeapSizeMb();

        if (initialHeapMb > 0 && finalHeapMb > 0) {
            expect(finalHeapMb - initialHeapMb).toBeLessThan(45);
        } else {
            await expect(page.locator('#root')).toBeVisible();
        }
    });
});
