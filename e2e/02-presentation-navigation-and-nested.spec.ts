import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('02. Nested & Nested-in-Nested Presentations Navigation', () => {
    test('traverses into nested-in-nested slides and exits cleanly onto the root slide after it', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });

        const slide0 = page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first();
        const nestedSlot = page.locator(`[data-slide-id="${ids.rootNestedSlotId}"]`).first();
        const slideAfterNested = page.locator(`[data-slide-id="${ids.rootSlide2Id}"]`).first();

        await expect(slide0).toBeVisible({ timeout: 15_000 });
        await expect(nestedSlot).toBeVisible();
        await expect(slideAfterNested).toBeVisible();

        // Start from slide 0 and step forward through the entire nested tree using ArrowRight:
        // root-s0 -> outer-s0 -> inner-s0 -> inner-s1 -> outer-s2 -> root-s2
        await slide0.click();
        await expect(page.getByText('В начале сотворил Бог небо и землю.').first()).toBeVisible();

        const expectedSequence = [
            'Внешний вложенный 1',
            'Внутренний слайд 1',
            'Внутренний слайд 2',
            'Внешний вложенный финал',
            'Финальный слайд после вложенной',
        ];

        for (const expectedText of expectedSequence) {
            await page.waitForTimeout(120);
            await page.keyboard.press('ArrowRight');
            await expect(page.getByText(expectedText).first()).toBeVisible({ timeout: 8_000 });
        }

        // Pressing ArrowRight at the absolute end of the root presentation stays cleanly on the last slide
        await page.waitForTimeout(120);
        await page.keyboard.press('ArrowRight');
        await expect(page.getByText('Финальный слайд после вложенной').first()).toBeVisible();

        // Reverse traversal with ArrowLeft returns all the way back to root-s0
        const reverseSequence = [
            'Внешний вложенный финал',
            'Внутренний слайд 2',
            'Внутренний слайд 1',
            'Внешний вложенный 1',
            'В начале сотворил Бог небо и землю.',
        ];
        for (const expectedText of reverseSequence) {
            await page.waitForTimeout(120);
            await page.keyboard.press('ArrowLeft');
            await expect(page.getByText(expectedText).first()).toBeVisible({ timeout: 8_000 });
        }
    });
});
