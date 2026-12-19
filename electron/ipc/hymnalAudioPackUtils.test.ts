// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('electron', () => ({
    app: {
        getPath: () => os.tmpdir(),
    },
}));

import {
    computeFileSha256,
    sanitizeId,
    normalizeVariant,
    resolvePackKey,
    parsePackDirName,
    hasTrackInDir,
    computeDirStats,
} from './hymnalAudioPackUtils';

describe('hymnalAudioPackUtils (SHA-256, path safety, audio track discovery)', () => {
    let tmpDir: string;

    beforeEach(async () => {
        tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mirato-audioutils-'));
    });

    afterEach(async () => {
        await fs.promises.rm(tmpDir, { recursive: true, force: true });
    });

    it('computes accurate streaming SHA-256 digest of disk files', async () => {
        const content = Buffer.from('mirato-audio-pack-stream-content-1234567890');
        const expected = crypto.createHash('sha256').update(content).digest('hex');
        const filePath = path.join(tmpDir, 'pack.mrta');
        await fs.promises.writeFile(filePath, content);

        expect(await computeFileSha256(filePath)).toBe(expected);
    });

    it('sanitizes pack IDs against path traversal and normalizes variants/keys', () => {
        expect(sanitizeId('../../etc/passwd')).not.toContain('..');
        expect(sanitizeId('gimny-nadezhdy_1')).toBe('gimny-nadezhdy_1');
        expect(normalizeVariant('plus')).toBe('plus');
        expect(normalizeVariant('minus')).toBe('minus');
        expect(normalizeVariant('unknown')).toBe('minus');
        expect(resolvePackKey('gimny', 'minus')).toBe('gimny');
        expect(resolvePackKey('gimny', 'plus')).toBe('gimny__plus');
        expect(parsePackDirName('gimny__plus')).toEqual({ hymnalId: 'gimny', variant: 'plus', packKey: 'gimny__plus' });
        expect(parsePackDirName('gimny')).toEqual({ hymnalId: 'gimny', variant: 'minus', packKey: 'gimny' });
    });

    it('detects numbered hymn audio tracks and computes directory stats', async () => {
        await fs.promises.writeFile(path.join(tmpDir, '001.ogg'), Buffer.alloc(1024));
        await fs.promises.writeFile(path.join(tmpDir, '42.ogg'), Buffer.alloc(2048));
        await fs.promises.writeFile(path.join(tmpDir, 'readme.txt'), Buffer.from('ignore'));

        expect(hasTrackInDir(tmpDir, 1)).toBe(true);
        expect(hasTrackInDir(tmpDir, 42)).toBe(true);
        expect(hasTrackInDir(tmpDir, 99)).toBe(false);

        const stats = await computeDirStats(tmpDir);
        expect(stats.oggCount).toBe(2);
        expect(stats.bytes).toBeGreaterThanOrEqual(3072);
    });
});
