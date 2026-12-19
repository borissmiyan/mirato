import { describe, it, expect, beforeEach } from 'vitest';
import type { IHymnal } from '@/core/types/hymn';
import type { HymnalAudioPackEntry } from './hymnalAudioCatalog';
import {
    parseRemoteCatalog,
    mergeAudioCatalogs,
    computeCatalogDiff,
    readCachedRemoteCatalog,
    writeCachedRemoteCatalog,
} from './hymnalRemoteCatalog';

describe('hymnalRemoteCatalog', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    it('parses valid catalog.json and drops malformed entries safely', () => {
        const parsed = parseRemoteCatalog({
            schemaVersion: 1,
            updatedAt: '2026-11-27T00:00:00Z',
            hymnals: [
                {
                    id: 'sda-hymnal-en',
                    name: 'SDA Hymnal',
                    language: 'EN',
                    hymnCount: 695,
                    manifestVersion: 2,
                    lyricsPack: {
                        url: 'https://example.com/sda-en-lyrics.mrta',
                        sizeBytes: 3200000,
                        sha256: 'abc123',
                    },
                    audioPacks: {
                        minus: {
                            url: 'https://example.com/sda-en-minus.mrta',
                            sizeBytes: 500000000,
                            version: 1,
                            trackCount: 695,
                        },
                    },
                },
                { id: '', name: 'Broken' },
                null,
            ],
        });

        expect(parsed).not.toBeNull();
        expect(parsed?.hymnals).toHaveLength(1);
        expect(parsed?.hymnals[0]).toMatchObject({
            id: 'sda-hymnal-en',
            name: 'SDA Hymnal',
            language: 'en',
            hymnCount: 695,
            manifestVersion: 2,
        });
        expect(parsed?.hymnals[0]?.lyricsPack?.url).toBe('https://example.com/sda-en-lyrics.mrta');
        expect(parsed?.hymnals[0]?.audioPacks?.minus?.trackCount).toBe(695);
    });

    it('returns null for non-object or missing hymnals array', () => {
        expect(parseRemoteCatalog(null)).toBeNull();
        expect(parseRemoteCatalog({})).toBeNull();
        expect(parseRemoteCatalog({ hymnals: 'invalid' })).toBeNull();
    });

    it('merges remote audio packs with built-in catalog and prefers newer versions', () => {
        const builtin: HymnalAudioPackEntry[] = [
            {
                hymnalId: 'hymns-of-hope-ru',
                name: 'Гимны Надежды',
                language: 'ru',
                variant: 'minus',
                version: 1,
                trackCount: 385,
                sizeBytes: 500,
                sha256: 'old',
                downloadUrl: 'https://example.com/old.mrta',
            },
        ];

        const remote = parseRemoteCatalog({
            schemaVersion: 1,
            hymnals: [
                {
                    id: 'hymns-of-hope-ru',
                    name: 'Гимны Надежды',
                    language: 'ru',
                    hymnCount: 385,
                    manifestVersion: 4,
                    audioPacks: {
                        minus: {
                            url: 'https://example.com/new.mrta',
                            sizeBytes: 600,
                            sha256: 'new',
                            version: 2,
                            trackCount: 385,
                        },
                    },
                },
                {
                    id: 'sda-hymnal-en',
                    name: 'SDA Hymnal',
                    language: 'en',
                    hymnCount: 695,
                    manifestVersion: 1,
                    audioPacks: {
                        plus: {
                            url: 'https://example.com/en-plus.mrta',
                            sizeBytes: 700,
                            version: 1,
                            trackCount: 695,
                        },
                    },
                },
            ],
        });

        const merged = mergeAudioCatalogs(builtin, remote);
        expect(merged).toHaveLength(2);
        const updatedRu = merged.find(p => p.hymnalId === 'hymns-of-hope-ru' && p.variant === 'minus');
        expect(updatedRu?.version).toBe(2);
        expect(updatedRu?.downloadUrl).toBe('https://example.com/new.mrta');
        expect(merged.some(p => p.hymnalId === 'sda-hymnal-en' && p.variant === 'plus')).toBe(true);
    });

    it('computes availableToDownload and updatesByHymnalId from manifestVersion', () => {
        const remote = parseRemoteCatalog({
            schemaVersion: 1,
            hymnals: [
                {
                    id: 'hymns-of-hope-ru',
                    name: 'Гимны Надежды',
                    language: 'ru',
                    hymnCount: 385,
                    manifestVersion: 4,
                    lyricsPack: { url: 'https://example.com/hoh-v4.mrta', sizeBytes: 2000000 },
                },
                {
                    id: 'psalmy-siona-ru',
                    name: 'Псалмы Сиона',
                    language: 'ru',
                    hymnCount: 525,
                    manifestVersion: 1,
                    lyricsPack: { url: 'https://example.com/ps-v1.mrta', sizeBytes: 2500000 },
                },
                {
                    id: 'sda-hymnal-en',
                    name: 'SDA Hymnal',
                    language: 'en',
                    hymnCount: 695,
                    manifestVersion: 1,
                    lyricsPack: { url: 'https://example.com/sda-en.mrta', sizeBytes: 3000000 },
                },
            ],
        });

        const local: IHymnal[] = [
            { id: 'hymns-of-hope-ru', name: 'Гимны Надежды', language: 'ru', itemCount: 385, syncedManifestVersion: 3 },
            { id: 'psalmy-siona-ru', name: 'Псалмы Сиона', language: 'ru', itemCount: 525, syncedManifestVersion: 1 },
        ];

        const diff = computeCatalogDiff(remote, local);
        expect(diff.availableToDownload.map(h => h.id)).toEqual(['sda-hymnal-en']);
        expect(Object.keys(diff.updatesByHymnalId)).toEqual(['hymns-of-hope-ru']);
    });

    it('persists and reads cached catalog cleanly', () => {
        const catalog = parseRemoteCatalog({
            schemaVersion: 1,
            hymnals: [{ id: 'test-h', name: 'Test', language: 'ru', hymnCount: 10, manifestVersion: 1 }],
        });
        expect(catalog).not.toBeNull();
        writeCachedRemoteCatalog(catalog!, '"etag-123"');
        const cached = readCachedRemoteCatalog();
        expect(cached?.etag).toBe('"etag-123"');
        expect(cached?.catalog.hymnals[0]?.id).toBe('test-h');
    });
});
