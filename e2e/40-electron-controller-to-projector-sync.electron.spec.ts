import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron } from '@playwright/test';
import { test, expect } from './fixtures/strictTest';

test.describe('40. Electron Controller-to-Projector Live Sync & Overlays', () => {
    test('launches Go Live in real Electron, toggles blackout/whiteout overlays across windows, and exits cleanly', async () => {
        const appPath = path.resolve(process.cwd());
        const tmpUserData = fs.mkdtempSync(path.join(os.tmpdir(), 'mirato-e2e-40-'));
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

            // Trigger Go Live via toolbar button
            const goLiveBtn = win.getByRole('button', { name: /В эфир|Go Live|Project/i }).first();
            await expect(goLiveBtn).toBeVisible({ timeout: 20_000 });
            await goLiveBtn.click();
            await win.waitForTimeout(600);

            // Toggle Blackout ("Ч"/"B") and Whiteout ("Б"/"W") while live
            const blackoutBtn = win.getByRole('button', { name: /^Ч$|^B$/ }).first();
            await expect(blackoutBtn).toBeVisible({ timeout: 8_000 });
            await blackoutBtn.click();
            await win.waitForTimeout(200);

            const whiteoutBtn = win.getByRole('button', { name: /^Б$|^W$/ }).first();
            await expect(whiteoutBtn).toBeVisible({ timeout: 8_000 });
            await whiteoutBtn.click();
            await win.waitForTimeout(200);

            // Exit overlays & live cleanly with Escape
            await win.keyboard.press('Escape');
            await win.waitForTimeout(300);

            // Controller window must remain healthy with non-zero viewport
            const box = await win.locator('#root').boundingBox();
            expect(box).not.toBeNull();
            expect(box!.width).toBeGreaterThan(600);
            expect(electronApp.windows().length).toBeGreaterThanOrEqual(1);
        } finally {
            await electronApp.close();
            fs.rmSync(tmpUserData, { recursive: true, force: true });
        }
    });
});
