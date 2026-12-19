import { db } from '@/core/db';
import ParserWorker from '@/core/workers/parser.worker?worker';
import type { Book, Translation, Verse } from '@/core/types';

export interface BibleImportProgress {
    fileName: string;
    percent: number;
}

/**
 * Imports a MyBible `.SQLite3` file from local disk (via Electron IPC) into Dexie
 * using the existing ParserWorker, then indexes its verses for fast search.
 */
export async function importBibleFromLocalPath(
    filePath: string,
    onProgress?: (progress: BibleImportProgress) => void
): Promise<{ translationId: string; name: string }> {
    const readFileData = window.electron?.ipcRenderer?.readFileData;
    if (!readFileData) {
        throw new Error('Electron filesystem API is unavailable');
    }

    const raw = await readFileData(filePath);
    if (!raw) {
        throw new Error(`Could not read Bible file: ${filePath}`);
    }

    const bytes = raw instanceof Uint8Array ? raw : raw.data;
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const arrayBuffer: ArrayBuffer = copy.buffer;
    const fileName = filePath.split(/[\\/]/).pop() || 'bible.SQLite3';

    return await importBibleArrayBuffer(arrayBuffer, fileName, onProgress);
}

/**
 * Imports a MyBible `.SQLite3` ArrayBuffer into Dexie via ParserWorker
 * matching `src/core/workers/parser.worker.ts` protocol (`fileType: 'sqlite'`,
 * `'metadata'`, `'chunk'`, `'success'`, `'error'`).
 */
export async function importBibleArrayBuffer(
    arrayBuffer: ArrayBuffer,
    fileName: string,
    onProgress?: (progress: BibleImportProgress) => void
): Promise<{ translationId: string; name: string }> {
    const worker = new ParserWorker();
    let importedTranslation: Translation | null = null;
    let importedBooks: Book[] = [];
    const allVerses: Verse[] = [];

    return await new Promise<{ translationId: string; name: string }>((resolve, reject) => {
        const cleanup = () => {
            try {
                worker.terminate();
            } catch { /* ignore */ }
        };

        worker.onmessage = (event: MessageEvent) => {
            const msg = event.data as {
                type: string;
                data?: unknown;
                progress?: number;
                error?: string;
            };

            if (msg.type === 'error') {
                cleanup();
                reject(new Error(msg.error || 'Bible parser failed'));
                return;
            }

            if (msg.type === 'metadata' && msg.data) {
                const meta = msg.data as { translation?: Translation; books?: Book[] };
                if (meta.translation) {
                    importedTranslation = meta.translation;
                    importedBooks = Array.isArray(meta.books) ? meta.books : [];
                    onProgress?.({ fileName, percent: 10 });
                }
            } else if (msg.type === 'chunk' && Array.isArray(msg.data)) {
                const chunk = msg.data as Verse[];
                for (let i = 0; i < chunk.length; i++) {
                    allVerses.push(chunk[i]);
                }
                if (typeof msg.progress === 'number') {
                    // Map worker parse progress (0..100) into 10..75%
                    onProgress?.({ fileName, percent: 10 + Math.round(msg.progress * 0.65) });
                }
            } else if (msg.type === 'success') {
                cleanup();
                if (!importedTranslation) {
                    reject(new Error(`No valid translation metadata found in ${fileName}`));
                    return;
                }
                const tr = importedTranslation;
                onProgress?.({ fileName, percent: 80 });

                // Write metadata + verses in 5 smooth batches so progress advances fluidly 75% -> 100%
                // (`myBibleParser` already populates `words` for every verse inside the worker)
                (async () => {
                    await db.transaction('rw', [db.translations, db.books, db.verses], async () => {
                        await db.verses.where('translationId').equals(tr.id).delete();
                        await db.books.where('translationId').equals(tr.id).delete();
                        await db.translations.put(tr);
                        if (importedBooks.length > 0) {
                            await db.books.bulkAdd(importedBooks);
                        }
                    });
                    onProgress?.({ fileName, percent: 80 });

                    const totalVerses = allVerses.length;
                    const batchSize = Math.max(1000, Math.ceil(totalVerses / 5));
                    for (let offset = 0; offset < totalVerses; offset += batchSize) {
                        const slice = allVerses.slice(offset, offset + batchSize);
                        await db.verses.bulkAdd(slice);
                        const written = Math.min(totalVerses, offset + slice.length);
                        onProgress?.({ fileName, percent: 80 + Math.round((written / Math.max(1, totalVerses)) * 20) });
                    }
                })()
                    .then(() => {
                        onProgress?.({ fileName, percent: 100 });
                        resolve({
                            translationId: tr.id,
                            name: tr.name,
                        });
                    })
                    .catch((err) => {
                        reject(err);
                    });
            }
        };

        worker.onerror = (err) => {
            cleanup();
            reject(new Error(err.message || 'Parser worker crashed'));
        };

        worker.postMessage({ fileType: 'sqlite', content: arrayBuffer, fileName }, [arrayBuffer]);
    });
}
