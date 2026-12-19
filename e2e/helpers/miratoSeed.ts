import { type Page, expect } from '@playwright/test';

export interface SeededWorkspaceIds {
    serviceId: string;
    masterPresId: string;
    secondPresId: string;
    outerPresId: string;
    innerPresId: string;
    hymnPresId: string;
    rootSlide0Id: string;
    rootNestedSlotId: string;
    rootSlide2Id: string;
}

export const SEEDED_IDS: SeededWorkspaceIds = {
    serviceId: 'e2e-srv-sunday',
    masterPresId: 'e2e-pres-master',
    secondPresId: 'e2e-pres-second',
    outerPresId: 'e2e-pres-outer',
    innerPresId: 'e2e-pres-inner',
    hymnPresId: 'e2e-hymn-lib-1',
    rootSlide0Id: 'e2e-root-s0',
    rootNestedSlotId: 'e2e-root-nested-outer',
    rootSlide2Id: 'e2e-root-s2',
};

/**
 * Prepares a clean, deterministic Mirato workspace in browser IndexedDB + localStorage:
 * - Marks onboarding complete so the first-run wizard does not block UI tests.
 * - Seeds 1 service with 2 presentations + nested-in-nested presentation tree + 1 library hymn + Bible verses.
 */
export async function bootSeededMirato(
    page: Page,
    options: { initialMode?: 'scripture' | 'presentation' | 'hymns'; selectMaster?: boolean } = {}
): Promise<SeededWorkspaceIds> {
    const initialMode = options.initialMode ?? 'presentation';
    const selectMaster = options.selectMaster ?? true;

    await page.addInitScript(
        ({ mode, seedIds, shouldSelect }) => {
            localStorage.setItem('mirato_onboarding_completed_v1', 'true');
            localStorage.setItem('i18nextLng', 'ru');
            localStorage.setItem('app-mode', JSON.stringify(mode));
            localStorage.setItem(
                'bible-navigation',
                JSON.stringify({
                    state: {
                        currentTranslationId: 'RST',
                        currentBookId: 'GEN',
                        currentChapter: 1,
                    },
                    version: 0,
                })
            );
            if (shouldSelect && !localStorage.getItem('presentation-storage')) {
                localStorage.setItem(
                    'presentation-storage',
                    JSON.stringify({
                        state: {
                            activeServiceId: seedIds.serviceId,
                            activePresentationId: seedIds.masterPresId,
                            selectedPresentationId: seedIds.masterPresId,
                            previewSlideId: seedIds.rootSlide0Id,
                            activeBlockId: null,
                            presentationBinNavPath: [],
                        },
                        version: 0,
                    })
                );
            }
        },
        { mode: initialMode, seedIds: SEEDED_IDS, shouldSelect: selectMaster }
    );

    // First load opens Dexie schema & creates all object stores
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#root', { state: 'attached', timeout: 15_000 });

    // Seed deterministic records directly into IndexedDB ScripturePresenterDB
    await page.evaluate(async (ids) => {
        const openDb = () =>
            new Promise<IDBDatabase>((resolve, reject) => {
                const req = indexedDB.open('ScripturePresenterDB');
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
            });

        // Wait up to 8s for Dexie to create its tables on first page boot
        let idb: IDBDatabase | null = null;
        for (let i = 0; i < 40; i++) {
            const candidate = await openDb();
            if (candidate.objectStoreNames.contains('serviceFiles') && candidate.objectStoreNames.contains('presentationFiles')) {
                idb = candidate;
                break;
            }
            candidate.close();
            await new Promise((r) => setTimeout(r, 200));
        }
        if (!idb) throw new Error('ScripturePresenterDB stores did not initialize in time');

        const now = new Date('2026-01-15T10:00:00.000Z');
        const makeTextSlide = (id: string, title: string, order: number) => ({
            id,
            type: 'normal',
            order,
            blockId: 'default',
            templateId: 'default',
            content: {
                variables: { title },
                canvasItems: [
                    {
                        id: `item-${id}`,
                        type: 'text',
                        x: 10,
                        y: 35,
                        width: 80,
                        height: 25,
                        zIndex: 1,
                        text: {
                            content: title,
                            fontSize: 64,
                            color: '#ffffff',
                            textAlign: 'center',
                            resizingMode: 'auto-height',
                        },
                    },
                ],
            },
        });

        const innerPres = {
            id: ids.innerPresId,
            name: 'Вложенная 2-го уровня',
            slides: [makeTextSlide('e2e-inner-s0', 'Внутренний слайд 1', 0), makeTextSlide('e2e-inner-s1', 'Внутренний слайд 2', 1)],
            createdAt: now,
            updatedAt: now,
            lastOpened: now,
        };

        const outerPres = {
            id: ids.outerPresId,
            name: 'Вложенная 1-го уровня',
            slides: [
                makeTextSlide('e2e-outer-s0', 'Внешний вложенный 1', 0),
                {
                    id: 'e2e-outer-nested-inner',
                    type: 'normal',
                    order: 1,
                    blockId: 'master-presentation',
                    templateId: 'default',
                    masterPresentationId: ids.innerPresId,
                    content: { variables: { title: 'Вложенная 2-го уровня' }, canvasItems: [] },
                },
                makeTextSlide('e2e-outer-s2', 'Внешний вложенный финал', 2),
            ],
            createdAt: now,
            updatedAt: now,
            lastOpened: now,
        };

        const masterPres = {
            id: ids.masterPresId,
            name: 'Воскресное служение',
            serviceId: ids.serviceId,
            slides: [
                {
                    id: ids.rootSlide0Id,
                    type: 'normal',
                    order: 0,
                    blockId: 'bible',
                    templateId: 'default',
                    content: {
                        variables: {
                            bookId: 'GEN',
                            chapter: 1,
                            verseStart: 1,
                            translationId: 'RST',
                            content: 'В начале сотворил Бог небо и землю.',
                            secondTranslationId: 'KJV',
                            secondVerseText: 'In the beginning God created the heaven and the earth.',
                        },
                        canvasItems: [],
                    },
                },
                {
                    id: ids.rootNestedSlotId,
                    type: 'normal',
                    order: 1,
                    blockId: 'master-presentation',
                    templateId: 'default',
                    masterPresentationId: ids.outerPresId,
                    content: { variables: { title: 'Вложенная 1-го уровня' }, canvasItems: [] },
                },
                makeTextSlide(ids.rootSlide2Id, 'Финальный слайд после вложенной', 2),
            ],
            createdAt: now,
            updatedAt: now,
            lastOpened: now,
        };

        const secondPres = {
            id: ids.secondPresId,
            name: 'Проповедь (вторая преза)',
            serviceId: ids.serviceId,
            slides: [makeTextSlide('e2e-second-s0', 'Проповедь слайд 1', 0), makeTextSlide('e2e-second-s1', 'Проповедь слайд 2', 1)],
            createdAt: now,
            updatedAt: now,
            lastOpened: now,
        };

        const hymnPres = {
            id: ids.hymnPresId,
            name: '1. Великий Бог',
            hymnalId: 'e2e-hymnal-ru',
            metadata: { isHymnLibraryItem: true, hymnNumber: 1 },
            slides: [makeTextSlide('e2e-hymn-s0', 'Великий Бог, когда на мир смотрю я', 0)],
            createdAt: now,
            updatedAt: now,
            lastOpened: now,
        };

        const service = {
            id: ids.serviceId,
            name: 'Воскресенье E2E',
            masterPresentationId: ids.masterPresId,
            presentationIds: [ids.masterPresId, ids.secondPresId],
            createdAt: now,
            updatedAt: now,
            lastOpened: now,
        };

        const stores = ['serviceFiles', 'presentationFiles'];
        if (idb.objectStoreNames.contains('translations')) stores.push('translations');
        if (idb.objectStoreNames.contains('books')) stores.push('books');
        if (idb.objectStoreNames.contains('verses')) stores.push('verses');
        if (idb.objectStoreNames.contains('hymnals')) stores.push('hymnals');

        const tx = idb.transaction(stores, 'readwrite');
        tx.objectStore('serviceFiles').put(service);
        const presStore = tx.objectStore('presentationFiles');
        [innerPres, outerPres, masterPres, secondPres, hymnPres].forEach((p) => presStore.put(p));

        if (stores.includes('translations')) {
            tx.objectStore('translations').put({ id: 'RST', name: 'Синодальный перевод', language: 'ru' });
        }
        if (stores.includes('books')) {
            tx.objectStore('books').put({ id: 9001, translationId: 'RST', bookId: 'GEN', name: 'Бытие', chapters: [1] });
        }
        if (stores.includes('verses')) {
            const vStore = tx.objectStore('verses');
            vStore.put({ id: 90001, translationId: 'RST', bookId: 'GEN', chapter: 1, verseNumber: 1, text: 'В начале сотворил Бог небо и землю.' });
            vStore.put({ id: 90002, translationId: 'RST', bookId: 'GEN', chapter: 1, verseNumber: 2, text: 'Земля же была безвидна и пуста.' });
            vStore.put({ id: 90003, translationId: 'RST', bookId: 'GEN', chapter: 1, verseNumber: 3, text: 'И сказал Бог: да будет свет. И стал свет.' });
        }
        if (stores.includes('hymnals')) {
            tx.objectStore('hymnals').put({ id: 'e2e-hymnal-ru', name: 'Гимны Надежды E2E', language: 'ru', enabled: true, hymnCount: 1 });
        }

        await new Promise<void>((resolve, reject) => {
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
        idb.close();
    }, SEEDED_IDS);

    // Reload so Zustand + Dexie hydration picks up the seeded service/presentation cleanly
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#root')).toBeVisible({ timeout: 15_000 });
    // Wait for LoadingScreen splash to settle
    await page.waitForTimeout(800);
    return SEEDED_IDS;
}
