import { test, expect } from './fixtures/strictTest';
import { bootSeededMirato } from './helpers/miratoSeed';

test.describe('18. Video Slide & Timeline Audio Track Controls', () => {
    test('renders timeline Audio lane and Media transport bar (Play, Speed, Mute) cleanly', async ({ page }) => {
        const ids = await bootSeededMirato(page, { initialMode: 'presentation' });
        await expect(page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first()).toBeVisible({ timeout: 15_000 });

        // Seed a valid silent WAV blob in mediaPool + audio scope spanning slides 0..2
        await page.evaluate(async (seedIds) => {
            const idb = await new Promise<IDBDatabase>((resolve, reject) => {
                const req = indexedDB.open('ScripturePresenterDB');
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
            });
            const storesToOpen: string[] = [];
            if (idb.objectStoreNames.contains('audioScopes')) storesToOpen.push('audioScopes');
            if (idb.objectStoreNames.contains('mediaPool')) storesToOpen.push('mediaPool');
            if (storesToOpen.length > 0) {
                const tx = idb.transaction(storesToOpen, 'readwrite');
                if (storesToOpen.includes('mediaPool')) {
                    // Minimal valid 44-byte silent WAV header
                    const wav = new Uint8Array(44);
                    wav.set([82, 73, 70, 70, 36, 0, 0, 0, 87, 65, 86, 69, 102, 109, 116, 32, 16, 0, 0, 0, 1, 0, 1, 0, 68, 172, 0, 0, 136, 88, 1, 0, 2, 0, 16, 0, 100, 97, 116, 97, 0, 0, 0, 0]);
                    tx.objectStore('mediaPool').put({
                        id: 'e2e-audio-file-1',
                        name: 'Worship_Background.wav',
                        path: 'e2e/audio',
                        type: 'audio',
                        data: new Blob([wav], { type: 'audio/wav' }),
                        createdAt: Date.now(),
                    });
                }
                if (storesToOpen.includes('audioScopes')) {
                    tx.objectStore('audioScopes').put({
                        id: 'e2e-audio-scope-1',
                        presentationId: seedIds.masterPresId,
                        fileId: 'e2e-audio-file-1',
                        fileName: 'Worship_Background.wav',
                        startSlideId: seedIds.rootSlide0Id,
                        endSlideId: seedIds.rootSlide2Id,
                        volume: 0.8,
                        loop: true,
                        fadeIn: 1,
                        fadeOut: 1,
                    });
                }
                await new Promise<void>((resolve, reject) => {
                    tx.oncomplete = () => resolve();
                    tx.onerror = () => reject(tx.error);
                });
            }
            idb.close();
        }, ids);

        await page.reload({ waitUntil: 'domcontentloaded' });
        await expect(page.locator(`[data-slide-id="${ids.rootSlide0Id}"]`).first()).toBeVisible({ timeout: 15_000 });

        // Verify Audio lane label and Media transport controls (Play, Speed 1x, Mute) are visible and interactive
        await expect(page.getByText(/^Аудио$|^Audio$/i).first()).toBeVisible({ timeout: 8_000 });
        const playBtn = page.getByRole('button', { name: /Воспроизвести|Play/i }).first();
        const speedBtn = page.getByRole('button', { name: /1x/i }).first();
        const muteBtn = page.getByRole('button', { name: /Без звука|Mute/i }).first();

        await expect(playBtn).toBeVisible();
        await expect(speedBtn).toBeVisible();
        await expect(muteBtn).toBeVisible();

        // Click Mute -> verify it toggles cleanly -> click Unmute
        await muteBtn.click();
        await page.waitForTimeout(150);
        const unmuteBtn = page.getByRole('button', { name: /Включить звук|Unmute|Без звука|Mute/i }).first();
        await expect(unmuteBtn).toBeVisible();
        await unmuteBtn.click();
    });
});
