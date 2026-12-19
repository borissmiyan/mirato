import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('30. i18n Language Switching & Responsive Viewport Integrity', () => {
    test('switches interface language RU <-> EN without raw translation keys and maintains zero horizontal overflow across viewports', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });
        await expect(page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first()).toBeVisible({ timeout: 15_000 });

        // Open Settings -> General and open Language dropdown
        const settingsBtn = page.getByRole('button', { name: /Настройки|Settings/i }).first();
        await settingsBtn.click();
        await expect(page.getByRole('heading', { name: /Настройки|Settings/i, level: 1 }).first()).toBeVisible({ timeout: 8_000 });

        const langTrigger = page.getByRole('button', { name: /Русский|Russian/i }).first();
        await expect(langTrigger).toBeVisible({ timeout: 8_000 });
        await langTrigger.click();
        await page.waitForTimeout(200);

        const enOption = page.getByRole('button', { name: /English/i }).first();
        await expect(enOption).toBeVisible({ timeout: 8_000 });
        await enOption.click();
        await page.waitForTimeout(250);

        // Verify Settings heading translated to English
        await expect(page.getByRole('heading', { name: /^Settings$/i, level: 1 }).first()).toBeVisible({ timeout: 8_000 });

        // Switch back to Russian and close
        const enTrigger = page.getByRole('button', { name: /English/i }).first();
        await enTrigger.click();
        await page.waitForTimeout(200);

        const ruOption = page.getByRole('button', { name: /Русский/i }).first();
        await expect(ruOption).toBeVisible({ timeout: 8_000 });
        await ruOption.click();
        await page.waitForTimeout(250);
        await expect(page.getByRole('heading', { name: /^Настройки$/i, level: 1 }).first()).toBeVisible({ timeout: 8_000 });

        const closeBtn = page.getByRole('button', { name: /Закрыть|Close/i }).first();
        await closeBtn.click();
        await page.waitForTimeout(200);

        // Check zero horizontal overflow at both 1280x720 and 1440x900
        for (const vp of [
            { width: 1280, height: 720 },
            { width: 1440, height: 900 },
        ]) {
            await page.setViewportSize(vp);
            await page.waitForTimeout(200);
            const overflow = await page.evaluate(() => ({
                scrollW: document.documentElement.scrollWidth,
                clientW: document.documentElement.clientWidth,
                bodyText: document.body.innerText,
            }));
            expect(overflow.scrollW).toBeLessThanOrEqual(overflow.clientW + 2);
            expect(overflow.bodyText).not.toContain('presentation.');
            expect(overflow.bodyText).not.toContain('settings.');
        }
    });
});
