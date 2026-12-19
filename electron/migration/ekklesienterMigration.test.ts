// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('electron', () => ({
    default: {
        app: {
            getPath: () => os.tmpdir(),
        },
    },
}));

import { migrateFromEkklesienterIfNeeded, MIGRATION_MARKER_FILE } from './ekklesienterMigration';

describe('ekklesienterMigration (legacy Ekklesienter -> Mirato userData migration)', () => {
    let tmpRoot: string;

    beforeEach(async () => {
        tmpRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mirato-migrate-'));
    });

    afterEach(async () => {
        await fs.promises.rm(tmpRoot, { recursive: true, force: true });
    });

    it('returns source_not_found cleanly when legacy directory does not exist', () => {
        const res = migrateFromEkklesienterIfNeeded({
            sourceUserDataDir: path.join(tmpRoot, 'nonexistent'),
            targetUserDataDir: path.join(tmpRoot, 'target'),
        });
        expect(res.migrated).toBe(false);
        expect(res.reason).toBe('source_not_found');
    });

    it('copies legacy files into Mirato userData, writes marker, and stays idempotent on second run', async () => {
        const srcDir = path.join(tmpRoot, 'Ekklesienter');
        const dstDir = path.join(tmpRoot, 'Mirato');
        await fs.promises.mkdir(path.join(srcDir, 'Local Storage'), { recursive: true });
        await fs.promises.writeFile(path.join(srcDir, 'Local Storage', 'prefs.json'), '{"theme":"dark"}');

        const first = migrateFromEkklesienterIfNeeded({
            sourceUserDataDir: srcDir,
            targetUserDataDir: dstDir,
        });
        expect(first.migrated).toBe(true);
        expect(first.reason).toBe('success');
        expect(first.copiedFilesCount).toBeGreaterThanOrEqual(1);
        expect(fs.existsSync(path.join(dstDir, MIGRATION_MARKER_FILE))).toBe(true);
        expect(await fs.promises.readFile(path.join(dstDir, 'Local Storage', 'prefs.json'), 'utf-8')).toBe('{"theme":"dark"}');

        // Second run must be a no-op (already_migrated)
        const second = migrateFromEkklesienterIfNeeded({
            sourceUserDataDir: srcDir,
            targetUserDataDir: dstDir,
        });
        expect(second.migrated).toBe(false);
        expect(second.reason).toBe('already_migrated');
    });
});
