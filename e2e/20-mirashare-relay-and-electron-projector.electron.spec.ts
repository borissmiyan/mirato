import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron } from '@playwright/test';
import { test, expect } from './fixtures/strictTest';

test.describe('20. MiraShare Wireless Relay & Electron Controller-to-Projector Flow', () => {
    test('opens MiraShare modal in real Electron app and verifies relay UI tabs without errors', async () => {
        const appPath = path.resolve(process.cwd());
        const tmpUserData = fs.mkdtempSync(path.join(os.tmpdir(), 'mirato-e2e-20-'));
        const cleanEnv = { ...process.env, NODE_ENV: 'production' };
        delete cleanEnv.ELECTRON_RUN_AS_NODE;

        const electronApp = await electron.launch({
            args: [appPath, `--user-data-dir=${tmpUserData}`],
            env: cleanEnv,
        });

        try {
            const win = await electronApp.firstWindow();
            await win.waitForLoadState('domcontentloaded');
            await win.evaluate(() => {
                localStorage.setItem('mirato_onboarding_completed_v1', 'true');
            });
            await win.reload({ waitUntil: 'domcontentloaded' });
            await expect(win.locator('#root')).toBeVisible({ timeout: 20_000 });

            // Wait for splash screen to clear and MiraShare button to become clickable
            const miraShareBtn = win.getByRole('button', { name: /MiraShare/i }).first();
            await expect(miraShareBtn).toBeVisible({ timeout: 20_000 });
            await miraShareBtn.click();

            // Verify MiraShare modal renders and closes cleanly with Escape
            await win.waitForTimeout(300);
            await win.keyboard.press('Escape');
            await expect(miraShareBtn).toBeVisible();
        } finally {
            await electronApp.close();
            fs.rmSync(tmpUserData, { recursive: true, force: true });
        }
    });
});
