import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

type IpcHandler = (event: unknown, ...args: unknown[]) => Promise<unknown>;
const ipcHandlers = new Map<string, IpcHandler>();

vi.mock('electron', () => ({
    ipcMain: {
        handle: (channel: string, handler: IpcHandler) => ipcHandlers.set(channel, handler),
    },
    dialog: {
        showOpenDialog: vi.fn(),
        showSaveDialog: vi.fn(),
    },
    shell: {
        showItemInFolder: vi.fn(),
    },
}));

describe('fileSystemHandlers — read-file-data whitelist', () => {
    let tmpDir: string;

    beforeEach(async () => {
        vi.resetModules();
        ipcHandlers.clear();
        tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mirato-fs-test-'));
        const { registerFileSystemHandlers } = await import('./fileSystemHandlers');
        registerFileSystemHandlers(() => null);
    });

    afterEach(() => {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it('allows reading .SQLite3 and .sqlite3 Bible files including Cyrillic paths', async () => {
        const cyrillicDir = path.join(tmpDir, 'Токмок-1', 'Bibles');
        fs.mkdirSync(cyrillicDir, { recursive: true });
        const upperPath = path.join(cyrillicDir, 'SYNO.SQLite3');
        const lowerPath = path.join(cyrillicDir, 'kjv.sqlite3');
        const payload = Buffer.from('SQLite format 3\0test');
        fs.writeFileSync(upperPath, payload);
        fs.writeFileSync(lowerPath, payload);

        const handler = ipcHandlers.get('read-file-data');
        expect(handler).toBeDefined();

        const resUpper = await handler!({}, upperPath) as { data: Buffer; mimeType: string } | null;
        const resLower = await handler!({}, lowerPath) as { data: Buffer; mimeType: string } | null;

        expect(resUpper).not.toBeNull();
        expect(resUpper!.mimeType).toBe('application/x-sqlite3');
        expect(Buffer.from(resUpper!.data)).toEqual(payload);

        expect(resLower).not.toBeNull();
        expect(resLower!.mimeType).toBe('application/x-sqlite3');
    });

    it('keeps blocking unsupported executable/script extensions', async () => {
        const exePath = path.join(tmpDir, 'malware.exe');
        fs.writeFileSync(exePath, 'MZ');

        const handler = ipcHandlers.get('read-file-data');
        const res = await handler!({}, exePath);
        expect(res).toBeNull();
    });
});
