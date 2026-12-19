// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let tempUserData = '';

vi.mock('electron', () => ({
    app: {
        isPackaged: false,
        getPath: () => tempUserData,
        getAppPath: () => tempUserData,
    },
}));

describe('hymnDirectories (migration, deduplication, and recursive copy)', () => {
    beforeEach(() => {
        tempUserData = fs.mkdtempSync(path.join(os.tmpdir(), 'mirato-hymn-dirs-'));
        vi.resetModules();
    });

    afterEach(() => {
        fs.rmSync(tempUserData, { recursive: true, force: true });
    });

    it('preserves bundled hymnals into downloaded/, deduplicates same-id folders, and migrates legacy root folders to custom/', async () => {
        const hymnalsDir = path.join(tempUserData, 'Hymnals');
        const bundledRu = path.join(hymnalsDir, 'bundled', 'ru', 'old-bundled');
        const downloadedRuOld = path.join(hymnalsDir, 'downloaded', 'ru', 'Гимны Надежды');
        const downloadedRuNew = path.join(hymnalsDir, 'downloaded', 'ru', 'hymns-of-hope-ru');
        const legacyRootFolder = path.join(hymnalsDir, 'MyLegacyChoir');

        for (const d of [bundledRu, downloadedRuOld, downloadedRuNew, legacyRootFolder]) {
            fs.mkdirSync(d, { recursive: true });
        }

        fs.writeFileSync(path.join(bundledRu, 'hymnal.json'), JSON.stringify({ id: 'bundled-1', manifestVersion: 1, hymns: [] }));
        fs.writeFileSync(path.join(downloadedRuOld, 'hymnal.json'), JSON.stringify({ id: 'hymns-of-hope-ru', manifestVersion: 1, hymns: [{ id: '1' }] }));
        fs.writeFileSync(path.join(downloadedRuNew, 'hymnal.json'), JSON.stringify({ id: 'hymns-of-hope-ru', manifestVersion: 3, hymns: [{ id: '1' }, { id: '2' }] }));
        fs.writeFileSync(path.join(legacyRootFolder, '1 - Song.mrtp'), 'data');

        const mod = await import('./hymnDirectories');
        mod.initHymnDirectoriesAndMigration();

        // 1. Bundled hymnal copied into downloaded/
        expect(fs.existsSync(path.join(hymnalsDir, 'downloaded', 'ru', 'old-bundled', 'hymnal.json'))).toBe(true);
        // 2. Duplicate older Cyrillic folder removed, newer canonical kept
        expect(fs.existsSync(downloadedRuOld)).toBe(false);
        expect(fs.existsSync(downloadedRuNew)).toBe(true);
        // 3. Legacy root folder moved into custom/
        expect(fs.existsSync(legacyRootFolder)).toBe(false);
        expect(fs.existsSync(path.join(hymnalsDir, 'custom', 'MyLegacyChoir', '1 - Song.mrtp'))).toBe(true);
    });

    it('copyRecursive overwrites hymnal.json while preserving existing custom .mrtp files', async () => {
        const src = path.join(tempUserData, 'src');
        const dest = path.join(tempUserData, 'dest');
        fs.mkdirSync(src, { recursive: true });
        fs.mkdirSync(dest, { recursive: true });

        fs.writeFileSync(path.join(src, 'hymnal.json'), JSON.stringify({ manifestVersion: 2 }));
        fs.writeFileSync(path.join(src, '1.mrtp'), 'new-bytes');
        fs.writeFileSync(path.join(dest, 'hymnal.json'), JSON.stringify({ manifestVersion: 1 }));
        fs.writeFileSync(path.join(dest, '1.mrtp'), 'existing-bytes');

        const mod = await import('./hymnDirectories');
        await mod.copyRecursive(src, dest);

        expect(JSON.parse(fs.readFileSync(path.join(dest, 'hymnal.json'), 'utf-8'))).toEqual({ manifestVersion: 2 });
        expect(fs.readFileSync(path.join(dest, '1.mrtp'), 'utf-8')).toBe('existing-bytes');
    });
});
