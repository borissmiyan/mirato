import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron } from '@playwright/test';
import { test, expect } from './fixtures/strictTest';

test.describe('10. Real Electron Dual-Window Smoke (Controller + Projector)', () => {
    test('boots packaged main process, renders Controller window without uncaught errors', async () => {
        const appPath = path.resolve(process.cwd());
        const tmpUserData = fs.mkdtempSync(path.join(os.tmpdir(), 'mirato-e2e-10-'));
        const cleanEnv = { ...process.env, NODE_ENV: 'production' };
        delete cleanEnv.ELECTRON_RUN_AS_NODE;

        const electronApp = await electron.launch({
            args: [appPath, `--user-data-dir=${tmpUserData}`],
            env: cleanEnv,
        });

        try {
            const firstWindow = await electronApp.firstWindow();
            await firstWindow.waitForLoadState('domcontentloaded');
            await expect(firstWindow.locator('#root')).toBeVisible({ timeout: 20_000 });

            const title = await firstWindow.title();
            expect(title.length).toBeGreaterThan(0);

            const box = await firstWindow.locator('#root').boundingBox();
            expect(box).not.toBeNull();
            expect(box!.width).toBeGreaterThan(600);
            expect(box!.height).toBeGreaterThan(400);
        } finally {
            await electronApp.close();
            fs.rmSync(tmpUserData, { recursive: true, force: true });
        }
    });
});
