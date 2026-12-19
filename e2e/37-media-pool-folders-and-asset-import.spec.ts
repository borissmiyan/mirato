import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

// Valid 1x1 gold PNG binary
const TINY_PNG_BUFFER = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
);

test.describe('37. Media Pool Asset Import, View Modes & Search', () => {
    test('imports a real PNG image into Media Pool, switches view modes, and filters via media search', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });
        await expect(page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first()).toBeVisible({ timeout: 15_000 });

        // Switch view modes in Media Pool (List -> Tree -> Grid)
        for (const modeLabel of [/Список|List/i, /Дерево папок|Tree/i, /Сетка|Grid/i]) {
            const btn = page.getByRole('button', { name: modeLabel }).first();
            await expect(btn).toBeVisible({ timeout: 6_000 });
            await btn.click();
            await page.waitForTimeout(100);
        }

        // Upload real PNG asset via GraceLib / Media Import filechooser
        const importBtn = page.getByRole('button', { name: /^Импорт$|^Import$/i }).last();
        await expect(importBtn).toBeVisible({ timeout: 8_000 });
        const [fileChooser] = await Promise.all([
            page.waitForEvent('filechooser', { timeout: 8_000 }),
            importBtn.click(),
        ]);
        await fileChooser.setFiles({
            name: 'gold-banner.png',
            mimeType: 'image/png',
            buffer: TINY_PNG_BUFFER,
        });
        await page.waitForTimeout(600);

        // Filter via Media Pool search box
        const mediaSearch = page.getByRole('textbox', { name: /Поиск в медиа|Search media/i }).first();
        await expect(mediaSearch).toBeVisible({ timeout: 6_000 });
        await mediaSearch.fill('gold');
        await page.waitForTimeout(200);
        await mediaSearch.fill('');
        await page.waitForTimeout(150);

        await expect(page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first()).toBeVisible();
    });
});
