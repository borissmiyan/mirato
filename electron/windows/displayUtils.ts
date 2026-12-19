import { BrowserWindow, screen } from 'electron';

export function broadcastAspectRatioForWindows(
    mainWindow: BrowserWindow | null,
    projectorWindow: BrowserWindow | null,
): void {
    const displays = screen.getAllDisplays();
    const primaryDisplay = screen.getPrimaryDisplay();
    const mainWindowDisplay = mainWindow && !mainWindow.isDestroyed()
        ? screen.getDisplayMatching(mainWindow.getBounds())
        : primaryDisplay;
    const external =
        displays.find((d) => d.id !== mainWindowDisplay.id) ||
        displays.find((d) => d.bounds.x !== 0 || d.bounds.y !== 0);
    const target = external || displays[0];

    if (target) {
        const ratio = target.bounds.width / target.bounds.height;
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('on-aspect-ratio-changed', ratio);
        }
        if (projectorWindow && !projectorWindow.isDestroyed()) {
            projectorWindow.webContents.send('on-aspect-ratio-changed', ratio);
        }
    }
}

export function serializeDisplays() {
    return screen.getAllDisplays().map((d) => ({
        id: d.id,
        label: d.label,
        bounds: d.bounds,
        size: d.size,
        scaleFactor: d.scaleFactor,
    }));
}
