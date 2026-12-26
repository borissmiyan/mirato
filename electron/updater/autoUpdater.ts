import { app } from 'electron';

/**
 * Initializes Electron auto-updater safely in packaged production builds.
 * Uses dynamic CJS-compatible import for ESM main process safety and attaches
 * an explicit EventEmitter error handler so missing publish config never crashes the app.
 */
export async function initAutoUpdater(): Promise<void> {
    if (!app.isPackaged) return;

    try {
        const mod = (await import('electron-updater')) as {
            autoUpdater?: {
                autoDownload: boolean;
                on: (event: string, listener: (...args: unknown[]) => void) => void;
                checkForUpdatesAndNotify: () => Promise<unknown>;
            };
            default?: {
                autoUpdater?: {
                    autoDownload: boolean;
                    on: (event: string, listener: (...args: unknown[]) => void) => void;
                    checkForUpdatesAndNotify: () => Promise<unknown>;
                };
            };
        };
        const autoUpdater = mod.autoUpdater ?? mod.default?.autoUpdater;
        if (!autoUpdater) return;

        autoUpdater.autoDownload = false;
        autoUpdater.on('error', (err: unknown) => {
            console.warn('[AutoUpdater] Non-fatal update check error:', err);
        });
        await autoUpdater.checkForUpdatesAndNotify().catch((err: unknown) => {
            console.warn('[AutoUpdater] Failed to check for updates:', err);
        });
    } catch (err) {
        console.warn('[AutoUpdater] Initialization skipped:', err);
    }
}
