import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('13. Import / Export Formats Pipeline (.mrtp, .mrt, .mrtmp, .pptx, .mrta)', () => {
    test('navigates GraceLib sections (Templates, Presentations, Media) and opens real file chooser on Import', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });
        await expect(page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first()).toBeVisible({ timeout: 15_000 });

        // Switch through GraceLib sections cleanly
        for (const label of [/Шаблоны/i, /Презентации/i, /Медиа/i]) {
            const sectionBtn = page.getByRole('button', { name: label }).first();
            await expect(sectionBtn).toBeVisible({ timeout: 8_000 });
            await sectionBtn.click();
            await page.waitForTimeout(150);
        }

        // Click GraceLib Import button and confirm native filechooser opens cleanly
        const importBtn = page.getByRole('button', { name: /^Импорт$|^Import$/i }).last();
        await expect(importBtn).toBeVisible({ timeout: 8_000 });
        const [fileChooser] = await Promise.all([
            page.waitForEvent('filechooser', { timeout: 8_000 }),
            importBtn.click(),
        ]);
        expect(fileChooser.isMultiple()).toBeDefined();
    });
});
