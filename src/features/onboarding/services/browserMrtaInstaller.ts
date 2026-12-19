import JSZip from 'jszip';
import { db } from '@/core/db';
import type { IHymnal, IHymnalManifest } from '@/core/types/hymn';
import type { IPresentationFile } from '@/core/types';
import { invalidateHymnIndexCache } from '@/features/hymns/services/hymnIndexCache';
import { importBibleArrayBuffer } from './biblePackImporter';

const MRTA_KEY_SEED = 'mirato-hymnal-audio-pack-v1::mirato-audio-salt-2026';

async function decryptMrtaBytesInBrowser(data: Uint8Array): Promise<ArrayBuffer> {
    const isMrta =
        data.byteLength > 33 &&
        data[0] === 0x4d &&
        data[1] === 0x52 &&
        data[2] === 0x54 &&
        data[3] === 0x41 &&
        data[4] === 0x01;

    if (!isMrta) {
        const copy = new Uint8Array(data.byteLength);
        copy.set(data);
        return copy.buffer;
    }

    const iv = data.slice(5, 17);
    const ciphertextWithTag = data.slice(17);
    const keyMaterial = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(MRTA_KEY_SEED));
    const aesKey = await crypto.subtle.importKey('raw', keyMaterial, { name: 'AES-GCM' }, false, ['decrypt']);
    return await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, ciphertextWithTag);
}

/**
 * Stage 1 (Network): Streams `.mrta` bytes in browser with real byte-level progress (`0..100%`).
 * Designed to run concurrently (e.g. 3 parallel downloads) while Stage 2 imports sequentially.
 */
export async function downloadMrtaBytesInBrowser(
    url: string,
    expectedBytes: number,
    onProgress?: (percent: number) => void,
    signal?: AbortSignal
): Promise<Uint8Array> {
    const fetchUrl = url.startsWith('https://github.com/borissmiyan/mirato-hymnals/')
        ? `/__dev-mrta-proxy?url=${encodeURIComponent(url)}`
        : url;

    onProgress?.(2);
    const res = await fetch(fetchUrl, { signal });
    if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
    }

    const headerLen = Number(res.headers.get('content-length')) || 0;
    const total = headerLen > 0 ? headerLen : expectedBytes;

    if (!res.body) {
        const buf = new Uint8Array(await res.arrayBuffer());
        onProgress?.(100);
        return buf;
    }

    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    let lastEmit = 0;

    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
            chunks.push(value);
            received += value.byteLength;
            const now = Date.now();
            if (now - lastEmit >= 80) {
                lastEmit = now;
                const pct = total > 0 ? Math.min(99, Math.round((received / total) * 100)) : 50;
                onProgress?.(pct);
            }
        }
    }

    const merged = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
    }
    onProgress?.(100);
    return merged;
}

/**
 * Stage 2 (CPU + IndexedDB): Decrypts AES-256-GCM `.mrta` bytes, unpacks via JSZip,
 * and imports Bibles and/or Hymnals into Dexie with granular progress (`0..100%`).
 */
export async function importMrtaBytesInBrowser(
    rawBytes: Uint8Array,
    onProgress?: (percent: number) => void
): Promise<{ biblesImported: number; hymnalsImported: number }> {
    onProgress?.(5);
    const zipBuffer = await decryptMrtaBytesInBrowser(rawBytes);
    const zip = await JSZip.loadAsync(zipBuffer);
    onProgress?.(15);

    let biblesImported = 0;
    let hymnalsImported = 0;

    const sqliteEntries = Object.values(zip.files).filter(
        f => !f.dir && /\.sqlite3$/i.test(f.name)
    );
    for (const entry of sqliteEntries) {
        const buf = await entry.async('arraybuffer');
        const fileName = entry.name.split('/').pop() || 'bible.SQLite3';
        await importBibleArrayBuffer(buf, fileName, (p) => {
            onProgress?.(15 + Math.round(p.percent * 0.85));
        });
        biblesImported++;
    }

    const manifestEntries = Object.values(zip.files).filter(
        f => !f.dir && /(^|\/)hymnal\.json$/i.test(f.name)
    );
    for (const mEntry of manifestEntries) {
        const baseDir = mEntry.name.includes('/')
            ? mEntry.name.slice(0, mEntry.name.lastIndexOf('/') + 1)
            : '';
        const manifest = JSON.parse(await mEntry.async('string')) as IHymnalManifest;
        if (!manifest?.id || !Array.isArray(manifest.hymns)) continue;

        const hymnal: IHymnal = {
            id: manifest.id,
            name: manifest.name,
            language: manifest.language || 'ru',
            publisher: manifest.publisher,
            year: manifest.year,
            description: manifest.description,
            itemCount: manifest.hymns.length,
            isBuiltIn: false,
            defaultThemeId: manifest.defaultThemeId,
            thematicIndex: manifest.thematicIndex,
            syncedManifestVersion: manifest.manifestVersion ?? 1,
        };
        await db.hymnals.put(hymnal);

        const presentations: IPresentationFile[] = [];
        const totalHymns = manifest.hymns.length;
        const BATCH_SIZE = 48;

        for (let start = 0; start < totalHymns; start += BATCH_SIZE) {
            const slice = manifest.hymns.slice(start, start + BATCH_SIZE);
            const batchResults = await Promise.all(
                slice.map(async (h) => {
                    if (!h.file) return null;
                    const mrtpEntry = zip.file(`${baseDir}${h.file}`);
                    if (!mrtpEntry) return null;
                    try {
                        const innerZip = await JSZip.loadAsync(await mrtpEntry.async('arraybuffer'));
                        const presJson = innerZip.file('presentation.json');
                        if (!presJson) return null;
                        const parsed = JSON.parse(await presJson.async('string')) as IPresentationFile;
                        const num = h.hymnNumber || h.number || 0;
                        const presId = parsed.id || `${manifest.id}_${num}_${h.id || h.file}`;
                        return {
                            ...parsed,
                            id: presId,
                            hymnalId: manifest.id,
                            metadata: {
                                ...parsed.metadata,
                                isHymnLibraryItem: true,
                                hymnOrder: num,
                            },
                        } as IPresentationFile;
                    } catch {
                        return null;
                    }
                })
            );

            for (const pres of batchResults) {
                if (pres) presentations.push(pres);
            }

            const done = Math.min(totalHymns, start + slice.length);
            onProgress?.(20 + Math.round((done / Math.max(1, totalHymns)) * 70));
        }

        if (presentations.length > 0) {
            const WRITE_BATCH = 250;
            const totalWrite = presentations.length;
            for (let offset = 0; offset < totalWrite; offset += WRITE_BATCH) {
                await db.presentationFiles.bulkPut(presentations.slice(offset, offset + WRITE_BATCH));
                const written = Math.min(totalWrite, offset + WRITE_BATCH);
                onProgress?.(90 + Math.round((written / Math.max(1, totalWrite)) * 10));
            }
            invalidateHymnIndexCache();
        }
        hymnalsImported++;
    }

    onProgress?.(100);
    return { biblesImported, hymnalsImported };
}
