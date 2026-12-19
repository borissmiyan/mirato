// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readHymnalManifest, readHymnalCover, scanHymnals } from './hymnManifestHelper';

describe('hymnManifestHelper (Electron filesystem hymnal scanner)', () => {
    let tmpRoot: string;

    beforeEach(() => {
        tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mirato-hymn-manifest-'));
    });

    afterEach(() => {
        fs.rmSync(tmpRoot, { recursive: true, force: true });
    });

    it('generates and sorts manifest from .mrtp/.ektp files when hymnal.json is absent', async () => {
        const dir = path.join(tmpRoot, 'Custom Choir');
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, '12 - Amazing Grace.mrtp'), 'zip');
        fs.writeFileSync(path.join(dir, '2. Holy Night.ektp'), 'zip');
        fs.writeFileSync(path.join(dir, 'notes.txt'), 'ignore me');

        const manifest = await readHymnalManifest(dir);

        expect(manifest.id).toBe('custom-choir');
        expect(manifest.hymns).toHaveLength(2);
        expect(manifest.hymns[0].hymnNumber).toBe(2);
        expect(manifest.hymns[0].title).toBe('Holy Night');
        expect(manifest.hymns[1].hymnNumber).toBe(12);
        expect(manifest.hymns[1].title).toBe('Amazing Grace');
    });

    it('normalizes existing hymnal.json entries and matches files on disk', async () => {
        const dir = path.join(tmpRoot, 'hope');
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, '5_Praise.mrtp'), 'zip');
        fs.writeFileSync(
            path.join(dir, 'hymnal.json'),
            JSON.stringify({
                id: 'hope-ru',
                name: 'Гимны Надежды',
                hymns: [{ id: 'h5', number: 5, title: 'Хвалите Господа' }],
            }),
        );

        const manifest = await readHymnalManifest(dir);

        expect(manifest.id).toBe('hope-ru');
        expect(manifest.hymns[0].hymnNumber).toBe(5);
        expect(manifest.hymns[0].file).toBe('5_Praise.mrtp');
        expect(manifest.hymns[0].stableHymnId).toBe('hope-ru_h5');
    });

    it('reads cover image as base64 data URI and returns null when missing', async () => {
        const dir = path.join(tmpRoot, 'cover-test');
        fs.mkdirSync(dir, { recursive: true });

        expect(await readHymnalCover(dir)).toBeNull();

        fs.writeFileSync(path.join(dir, 'cover.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
        const uri = await readHymnalCover(dir);
        expect(uri).toMatch(/^data:image\/png;base64,/);
    });

    it('scans downloaded, bundled, and custom hymnals in priority order with language detection and custom mtimes', async () => {
        const libraryDir = path.join(tmpRoot, 'Hymnals');
        const bundledAppDir = path.join(tmpRoot, 'app-bundled');

        const dlDir = path.join(libraryDir, 'downloaded', 'ru', 'hope-ru');
        const bunDir = path.join(bundledAppDir, 'en', 'sda-en');
        const custDir = path.join(libraryDir, 'custom', 'uk', 'local-uk');
        for (const d of [dlDir, bunDir, custDir]) fs.mkdirSync(d, { recursive: true });

        fs.writeFileSync(path.join(dlDir, 'hymnal.json'), JSON.stringify({ id: 'hope-ru', name: 'Hope', hymns: [] }));
        fs.writeFileSync(path.join(bunDir, 'hymnal.json'), JSON.stringify({ id: 'sda-en', name: 'SDA', hymns: [] }));
        fs.writeFileSync(path.join(custDir, '1 - Song.mrtp'), 'bytes');

        const results = await scanHymnals(libraryDir, bundledAppDir);

        expect(results).toHaveLength(3);
        expect(results[0]).toMatchObject({ path: dlDir, languageFolder: 'ru', isDownloaded: true, isBundled: false });
        expect(results[1]).toMatchObject({ path: bunDir, languageFolder: 'en', isBundled: true });
        expect(results[2]).toMatchObject({ path: custDir, languageFolder: 'uk', isBundled: false });
        // Only custom hymnals collect file mtimes; downloaded/bundled skip stat() for instant startup
        expect(Object.keys(results[0].ektpFileMtimes)).toHaveLength(0);
        expect(Object.keys(results[2].ektpFileMtimes)).toContain('1 - Song.mrtp');
    });
});
