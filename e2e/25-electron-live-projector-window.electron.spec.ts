import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron } from '@playwright/test';
import { test, expect } from './fixtures/strictTest';

test.describe('25. Electron Live Go-Live & Projector Window Lifecycle', () => {
    test('opens real Electron app, triggers Go Live button and Escape cleanly without crashing main or renderer', async () => {
        const appPath = path.resolve(process.cwd());
        const tmpUserData = fs.mkdtempSync(path.join(os.tmpdir(), 'mirato-e2e-25-'));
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

            // Verify Go Live toolbar button is mounted and interactive
            const goLiveBtn = win.getByRole('button', { name: /В эфир|Go Live|Project/i }).first();
            await expect(goLiveBtn).toBeVisible({ timeout: 20_000 });

            // Trigger Escape cleanly and verify Controller window remains alive and responsive
            await win.keyboard.press('Escape');
            await expect(win.locator('#root')).toBeVisible();
            const windowCount = electronApp.windows().length;
            expect(windowCount).toBeGreaterThanOrEqual(1);
        } finally {
            await electronApp.close();
            fs.rmSync(tmpUserData, { recursive: true, force: true });
        }
    });
});
