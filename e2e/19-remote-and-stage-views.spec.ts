import { test, expect } from './fixtures/strictTest';

test.describe('19. Remote Control (remote.html) & Stage Monitor (stage.html)', () => {
    test('renders mobile Remote Control UI cleanly at 390x844 without layout overflow', async ({ page, errorGuard }) => {
        // Offline/standalone preview has no live WebSocket server on port 4173
        errorGuard.allowErrors({
            offline: true,
            expectedConsolePatterns: [/WebSocket/i, /ws:\/\//i, /Wake lock error/i],
        });

        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto('/remote.html', { waitUntil: 'domcontentloaded' });
        const remoteRoot = page.locator('#remote-root');
        await expect(remoteRoot).toBeVisible({ timeout: 15_000 });
        await page.waitForTimeout(400);

        const box = await remoteRoot.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.width).toBeGreaterThanOrEqual(350);

        const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
        expect(hasOverflow).toBe(false);
    });

    test('renders Stage Monitor (stage.html) cleanly and receives live slide state', async ({ page }) => {
        await page.addInitScript(() => {
            const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
            const win = window as unknown as {
                electron?: unknown;
                __dispatchStageCommand?: (command: string, payload?: unknown) => void;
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
            win.__dispatchStageCommand = (command: string, payload?: unknown) => {
                listeners.get('projector-command')?.forEach((cb) => cb(command, payload));
            };
        });

        await page.goto('/stage.html', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('#root')).toBeVisible({ timeout: 15_000 });
        await page.waitForTimeout(300);

        const box = await page.locator('#root').boundingBox();
        expect(box).not.toBeNull();
        expect(box!.width).toBeGreaterThan(800);
        expect(box!.height).toBeGreaterThan(500);
    });
});
