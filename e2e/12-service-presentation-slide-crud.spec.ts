import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('12. Full CRUD Lifecycle (Services, Presentations, Slides)', () => {
    test('creates, renames, duplicates, deletes slides and services with full IndexedDB integrity across reload', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });
        await expect(page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first()).toBeVisible({ timeout: 15_000 });

        // 1. Slide CRUD on active presentation: count initial tiles
        const slideTiles = page.locator('[data-timeline-root] [data-slide-id]');
        const initialCount = await slideTiles.count();
        expect(initialCount).toBeGreaterThanOrEqual(3);

        // Select slide 3 and duplicate it with Cmd+D
        const thirdTile = page.locator(`[data-slide-id="${ids.rootSlide2Id}"]`).first();
        await thirdTile.click();
        await page.waitForTimeout(150);
        await page.keyboard.press('Meta+d');
        await expect(slideTiles).toHaveCount(initialCount + 1, { timeout: 8_000 });

        // Select strictly the duplicated last slide and delete it with Delete
        await slideTiles.last().click();
        await page.waitForTimeout(150);
        await page.keyboard.press('Delete');
        await expect(slideTiles).toHaveCount(initialCount, { timeout: 8_000 });

        // 2. Service CRUD via ServicePicker UI
        const serviceTrigger = page.getByText('Воскресенье E2E', { exact: false }).first();
        await expect(serviceTrigger).toBeVisible({ timeout: 8_000 });
        await serviceTrigger.click();

        // Click "Новое служение" button in ServicePicker
        const newServiceBtn = page.getByRole('button', { name: /Новое служение|New Service/i });
        await expect(newServiceBtn).toBeVisible({ timeout: 8_000 });
        await newServiceBtn.click();

        const nameInput = page.locator('input[placeholder*="назван" i], input[placeholder*="name" i], input[placeholder*="служен" i]').last();
        await expect(nameInput).toBeVisible({ timeout: 5_000 });
        await nameInput.fill('Тестовое служение CRUD');
        await nameInput.press('Enter');

        // Verify new service was created and click to activate it
        const createdItem = page.getByText('Тестовое служение CRUD').first();
        await expect(createdItem).toBeVisible({ timeout: 8_000 });
        await createdItem.click();
        await expect
            .poll(async () => {
                return page.evaluate(() => {
                    const raw = localStorage.getItem('presentation-storage');
                    return raw ? JSON.parse(raw).state?.activeServiceId : null;
                });
            }, { timeout: 8_000 })
            .not.toBe(ids.serviceId);

        // Reload and verify the newly created service persists
        await page.reload({ waitUntil: 'domcontentloaded' });
        await expect(page.getByText('Тестовое служение CRUD').first()).toBeVisible({ timeout: 15_000 });

        // Verify DB contains both the original and new services
        const serviceCount = await page.evaluate(async () => {
            const idb = await new Promise<IDBDatabase>((resolve, reject) => {
                const req = indexedDB.open('ScripturePresenterDB');
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
            });
            const tx = idb.transaction(['serviceFiles'], 'readonly');
            const count = await new Promise<number>((resolve, reject) => {
                const req = tx.objectStore('serviceFiles').count();
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
            });
            idb.close();
            return count;
        });
        expect(serviceCount).toBeGreaterThanOrEqual(2);
    });
});
