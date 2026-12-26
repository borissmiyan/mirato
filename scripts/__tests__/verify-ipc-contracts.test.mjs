import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runIpcContractsGate } from '../verify-ipc-contracts.mjs';

const tmpDirs = [];

function makeFixture(files) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-ipc-contracts-'));
    tmpDirs.push(dir);
    for (const [rel, content] of Object.entries(files)) {
        const full = path.join(dir, rel);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, content, 'utf8');
    }
    return dir;
}

afterEach(() => {
    while (tmpDirs.length > 0) {
        fs.rmSync(tmpDirs.pop(), { recursive: true, force: true });
    }
});

describe('verify-ipc-contracts', () => {
    it('flags unhandled preload channels and unallowed renderer IPC calls', () => {
        const root = makeFixture({
            'electron/preload.ts': `
                const ALLOWED_CHANNELS = {
                    invoke: new Set(['app:ping', 'ghost:channel']),
                    send: new Set(['ui:ready', 'ghost:send']),
                    on: new Set(['main:event']),
                };
            `,
            'electron/main.ts': `
                ipcMain.handle('app:ping', async () => 'pong');
                ipcMain.on('ui:ready', () => {});
            `,
            'src/app/Foo.tsx': `
                IpcService.invoke('secret:invoke');
                IpcService.send('secret:send');
                IpcService.on('secret:on', () => {});
            `,
        });

        const { violations } = runIpcContractsGate(root);
        const rules = violations.map((v) => `${v.rule}:${v.channel}`);
        expect(rules).toContain('IPC_UNHANDLED_INVOKE:ghost:channel');
        expect(rules).toContain('IPC_UNHANDLED_SEND:ghost:send');
        expect(rules).toContain('IPC_UNALLOWED_INVOKE:secret:invoke');
        expect(rules).toContain('IPC_UNALLOWED_SEND:secret:send');
        expect(rules).toContain('IPC_UNALLOWED_ON:secret:on');
    });

    it('passes when preload allowlist, main handlers, and renderer calls match', () => {
        const root = makeFixture({
            'electron/preload.ts': `
                const ALLOWED_CHANNELS = {
                    invoke: new Set(['app:ping']),
                    send: new Set(['ui:ready']),
                    on: new Set(['main:event']),
                };
            `,
            'electron/main.ts': `
                ipcMain.handle('app:ping', async () => 'pong');
                ipcMain.on('ui:ready', () => {});
            `,
            'src/app/Foo.tsx': `
                IpcService.invoke('app:ping');
                IpcService.send('ui:ready');
                IpcService.on('main:event', () => {});
            `,
        });

        const { violations } = runIpcContractsGate(root);
        expect(violations).toEqual([]);
    });

    it('flags webContents.send without isDestroyed() guard', () => {
        const root = makeFixture({
            'electron/preload.ts': `
                const ALLOWED_CHANNELS = {
                    invoke: new Set([]),
                    send: new Set([]),
                    on: new Set(['menu:export']),
                };
            `,
            'electron/main.ts': `
                function bad(win: any) {
                    win.webContents.send('menu:export');
                }
                function good(win: any) {
                    if (win && !win.isDestroyed()) {
                        win.webContents.send('menu:export');
                    }
                }
            `,
        });

        const { violations } = runIpcContractsGate(root);
        expect(violations.map((v) => `${v.rule}:${v.line}`)).toEqual(['ELECTRON_UNSAFE_WEBCONTENTS_SEND:3']);
    });
});
