// @harness-ignore: storage-cleanup (offline-first desktop app without cloud auth/logout; see .planning/CONTEXT.md)
import Dexie, { type EntityTable } from 'dexie';
import { Verse, Book, Translation, IBlock, IPresentationFile, IServiceFile, ITemplate, ILogoEntry, IBackgroundEntry, IMediaItem, IMediaBin, IPresentationBin, IAudioScope } from '../types';
import { IHymnTheme, IHymnal, IHymnStableIdMap } from '../types/hymn';
import { IErrorLog } from '../types/error';
import { extractWords } from '@/features/search/utils/bibleSearchUtils';
import { DEFAULT_BLOCKS, DEFAULT_TEMPLATES } from '../data/presentationData';

interface Setting {
    key: string;
    value: unknown;
}

const DB_NAME = 'ScripturePresenterDB';

// NOTE: If you get schema errors, clear IndexedDB in browser DevTools
// Application > Storage > IndexedDB > Delete "ScripturePresenterDB"

export class ScriptureDatabase extends Dexie {
    verses!: EntityTable<Verse, 'id'>;
    books!: EntityTable<Book, 'id'>;
    settings!: EntityTable<Setting, 'key'>;
    translations!: EntityTable<Translation, 'id'>;

    // Presentation tables
    blocks!: EntityTable<IBlock, 'id'>;
    presentationFiles!: EntityTable<IPresentationFile, 'id'>;
    serviceFiles!: EntityTable<IServiceFile, 'id'>;
    templates!: EntityTable<ITemplate, 'id'>;
    logos!: EntityTable<ILogoEntry, 'id'>;
    backgrounds!: EntityTable<IBackgroundEntry, 'id'>;
    mediaPool!: EntityTable<IMediaItem, 'id'>;
    mediaBins!: EntityTable<IMediaBin, 'id'>;
    presentationBins!: EntityTable<IPresentationBin, 'id'>;
    audioScopes!: EntityTable<IAudioScope, 'id'>;
    error_logs!: EntityTable<IErrorLog, 'id'>;

    // Hymn tables
    hymnThemes!: EntityTable<IHymnTheme, 'id'>;
    hymnals!: EntityTable<IHymnal, 'id'>;
    hymnStableIdMap!: EntityTable<IHymnStableIdMap, 'stableId'>;

    // Loading status trackers
    private _isInitializing = false;
    private _initPromise: Promise<void> | null = null;
    public progress = 0;

    constructor() {
        super(DB_NAME);

        // Single consolidated schema — all tables defined upfront.
        // Previous migrations (v1–v16) have been collapsed since there are no existing users.
        this.version(5).stores({
            verses: '++id, [translationId+bookId+chapter], translationId, *words',
            books: '++id, [translationId+bookId], translationId',
            translations: 'id',
            settings: 'key',
            blocks: 'id',
            presentationFiles: 'id, updatedAt, workflowId, lastOpened, serviceId, hymnalId, binId, ektpHash',
            templates: 'id, category',
            logos: 'id',
            backgrounds: 'id',
            mediaPool: 'id, name, path, type, createdAt, binId',
            mediaBins: 'id, createdAt',
            presentationBins: 'id, createdAt',
            audioScopes: 'id, presentationId, startSlideId, endSlideId',
            serviceFiles: 'id, lastOpened, updatedAt',
        });

        // v6: Added error_logs for stability tracking
        this.version(6).stores({
            error_logs: 'id, timestamp, severity',
        });

        // v7: Added Hymns module tables
        this.version(7).stores({
            hymnThemes: 'id',
            hymnals: 'id',
            hymnStableIdMap: 'stableId, hymnalId, presentationId',
        });

        // Seed initial data if needed
        this.on('populate', () => this.seed());

        // The 'ready' hook in Dexie runs before DB is fully available to the app
        this.on('ready', () => {
             this._initPromise = this.internalInit();
             return this._initPromise;
        });
    }

    /**
     * Public method to await full database readiness (including reindexing)
     */
    public async waitForFullReady(): Promise<void> {
        await this.open();
        if (this._initPromise) await this._initPromise;
    }

    private async internalInit() {
        if (this._isInitializing) return;
        this._isInitializing = true;
        try {
            await this.sanitize();
            await this.cleanupDummyKjvTranslation();
            await this.reindexVerses();
        } finally {
            this._isInitializing = false;
        }
    }

    /**
     * One-time cleanup of the legacy 3-verse dummy KJV placeholder translation.
     * Never removes a real imported KJV/KJV+ translation (> 15 verses).
     */
    private async cleanupDummyKjvTranslation() {
        try {
            const done = await this.settings.get('dummy_kjv_cleaned_v1');
            if (done?.value === true) return;

            const kjv = await this.translations.get('KJV');
            if (kjv) {
                const verseCount = await this.verses.where('translationId').equals('KJV').count();
                if (verseCount <= 15) {
                    await this.transaction('rw', [this.verses, this.books, this.translations], async () => {
                        await this.verses.where('translationId').equals('KJV').delete();
                        await this.books.where('translationId').equals('KJV').delete();
                        await this.translations.delete('KJV');
                    });
                }
            }
            await this.settings.put({ key: 'dummy_kjv_cleaned_v1', value: true });
        } catch (err) {
            console.error('[DB] Dummy KJV cleanup failed:', err);
        }
    }

    async reindexVerses() {
        try {
            // Check if we've already completed v5 reindexing
            const setting = await this.settings.get('verses_indexed_v5');
            if (setting?.value === true) return;

            // Count total unindexed verses for progress reporting
            const total = await this.verses.filter(v => !v.words || v.words.length === 0).count();
            if (total === 0) {
                await this.settings.put({ key: 'verses_indexed_v5', value: true });
                return;
            }

            await this.settings.put({ key: 'reindex_progress', value: { indexed: 0, total } });

            // Proceed in batches to avoid locking the whole DB for long periods
            const BATCH_SIZE = 1000;
            let lastId = 0;
            let indexed = 0;

            while (true) {
                const batch = await this.verses
                    .where('id')
                    .above(lastId)
                    .limit(BATCH_SIZE)
                    .toArray();
                if (batch.length === 0) break;

                const lastItem = batch[batch.length - 1];
                if (lastItem && typeof lastItem.id === 'number') {
                    lastId = lastItem.id;
                } else {
                    lastId += batch.length;
                }

                const updates: Verse[] = [];
                for (const v of batch) {
                    if (!v.words || v.words.length === 0) {
                        v.words = extractWords(v.text);
                        updates.push(v);
                    }
                }

                if (updates.length > 0) {
                    await this.verses.bulkPut(updates);
                    indexed += updates.length;
                    // Update progress in settings so UI can react
                    await this.settings.put({ key: 'reindex_progress', value: { indexed, total } });
                }

                // Yield to event loop to avoid blocking the UI thread
                await new Promise(r => setTimeout(r, 0));
            }

            await this.settings.put({ key: 'verses_indexed_v5', value: true });
            await this.settings.delete('reindex_progress');
        } catch (err) {
            console.error('[DB] Reindexing failed:', err);
            await this.settings.delete('reindex_progress').catch(() => {});
        }
    }

    /**
     * Reindexes only the unindexed verses for a specific translation.
     * Called after importing a new Bible to ensure words are indexed
     * without triggering a full DB re-scan.
     */
    async reindexTranslationVerses(translationId: string): Promise<void> {
        try {
            const allVerses = await this.verses
                .where('translationId')
                .equals(translationId)
                .toArray();

            const unindexed = allVerses.filter(v => !v.words || v.words.length === 0);
            if (unindexed.length === 0) return;

            const total = unindexed.length;
            await this.settings.put({ key: 'reindex_progress', value: { indexed: 0, total } });

            const BATCH_SIZE = 1000;
            let indexed = 0;

            for (let i = 0; i < unindexed.length; i += BATCH_SIZE) {
                const batch = unindexed.slice(i, i + BATCH_SIZE).map(v => ({
                    ...v,
                    words: extractWords(v.text)
                }));
                await this.verses.bulkPut(batch);
                indexed += batch.length;
                await this.settings.put({ key: 'reindex_progress', value: { indexed, total } });
                await new Promise(r => setTimeout(r, 0));
            }

            await this.settings.delete('reindex_progress');
        } catch (err) {
            console.error('[DB] Translation reindexing failed:', err);
            await this.settings.delete('reindex_progress').catch(() => {});
        }
    }

    async sanitize() {
        try {
            // Truly one-time sanitization guard — prevents deserializing 5,000+ bundled hymns
            // (~100 MB) from IndexedDB on every single app launch.
            const alreadySanitized = await this.settings.get('db_sanitized_v7');
            if (alreadySanitized?.value === true) return;

            // 1. Sanitize Media Pool
            // Only remove broken blob URLs if the item DOES NOT have actual binary data saved in IndexedDB.
            // If it has data or is audio/video, just clear the stale path so it loads from the Blob/IPC.
            // For now, let's keep it but make it non-blocking.
            const brokenItems = await this.mediaPool
                .filter(item => 
                    typeof item.path === 'string' && (
                        item.path.startsWith('blob:') || 
                        item.path.includes('webkit-fake-url')
                    )
                )
                .toArray();
            
            if (brokenItems.length > 0) {
                const toDelete: string[] = [];
                for (const item of brokenItems) {
                    // Never delete items that possess binary data Blob or are audio/video assets
                    if (item.data || item.type === 'audio' || item.type === 'video') {
                        await this.mediaPool.update(item.id, { path: undefined });
                    } else {
                        toDelete.push(item.id);
                    }
                }
                if (toDelete.length > 0) {
                    console.warn(`[DB] Sanitizing ${toDelete.length} empty broken media items...`);
                    await this.mediaPool.bulkDelete(toDelete);
                }
            }

            // 2. Sanitize Presentation Thumbnails (streaming cursor to avoid 100 MB RAM spike)
            const brokenPresIds: string[] = [];
            await this.presentationFiles.each(pres => {
                if (pres.thumbnailUrl?.startsWith('blob:') || pres.thumbnailUrl?.includes('webkit-fake-url')) {
                    brokenPresIds.push(pres.id);
                }
            });

            if (brokenPresIds.length > 0) {
                for (const id of brokenPresIds) {
                    await this.presentationFiles.update(id, { thumbnailUrl: undefined });
                }
            }

            await this.settings.put({ key: 'db_sanitized_v7', value: true });
        } catch (err) {
            console.error('[DB] Sanitization failed:', err);
        }
    }

    async seed() {
        // Bible translations are now installed via Onboarding (online catalog or offline .mrta/.SQLite3)
        // rather than seeding a 3-verse dummy KJV placeholder.
        const blocksCount = await this.blocks.count();
        if (blocksCount === 0) {
            await this.blocks.bulkAdd(DEFAULT_BLOCKS);
        }

        const templatesCount = await this.templates.count();
        if (templatesCount === 0) {
            await this.templates.bulkAdd(DEFAULT_TEMPLATES);
        }
    }
}

export const db = new ScriptureDatabase();
