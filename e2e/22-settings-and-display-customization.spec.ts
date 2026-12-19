import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('22. Settings Modal & Display / Bible / Hymns / Data Tabs', () => {
    test('opens Settings modal, switches across all major settings sections, and closes cleanly', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });
        await expect(page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first()).toBeVisible({ timeout: 15_000 });

        const settingsBtn = page.getByRole('button', { name: /Настройки|Settings/i }).first();
        await expect(settingsBtn).toBeVisible({ timeout: 8_000 });
        await settingsBtn.click();
        await page.waitForTimeout(300);

        // Verify Settings modal opens and walk through all 8 major configuration sections
        const heading = page.getByRole('heading', { name: /Настройки|Settings/i, level: 1 }).first();
        await expect(heading).toBeVisible({ timeout: 8_000 });

        for (const tabName of [
            /Экраны/i,
            /Данные/i,
            /Перекрытия/i,
            /Горячие клавиши/i,
            /Удалённое управление/i,
            /Экран Сцены/i,
            /О приложении/i,
            /Общие/i,
        ]) {
            const tabBtn = page.getByRole('button', { name: tabName }).first();
            await expect(tabBtn).toBeVisible({ timeout: 5_000 });
            await tabBtn.click();
            await page.waitForTimeout(100);
        }

        // Close settings modal cleanly via "Закрыть"
        const closeBtn = page.getByRole('button', { name: /Закрыть|Close/i }).first();
        await closeBtn.click();
        await expect(heading).toBeHidden({ timeout: 8_000 });
        await expect(page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first()).toBeVisible();
    });
});
