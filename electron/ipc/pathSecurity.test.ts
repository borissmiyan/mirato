import { describe, it, expect, vi, afterEach } from 'vitest';
import path from 'path';
import fs from 'fs';
import os from 'os';

vi.mock('electron', () => ({
    app: {
        getPath: (key: string) => path.join(os.tmpdir(), `mirato-test-${key}`),
        getAppPath: () => process.cwd(),
    },
}));

import {
    isPathInside,
    assertPathInside,
    sanitizeFilename,
    isAllowedRemoteUrl,
    validateArchiveEntries,
    copyDirSafe,
} from './pathSecurity';

describe('electron/ipc/pathSecurity', () => {
    const tempDirs: string[] = [];

    afterEach(async () => {
        for (const d of tempDirs.splice(0)) {
            await fs.promises.rm(d, { recursive: true, force: true }).catch(() => {});
        }
    });

    it('prevents prefix collision (/app/data vs /app/data2)', () => {
        expect(isPathInside('/app/data/file.mp3', '/app/data')).toBe(true);
        expect(isPathInside('/app/data2/file.mp3', '/app/data')).toBe(false);
        expect(isPathInside('/app/data/../data2/file.mp3', '/app/data')).toBe(false);
    });

    it('handles macOS NFD vs NFC Cyrillic path equivalence', () => {
        const nfc = '/Users/test/Гимны Надежды/001.mp3'.normalize('NFC');
        const nfd = '/Users/test/Гимны Надежды/001.mp3'.normalize('NFD');
        expect(isPathInside(nfd, '/Users/test/Гимны Надежды'.normalize('NFC'))).toBe(true);
        expect(isPathInside(nfc, '/Users/test/Гимны Надежды'.normalize('NFD'))).toBe(true);
    });

    it('rejects sensitive directories even if under allowed root', () => {
        expect(() => assertPathInside('/Users/test/.ssh/id_rsa', ['/Users/test'])).toThrow(/sensitive/i);
        expect(() => assertPathInside('/etc/passwd', ['/'])).toThrow(/sensitive/i);
    });

    it('sanitizes filenames against traversal and null bytes', () => {
        expect(sanitizeFilename('../../evil.ttf')).toBe('evil.ttf');
        expect(sanitizeFilename('good\0.mp3')).toBe('good.mp3');
        expect(() => sanitizeFilename('..')).toThrow();
    });

    it('validates HTTPS and remote host allowlist against SSRF', () => {
        expect(isAllowedRemoteUrl('https://github.com/org/repo/releases/download/v1/pack.mrta')).toBe(true);
        expect(isAllowedRemoteUrl('https://raw.githubusercontent.com/org/repo/main/catalog.json')).toBe(true);
        expect(isAllowedRemoteUrl('https://github-releases.githubusercontent.com/123/pack.zip')).toBe(true);
        expect(isAllowedRemoteUrl('http://github.com/org/repo')).toBe(false);
        expect(isAllowedRemoteUrl('https://github.com.evil.com/pack.zip')).toBe(false);
        expect(isAllowedRemoteUrl('http://169.254.169.254/latest/meta-data')).toBe(false);
    });

    it('detects Zip Slip entries while allowing root ./ and nested files', () => {
        const dest = path.join(os.tmpdir(), 'mirato-zip-test');
        expect(() => validateArchiveEntries(['./', '001.ogg', 'sub/002.ogg\r\n', ''], dest)).not.toThrow();
        expect(() => validateArchiveEntries(['../evil.sh'], dest)).toThrow(/Zip Slip/);
        expect(() => validateArchiveEntries(['/etc/passwd'], dest)).toThrow(/Zip Slip/);
        expect(() => validateArchiveEntries(['C:\\Windows\\evil.dll'], dest)).toThrow(/Zip Slip/);
    });

    it('copies directories recursively with copyDirSafe without fs.promises.cp', async () => {
        const src = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mirato-copy-src-'));
        const dest = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mirato-copy-dst-'));
        tempDirs.push(src, dest);

        await fs.promises.mkdir(path.join(src, 'nested'), { recursive: true });
        await fs.promises.writeFile(path.join(src, 'nested', 'hello.txt'), 'mirato-ok', 'utf8');

        await copyDirSafe(src, dest);
        const copied = await fs.promises.readFile(path.join(dest, 'nested', 'hello.txt'), 'utf8');
        expect(copied).toBe('mirato-ok');
    });
});
