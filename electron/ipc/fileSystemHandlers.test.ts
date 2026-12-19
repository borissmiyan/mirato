// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ipcHandlers = new Map<string, (...args: unknown[]) => unknown>();
const showOpenDialogMock = vi.fn();
const showItemInFolderMock = vi.fn();

vi.mock('electron', () => ({
    app: { getPath: () => os.tmpdir() },
    ipcMain: {
        handle: (ch: string, fn: (...args: unknown[]) => unknown) => ipcHandlers.set(ch, fn),
    },
    dialog: {
        showOpenDialog: (...args: unknown[]) => showOpenDialogMock(...args),
    },
    shell: {
        showItemInFolder: (p: string) => showItemInFolderMock(p),
    },
}));

import { registerFileSystemHandlers } from './fileSystemHandlers';

describe('fileSystemHandlers (Electron dialogs, recursive media walk, and shell reveal)', () => {
    let tmpDir: string;

    beforeEach(() => {
        tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mirato-fs-ipc-'));
        ipcHandlers.clear();
        vi.clearAllMocks();
        registerFileSystemHandlers(() => ({} as never));
    });

    afterEach(() => {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it('select-file returns filePaths or null on cancel, and shell:show-item-in-folder checks existence', async () => {
        showOpenDialogMock.mockResolvedValueOnce({ canceled: false, filePaths: ['/a/b.png'] });
        expect(await ipcHandlers.get('select-file')!({}, {})).toEqual(['/a/b.png']);

        showOpenDialogMock.mockResolvedValueOnce({ canceled: true, filePaths: [] });
        expect(await ipcHandlers.get('select-file')!({}, {})).toBeNull();

        const realFile = path.join(tmpDir, 'slide.png');
        fs.writeFileSync(realFile, 'png');
        expect(await ipcHandlers.get('shell:show-item-in-folder')!({}, realFile)).toBe(true);
        expect(showItemInFolderMock).toHaveBeenCalledWith(realFile);
        expect(await ipcHandlers.get('shell:show-item-in-folder')!({}, path.join(tmpDir, 'nope.png'))).toBe(false);
    });

    it('read-directory-recursive filters by extension and skips ignored system directories like .git and node_modules', async () => {
        fs.mkdirSync(path.join(tmpDir, 'sub'), { recursive: true });
        fs.mkdirSync(path.join(tmpDir, '.git'), { recursive: true });
        fs.mkdirSync(path.join(tmpDir, 'node_modules'), { recursive: true });

        fs.writeFileSync(path.join(tmpDir, 'hero.png'), 'img');
        fs.writeFileSync(path.join(tmpDir, 'sub', 'bg.jpg'), 'img');
        fs.writeFileSync(path.join(tmpDir, 'sub', 'notes.txt'), 'txt');
        fs.writeFileSync(path.join(tmpDir, '.git', 'hidden.png'), 'img');
        fs.writeFileSync(path.join(tmpDir, 'node_modules', 'dep.png'), 'img');

        const files = (await ipcHandlers.get('read-directory-recursive')!({}, tmpDir)) as Array<{ name: string; url: string }>;
        const names = files.map((f) => f.name).sort();
        expect(names).toEqual(['bg.jpg', 'hero.png']);
        expect(files[0].url).toMatch(/^local-resource:\/\/localhost\//);
    });
});
