import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runElectronSecurityGate } from '../verify-electron-security.mjs';

const tmpDirs = [];

function makeFixture(files) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-electron-sec-'));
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

describe('verify-electron-security (Layer A)', () => {
    it('flags unrestricted preload IPC, PowerShell injection, fs.cp, wildcard permissions, missing sandbox/nav guard/CSP', () => {
        const root = makeFixture({
            'index.html': '<!doctype html><html><head><title>App</title></head><body></body></html>',
            'electron/preload.ts': `
                import { ipcRenderer } from 'electron';
                export const api = { invoke: (channel: string, ...args: unknown[]) => ipcRenderer.invoke(channel, ...args) };
            `,
            'electron/main.ts': `
                import fs from 'node:fs';
                import { execFile } from 'node:child_process';
                import { BrowserWindow, session } from 'electron';
                const cmd = \`Write-Host \${userInput}\`;
                execFile('powershell.exe', ['-Command', cmd]);
                fs.promises.cp('/a', '/b');
                session.defaultSession.setPermissionRequestHandler((_wc, _perm, callback) => { callback(true); });
                new BrowserWindow({ webPreferences: { contextIsolation: true, sandbox: false } });
            `,
        });

        const { violations } = runElectronSecurityGate(root);
        const rules = new Set(violations.map((v) => v.rule));
        expect(rules.has('PRELOAD_UNRESTRICTED_IPC')).toBe(true);
        expect(rules.has('POWERSHELL_COMMAND_INJECTION')).toBe(true);
        expect(rules.has('ELECTRON_UNSAFE_FS_CP')).toBe(true);
        expect(rules.has('ELECTRON_WILDCARD_PERMISSIONS')).toBe(true);
        expect(rules.has('ELECTRON_SANDBOX_DISABLED')).toBe(true);
        expect(rules.has('ELECTRON_NO_NAV_GUARD')).toBe(true);
        expect(rules.has('ELECTRON_MISSING_CSP')).toBe(true);
    });

    it('passes on hardened Electron main, preload, and CSP', () => {
        const root = makeFixture({
            'index.html': '<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src \'self\'"></head></html>',
            'electron/preload.ts': `
                import { ipcRenderer } from 'electron';
                const ALLOWED_CHANNELS = new Set(['app:ping']);
                export const api = {
                    invoke: (channel: string, ...args: unknown[]) => {
                        if (!ALLOWED_CHANNELS.has(channel)) throw new Error('Blocked');
                        return ipcRenderer.invoke(channel, ...args);
                    },
                };
            `,
            'electron/main.ts': `
                import { BrowserWindow, session } from 'electron';
                const ALLOWED_PERMISSIONS = new Set(['media']);
                session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
                    callback(ALLOWED_PERMISSIONS.has(permission));
                });
                const win = new BrowserWindow({ webPreferences: { contextIsolation: true, sandbox: true } });
                win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
                win.webContents.on('will-navigate', (e) => e.preventDefault());
            `,
        });

        const { violations } = runElectronSecurityGate(root);
        expect(violations).toEqual([]);
    });

    it('flags sanitizeFilename that does not strip Windows-forbidden characters', () => {
        const root = makeFixture({
            'index.html': '<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src \'self\'"></head></html>',
            'electron/ipc/pathSecurity.ts': `
                import path from 'node:path';
                export function sanitizeFilename(name: string): string {
                    return path.basename(name);
                }
            `,
        });

        const { violations } = runElectronSecurityGate(root);
        expect(violations.some((v) => v.rule === 'ELECTRON_UNSAFE_WIN_FILENAME')).toBe(true);
    });
});
