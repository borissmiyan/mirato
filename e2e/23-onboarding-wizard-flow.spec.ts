import { test, expect } from './fixtures/strictTest';

test.describe('23. First-Run Onboarding Wizard Flow (?onboarding=1)', () => {
    test('renders Onboarding Wizard cleanly in offline-safe mode and navigates language step', async ({ page, errorGuard }) => {
        errorGuard.allowErrors({
            offline: true,
            expectedConsolePatterns: [/Failed to fetch/i, /catalog/i],
        });

        await page.addInitScript(() => {
            localStorage.setItem('i18nextLng', 'ru');
            localStorage.removeItem('mirato_onboarding_completed_v1');
        });

        await page.goto('/?onboarding=1', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('#root')).toBeVisible({ timeout: 15_000 });
        await page.waitForTimeout(600);

        // Language step renders Русский / English options and Next button
        const ruOption = page.getByText(/Русский/i).first();
        await expect(ruOption).toBeVisible({ timeout: 10_000 });
        await ruOption.click();

        const nextBtn = page.getByRole('button', { name: /Вперед|Вперёд|Далее|Продолжить|Next|Continue/i }).first();
        await expect(nextBtn).toBeVisible({ timeout: 8_000 });
        await nextBtn.click();
        await page.waitForTimeout(300);

        // Verify step progressed to 2 / 4 cleanly without runtime errors
        await expect(page.getByText('2 / 4').first()).toBeVisible({ timeout: 8_000 });
    });
});
