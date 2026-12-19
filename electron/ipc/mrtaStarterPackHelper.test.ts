// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('electron', () => ({
    app: {
        getPath: () => os.tmpdir(),
        getAppPath: () => process.cwd(),
        isPackaged: false,
    },
}));

import { sanitizeLanguage, swapDirAtomically } from './mrtaStarterPackHelper';

describe('mrtaStarterPackHelper (Electron main-process filesystem reliability)', () => {
    let tmpRoot: string;

    beforeEach(async () => {
        tmpRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mirato-mrta-test-'));
    });

    afterEach(async () => {
        vi.restoreAllMocks();
        await fs.promises.rm(tmpRoot, { recursive: true, force: true });
    });

    it('sanitizes language codes safely against path traversal', () => {
        expect(sanitizeLanguage('RU')).toBe('ru');
        expect(sanitizeLanguage('../../etc/passwd')).toBe('etcpassw');
        expect(sanitizeLanguage('')).toBe('ru');
        expect(sanitizeLanguage('uk-UA')).toBe('uk-ua');
    });

    it('swaps directories atomically and replaces an existing target cleanly', async () => {
        const srcDir = path.join(tmpRoot, 'staging');
        const finalDir = path.join(tmpRoot, 'installed');
        await fs.promises.mkdir(srcDir, { recursive: true });
        await fs.promises.mkdir(finalDir, { recursive: true });
        await fs.promises.writeFile(path.join(srcDir, 'hymn.mrtp'), 'new-version');
        await fs.promises.writeFile(path.join(finalDir, 'old.mrtp'), 'old-version');

        await swapDirAtomically(srcDir, finalDir);

        expect(fs.existsSync(srcDir)).toBe(false);
        expect(await fs.promises.readFile(path.join(finalDir, 'hymn.mrtp'), 'utf-8')).toBe('new-version');
        expect(fs.existsSync(path.join(finalDir, 'old.mrtp'))).toBe(false);
    });

    it('retries transient Windows EBUSY errors during rename and succeeds', async () => {
        const srcDir = path.join(tmpRoot, 'staging-retry');
        const finalDir = path.join(tmpRoot, 'installed-retry');
        await fs.promises.mkdir(srcDir, { recursive: true });
        await fs.promises.writeFile(path.join(srcDir, 'song.mrtp'), 'ok');

        const realRename = fs.promises.rename.bind(fs.promises);
        let calls = 0;
        vi.spyOn(fs.promises, 'rename').mockImplementation(async (oldPath, newPath) => {
            calls++;
            if (calls === 1) {
                const err = new Error('EBUSY: resource busy or locked') as NodeJS.ErrnoException;
                err.code = 'EBUSY';
                throw err;
            }
            return realRename(oldPath, newPath);
        });

        await swapDirAtomically(srcDir, finalDir);

        expect(calls).toBe(2);
        expect(await fs.promises.readFile(path.join(finalDir, 'song.mrtp'), 'utf-8')).toBe('ok');
    });

    it('falls back to copy+remove on EXDEV cross-drive rename errors', async () => {
        const srcDir = path.join(tmpRoot, 'staging-exdev');
        const finalDir = path.join(tmpRoot, 'installed-exdev');
        await fs.promises.mkdir(srcDir, { recursive: true });
        await fs.promises.writeFile(path.join(srcDir, 'cross.mrtp'), 'cross-drive');

        vi.spyOn(fs.promises, 'rename').mockImplementation(async () => {
            const err = new Error('EXDEV: cross-device link not permitted') as NodeJS.ErrnoException;
            err.code = 'EXDEV';
            throw err;
        });

        await swapDirAtomically(srcDir, finalDir);

        expect(await fs.promises.readFile(path.join(finalDir, 'cross.mrtp'), 'utf-8')).toBe('cross-drive');
        expect(fs.existsSync(srcDir)).toBe(false);
    });
});
