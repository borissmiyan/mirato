import { test, expect } from './fixtures/strictTest';

test.describe('09. Projector Live Output Render (Anti-Black-Screen Gate)', () => {
    test('renders first parallel Bible slide visibly (opacity === 1, non-zero size) without needing a slide switch', async ({ page }) => {
        // Inject a lightweight Electron IPC bridge so projector.html receives real projector-command events
        await page.addInitScript(() => {
            const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
            const win = window as unknown as {
                electron?: unknown;
                __dispatchProjectorCommand?: (command: string, payload?: unknown) => void;
            };
            win.electron = {
                ipcRenderer: {
                    send: () => {},
                    invoke: async (channel: string) => (channel === 'get-displays' ? [] : true),
                    on: (channel: string, cb: (...args: unknown[]) => void) => {
                        if (!listeners.has(channel)) listeners.set(channel, new Set());
                        listeners.get(channel)!.add(cb);
                        return () => listeners.get(channel)?.delete(cb);
                    },
                },
            };
            win.__dispatchProjectorCommand = (command: string, payload?: unknown) => {
                listeners.get('projector-command')?.forEach((cb) => cb(command, payload));
            };
        });

        await page.goto('/projector.html', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('#root')).toBeVisible({ timeout: 15_000 });
        await page.waitForTimeout(300);

        // Dispatch show-slide directly (WITHOUT a separate set-app-mode command) to verify self-healing mode switch & visible text
        await page.evaluate(() => {
            const win = window as unknown as { __dispatchProjectorCommand?: (cmd: string, payload?: unknown) => void };
            win.__dispatchProjectorCommand?.('show-slide', {
                slide: {
                    id: 'e2e-proj-bible-1',
                    type: 'normal',
                    order: 0,
                    blockId: 'bible',
                    templateId: 'default',
                    content: {
                        variables: {
                            bookId: 'GEN',
                            chapter: 1,
                            verseStart: 5,
                            translationId: 'RST',
                            content: 'И назвал Бог свет днем, а тьму ночью. И был вечер, и было утро: день один.',
                            secondTranslationId: 'KJV',
                            secondVerseText: 'And God called the light Day, and the darkness he called Night.',
                        },
                        canvasItems: [],
                    },
                },
                presentationId: 'e2e-pres-master',
                rootPresentationId: 'e2e-pres-master',
                navigationParentSlideId: null,
            });
        });

        // Both primary and parallel verses MUST be visibly rendered with opacity === 1 (NOT black screen!)
        const ruText = page.getByText('И назвал Бог свет днем', { exact: false }).first();
        const enText = page.getByText('And God called the light Day', { exact: false }).first();
        await expect(ruText).toBeVisible({ timeout: 10_000 });
        await expect(enText).toBeVisible({ timeout: 10_000 });

        const metrics = await ruText.evaluate((el) => {
            let cur: HTMLElement | null = el as HTMLElement;
            let minOpacity = 1;
            while (cur && cur !== document.body) {
                const op = parseFloat(getComputedStyle(cur).opacity || '1');
                if (op < minOpacity) minOpacity = op;
                cur = cur.parentElement;
            }
            const rect = el.getBoundingClientRect();
            return { minOpacity, width: rect.width, height: rect.height };
        });

        expect(metrics.minOpacity).toBeGreaterThanOrEqual(0.99);
        expect(metrics.width).toBeGreaterThan(50);
        expect(metrics.height).toBeGreaterThan(15);
    });
});
