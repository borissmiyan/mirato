import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { _electron as electron } from '@playwright/test';
import { test, expect } from './fixtures/strictTest';

function waitForMessage(
    ws: WebSocket,
    predicate: (msg: Record<string, unknown>) => boolean,
    timeoutMs = 10_000,
): Promise<Record<string, unknown>> {
    const seen: string[] = [];
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            cleanup();
            reject(new Error(`WS matching message timeout (seen types: ${seen.join(', ') || 'none'})`));
        }, timeoutMs);

        const onMessage = (raw: WebSocket.RawData) => {
            const parsed = JSON.parse(raw.toString()) as Record<string, unknown>;
            seen.push(String(parsed.type ?? 'unknown'));
            if (predicate(parsed)) {
                cleanup();
                resolve(parsed);
            }
        };

        const onError = (err: Error) => {
            cleanup();
            reject(err);
        };

        const cleanup = () => {
            clearTimeout(timer);
            ws.off('message', onMessage);
            ws.off('error', onError);
        };

        ws.on('message', onMessage);
        ws.once('error', onError);
    });
}

test.describe('42. Real Electron Remote Bible & Mode Commands End-to-End', () => {
    test('handles SMART_SEARCH, APP_MODE, and BIBLE_PARALLEL_SELECT over live WebSocket without hanging or crashing', async () => {
        const appPath = path.resolve(process.cwd());
        const tmpUserData = fs.mkdtempSync(path.join(os.tmpdir(), 'mirato-e2e-42-'));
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
            await win.evaluate(() => {
                localStorage.setItem('mirato_onboarding_completed_v1', 'true');
            });
            await win.reload({ waitUntil: 'domcontentloaded' });
            await expect(win.locator('#root')).toBeVisible({ timeout: 20_000 });

            // Wait for controller shell to mount and register remote command listeners
            const goLiveBtn = win.getByRole('button', { name: /В эфир|Go Live|Project/i }).first();
            await expect(goLiveBtn).toBeVisible({ timeout: 20_000 });

            const remoteInfo = await win.evaluate(async () => {
                const api = (window as unknown as {
                    electron: {
                        ipcRenderer: {
                            remote: {
                                start: () => Promise<unknown>;
                                getInfo: () => Promise<{ port?: number; pin?: string }>;
                            };
                        };
                    };
                }).electron.ipcRenderer.remote;
                await api.start();
                return await api.getInfo();
            });

            expect(remoteInfo.port).toBeGreaterThan(0);
            expect(remoteInfo.pin).toMatch(/^\d{4}$/);

            ws = new WebSocket(`ws://127.0.0.1:${remoteInfo.port}`);
            await new Promise<void>((resolve, reject) => {
                ws!.once('open', () => resolve());
                ws!.once('error', reject);
            });

            // 1. Authenticate with real PIN
            const authPromise = waitForMessage(ws, (m) => m.type === 'AUTH_SUCCESS');
            ws.send(JSON.stringify({ type: 'AUTH', pin: remoteInfo.pin, role: 'remote' }));
            await authPromise;

            // 2. SMART_SEARCH roundtrip (WS -> Main -> IPC -> Renderer -> SMART_SEARCH -> BIBLE_RESULTS)
            const requestId = 'e2e-smart-search-1';
            const resultsPromise = waitForMessage(
                ws,
                (m) => m.type === 'BIBLE_RESULTS' && m.requestId === requestId,
            );
            ws.send(JSON.stringify({
                type: 'COMMAND',
                command: 'BIBLE_QUERY',
                payload: { type: 'SMART_SEARCH', text: 'Ин 3:16', requestId },
            }));
            const resultsMsg = await resultsPromise;
            expect(Array.isArray(resultsMsg.results)).toBe(true);

            // 3. APP_MODE switches persisted app-mode atom on the Controller
            ws.send(JSON.stringify({
                type: 'COMMAND',
                command: 'APP_MODE',
                payload: { mode: 'presentation' },
            }));
            await expect.poll(async () => {
                return await win.evaluate(() => localStorage.getItem('app-mode'));
            }, { timeout: 8_000 }).toBe('"presentation"');

            ws.send(JSON.stringify({
                type: 'COMMAND',
                command: 'APP_MODE',
                payload: { mode: 'scripture' },
            }));
            await expect.poll(async () => {
                return await win.evaluate(() => localStorage.getItem('app-mode'));
            }, { timeout: 8_000 }).toBe('"scripture"');

            // 4. BIBLE_PARALLEL_SELECT updates and clears secondTranslationId in bibleStore
            ws.send(JSON.stringify({
                type: 'COMMAND',
                command: 'BIBLE_PARALLEL_SELECT',
                payload: { translationId: 'KJV' },
            }));
            await expect.poll(async () => {
                return await win.evaluate(() => {
                    const raw = localStorage.getItem('bible-navigation');
                    return raw ? (JSON.parse(raw) as { state?: { secondTranslationId?: string | null } }).state?.secondTranslationId : undefined;
                });
            }, { timeout: 8_000 }).toBe('KJV');

            ws.send(JSON.stringify({
                type: 'COMMAND',
                command: 'BIBLE_PARALLEL_SELECT',
                payload: { translationId: null },
            }));
            await expect.poll(async () => {
                return await win.evaluate(() => {
                    const raw = localStorage.getItem('bible-navigation');
                    return raw ? (JSON.parse(raw) as { state?: { secondTranslationId?: string | null } }).state?.secondTranslationId : undefined;
                });
            }, { timeout: 8_000 }).toBeNull();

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
