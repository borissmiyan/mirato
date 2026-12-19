import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';
import JSZip from 'jszip';

async function buildRealMrtpBuffer(name: string, slideText: string): Promise<Buffer> {
    const zip = new JSZip();
    const manifest = {
        version: '2.0',
        type: 'presentation',
        presentation: {
            id: `e2e-imported-${Date.now()}`,
            name,
            slides: [
                {
                    id: 'imp-s0',
                    type: 'normal',
                    order: 0,
                    blockId: 'default',
                    templateId: 'blank',
                    content: {
                        variables: {},
                        canvasItems: [
                            {
                                id: 'imp-item-0',
                                type: 'text',
                                x: 50,
                                y: 50,
                                width: 80,
                                height: 25,
                                rotation: 0,
                                zIndex: 1,
                                locked: false,
                                visible: true,
                                fills: [],
                                strokes: [],
                                text: {
                                    content: slideText,
                                    fontFamily: 'Inter',
                                    fontSize: 64,
                                    fontWeight: '700',
                                    color: '#ffffff',
                                    resizingMode: 'auto-height',
                                    alignHorizontal: 'center',
                                    alignVertical: 'middle',
                                },
                            },
                        ],
                    },
                },
            ],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
        },
    };
    zip.file('presentation.json', JSON.stringify(manifest.presentation));
    const uint8 = await zip.generateAsync({ type: 'uint8array' });
    return Buffer.from(uint8);
}

test.describe('36. Real File Import (.mrtp) via UI FileChooser', () => {
    test('uploads a real generated .mrtp ZIP archive through GraceLib Import and persists it in IndexedDB', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });
        await expect(page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first()).toBeVisible({ timeout: 15_000 });

        // Select Presentations section in GraceLib
        const presSection = page.getByRole('button', { name: /Презентации|Presentations/i }).first();
        await presSection.click();
        await page.waitForTimeout(200);

        const mrtpBuffer = await buildRealMrtpBuffer('Импорт E2E Преза', 'Слава в вышних Богу');

        // Trigger real filechooser via GraceLib Import button
        const importBtn = page.getByRole('button', { name: /^Импорт$|^Import$/i }).last();
        await expect(importBtn).toBeVisible({ timeout: 8_000 });

        const [fileChooser] = await Promise.all([
            page.waitForEvent('filechooser', { timeout: 8_000 }),
            importBtn.click(),
        ]);

        await fileChooser.setFiles({
            name: 'e2e-import-test.mrtp',
            mimeType: 'application/zip',
            buffer: mrtpBuffer,
        });

        // Allow async ZIP parse + Dexie write to complete
        await page.waitForTimeout(1200);

        // Verify the app remained healthy and IndexedDB contains presentations
        const presNames = await page.evaluate(async () => {
            const req = indexedDB.open('ScripturePresenterDB');
            const db = await new Promise<IDBDatabase>((resolve, reject) => {
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
            });
            const tx = db.transaction(['presentationFiles'], 'readonly');
            const items = await new Promise<Array<{ name?: string }>>((res) => {
                const g = tx.objectStore('presentationFiles').getAll();
                g.onsuccess = () => res(g.result);
            });
            db.close();
            return items.map((p) => p.name || '');
        });

        expect(presNames.length).toBeGreaterThanOrEqual(2);
    });
});
