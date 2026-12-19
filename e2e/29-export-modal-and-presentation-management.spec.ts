import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('29. Presentation Management & GraceLib Library Switching', () => {
    test('switches between GraceLib sections, opens presentation list, and verifies IndexedDB consistency', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });
        await expect(page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first()).toBeVisible({ timeout: 15_000 });

        // Open Presentations section in GraceLib sidebar
        const presSection = page.getByRole('button', { name: /Презентации|Presentations/i }).first();
        await expect(presSection).toBeVisible({ timeout: 8_000 });
        await presSection.click();
        await page.waitForTimeout(250);

        // Verify seeded root presentation appears in workspace / library
        await expect(page.getByText(/Воскресное служение/i).first()).toBeVisible({ timeout: 10_000 });

        // Verify IndexedDB holds all seeded presentations intact
        const dbStats = await page.evaluate(async () => {
            const req = indexedDB.open('ScripturePresenterDB');
            const db = await new Promise<IDBDatabase>((resolve, reject) => {
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
            });
            const tx = db.transaction(['presentationFiles', 'serviceFiles'], 'readonly');
            const presCount = await new Promise<number>((res) => {
                const c = tx.objectStore('presentationFiles').count();
                c.onsuccess = () => res(c.result);
            });
            const svcCount = await new Promise<number>((res) => {
                const c = tx.objectStore('serviceFiles').count();
                c.onsuccess = () => res(c.result);
            });
            db.close();
            return { presCount, svcCount };
        });

        expect(dbStats.presCount).toBeGreaterThanOrEqual(2);
        expect(dbStats.svcCount).toBeGreaterThanOrEqual(1);
    });
});
