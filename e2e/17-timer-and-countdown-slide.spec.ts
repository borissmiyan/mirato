import { test, expect } from './fixtures/strictTest';

test.describe('17. Timer & Countdown Slide Output', () => {
    test('renders a countdown timer slide cleanly on projector.html with visible digits', async ({ page }) => {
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
        await page.waitForTimeout(250);

        await page.evaluate(() => {
            const win = window as unknown as { __dispatchProjectorCommand?: (cmd: string, payload?: unknown) => void };
            win.__dispatchProjectorCommand?.('show-slide', {
                slide: {
                    id: 'e2e-timer-slide-1',
                    type: 'normal',
                    order: 0,
                    blockId: 'timer',
                    templateId: 'default',
                    content: { variables: {}, canvasItems: [] },
                    timerSettings: {
                        duration: 300,
                        style: 'minimal_ring',
                        endAction: 'none',
                        prefix: 'До начала служения',
                        subtitle: 'Добро пожаловать',
                    },
                },
                presentationId: 'e2e-pres-master',
                rootPresentationId: 'e2e-pres-master',
                navigationParentSlideId: null,
            });
        });

        // Countdown display (5:00 / 05:00 / 04:59) and prefix must be visible on projector
        await expect(page.getByText('До начала служения').first()).toBeVisible({ timeout: 10_000 });
        await expect(page.locator('text=/0?[45]:[0-5]\\d/').first()).toBeVisible({ timeout: 10_000 });
    });
});
