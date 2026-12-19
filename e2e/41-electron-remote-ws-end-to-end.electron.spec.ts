import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { _electron as electron } from '@playwright/test';
import { test, expect } from './fixtures/strictTest';

function nextJson(ws: WebSocket): Promise<Record<string, unknown>> {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('WS response timeout')), 8_000);
        ws.once('message', (raw) => {
            clearTimeout(timer);
            resolve(JSON.parse(raw.toString()) as Record<string, unknown>);
        });
        ws.once('error', (err) => {
            clearTimeout(timer);
            reject(err);
        });
    });
}

test.describe('41. Real Electron Remote Server WebSocket End-to-End', () => {
    test('starts live Electron remote-server, authenticates real WS client with PIN, exchanges PING & PRIVACY commands', async () => {
        const appPath = path.resolve(process.cwd());
        const tmpUserData = fs.mkdtempSync(path.join(os.tmpdir(), 'mirato-e2e-41-'));
        const cleanEnv = { ...process.env, NODE_ENV: 'production' };
        delete cleanEnv.ELECTRON_RUN_AS_NODE;

        const electronApp = await electron.launch({
            args: [appPath, `--user-data-dir=${tmpUserData}`],
            env: cleanEnv,
        });

        let ws: WebSocket | null = null;
        try {
            const win = await electronApp.firstWindow();
            await win.waitForLoadState('domcontentloaded');
            await expect(win.locator('#root')).toBeVisible({ timeout: 20_000 });

            // Start the embedded Electron Remote HTTP/WS server via real preload IPC bridge
            const remoteInfo = await win.evaluate(async () => {
                const api = (window as unknown as {
                    electron: {
                        ipcRenderer: {
                            remote: {
                                start: () => Promise<unknown>;
                                getInfo: () => Promise<{ port?: number; pin?: string; url?: string; isRunning?: boolean }>;
                            };
                        };
                    };
                }).electron.ipcRenderer.remote;
                await api.start();
                return await api.getInfo();
            });

            expect(remoteInfo.port).toBeGreaterThan(0);
            expect(remoteInfo.pin).toMatch(/^\d{4}$/);

            // Connect a real WebSocket client to the live Electron Remote Server
            ws = new WebSocket(`ws://127.0.0.1:${remoteInfo.port}`);
            await new Promise<void>((resolve, reject) => {
                ws!.once('open', () => resolve());
                ws!.once('error', reject);
            });

            // 1. PING -> PONG
            const pongP = nextJson(ws);
            ws.send(JSON.stringify({ type: 'PING' }));
            expect((await pongP).type).toBe('PONG');

            // 2. AUTH with real PIN -> AUTH_SUCCESS
            const authP = nextJson(ws);
            ws.send(JSON.stringify({ type: 'AUTH', pin: remoteInfo.pin, role: 'remote' }));
            expect((await authP).type).toBe('AUTH_SUCCESS');

            // 3. SET_PRIVACY -> PRIVACY_UPDATE broadcast back
            const privacyP = nextJson(ws);
            ws.send(JSON.stringify({ type: 'SET_PRIVACY', active: true }));
            const privacyRes = await privacyP;
            expect(privacyRes.type === 'PRIVACY_UPDATE' || privacyRes.type === 'STATE_UPDATE').toBe(true);

            // Stop remote server cleanly
            await win.evaluate(async () => {
                const api = (window as unknown as {
                    electron: { ipcRenderer: { remote: { stop: () => Promise<unknown> } } };
                }).electron.ipcRenderer.remote;
                await api.stop();
            });
        } finally {
            if (ws && ws.readyState === WebSocket.OPEN) ws.close();
            await electronApp.close();
            fs.rmSync(tmpUserData, { recursive: true, force: true });
        }
    });
});
