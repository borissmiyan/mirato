import { app, BrowserWindow, screen, ipcMain } from 'electron';
import os from 'os';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { buildApplicationMenu } from './appMenu';
import { broadcastAspectRatioForWindows, serializeDisplays } from './displayUtils';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// audit-ignore: Node.js main process environment
const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL'];

const getPreloadPath = (): string => {
    const defaultPath = path.join(__dirname, 'preload.cjs');
    if (fs.existsSync(defaultPath)) return defaultPath;
    if (process.env.DIST_ELECTRON) {
        const envPath = path.join(process.env.DIST_ELECTRON, 'preload.cjs');
        if (fs.existsSync(envPath)) return envPath;
    }
    return defaultPath;
};

export interface ElectronDisplaySettings {
    presenterDisplayId?: number;
    autoDefine?: boolean;
    stageDisplayId?: number;
    [key: string]: unknown;
}

let mainWindow: BrowserWindow | null = null;
let projectorWindow: BrowserWindow | null = null;
let stageWindow: BrowserWindow | null = null;
let lastDisplaySettings: ElectronDisplaySettings | null = null;
let lastStageDisplaySettings: ElectronDisplaySettings | null = null;
let isMainWindowClosing = false;
let isProjectorLoaded = false;
let prewarmTimer: ReturnType<typeof setTimeout> | null = null;

export function getMainWindow(): BrowserWindow | null {
    return mainWindow;
}

export function getProjectorWindow(): BrowserWindow | null {
    return projectorWindow;
}

export function getStageWindow(): BrowserWindow | null {
    return stageWindow;
}

export function createMenu(): void {
    buildApplicationMenu(getMainWindow);
}

function attachNavigationGuards(win: BrowserWindow): void {
    const wc = win.webContents;
    if (!wc) return;
    if (typeof wc.setWindowOpenHandler === 'function') {
        wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    }
    if (typeof wc.on === 'function') {
        wc.on('will-navigate', (event, targetUrl) => {
            const isDevAllowed = Boolean(VITE_DEV_SERVER_URL && targetUrl.startsWith(VITE_DEV_SERVER_URL));
            const isFileAllowed = targetUrl.startsWith('file://');
            if (!isDevAllowed && !isFileAllowed) {
                event.preventDefault();
            }
        });
    }
}

export function createMainWindow(): void {
    mainWindow = new BrowserWindow({
        width: 1280,
        height: 820,
        minWidth: 960,
        minHeight: 640,
        frame: true,
        titleBarStyle: 'default',
        fullscreen: false,
        simpleFullscreen: false,
        resizable: true,
        minimizable: true,
        maximizable: true,
        closable: true,
        fullscreenable: true,
        backgroundColor: '#0c0a09',
        title: 'Mirato',
        webPreferences: {
            preload: getPreloadPath(),
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
            autoplayPolicy: 'no-user-gesture-required'
        },
    });
    attachNavigationGuards(mainWindow);

    mainWindow.once('ready-to-show', () => {
        if (!mainWindow || mainWindow.isDestroyed()) return;
        if (mainWindow.isFullScreen()) mainWindow.setFullScreen(false);
        if (process.platform === 'darwin' && mainWindow.isSimpleFullScreen()) {
            mainWindow.setSimpleFullScreen(false);
        }
    });

    console.log('Main Process: Main Window Created');
    console.log('Main Process: Preload Path:', getPreloadPath());

    if (VITE_DEV_SERVER_URL && process.env.OPEN_DEVTOOLS === 'true') {
        mainWindow.webContents.openDevTools({ mode: 'detach' });
    }

    // Test active push message to Renderer-process + pre-warm hidden projector window for instant 0ms open
    mainWindow.webContents.on('did-finish-load', () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('main-process-message', (new Date).toLocaleString());
        }
        if (prewarmTimer) clearTimeout(prewarmTimer);
        prewarmTimer = setTimeout(() => {
            prewarmTimer = null;
            const hasMultiDisplay = screen.getAllDisplays().length > 1;
            const hasEnoughRam = os.totalmem() >= 8 * 1024 * 1024 * 1024;
            if (
                hasMultiDisplay &&
                hasEnoughRam &&
                !isMainWindowClosing &&
                mainWindow &&
                !mainWindow.isDestroyed() &&
                (!projectorWindow || projectorWindow.isDestroyed())
            ) {
                createProjectorWindow(null, true);
            }
        }, 1200);
    });

    if (VITE_DEV_SERVER_URL) {
        mainWindow.loadURL(VITE_DEV_SERVER_URL);
    } else {
        // audit-ignore: Node.js main process environment
        mainWindow.loadFile(path.join(process.env.DIST || '', 'index.html'));
    }

    mainWindow.on('close', () => {
        isMainWindowClosing = true;
        if (prewarmTimer) {
            clearTimeout(prewarmTimer);
            prewarmTimer = null;
        }
        if (projectorWindow && !projectorWindow.isDestroyed()) {
            projectorWindow.destroy();
            projectorWindow = null;
        }
        if (stageWindow && !stageWindow.isDestroyed()) {
            stageWindow.close();
        }
    });

    mainWindow.on('closed', () => {
        mainWindow = null;
    });
}

export function createProjectorWindow(displaySettings?: ElectronDisplaySettings | null, hiddenPrewarm = false): void {
    if (displaySettings) {
        lastDisplaySettings = displaySettings;
    } else {
        displaySettings = lastDisplaySettings;
    }

    const displays = screen.getAllDisplays();
    const primaryDisplay = screen.getPrimaryDisplay();

    // 1. Determine target display
    let targetDisplay: Electron.Display | undefined;

    if (displaySettings && !displaySettings.autoDefine && displaySettings.presenterDisplayId !== undefined) {
        targetDisplay = displays.find(d => d.id === displaySettings.presenterDisplayId);
    }

    if (!targetDisplay) {
        // Multi-monitor: select an external monitor (display where mainWindow is not located)
        const mainWindowDisplay = mainWindow && !mainWindow.isDestroyed()
            ? screen.getDisplayMatching(mainWindow.getBounds())
            : primaryDisplay;

        targetDisplay = displays.find(d => d.id !== mainWindowDisplay.id);
        if (!targetDisplay) {
            targetDisplay = displays.find(d => d.id !== primaryDisplay.id);
        }
        if (!targetDisplay) {
            targetDisplay = displays.find(d => d.bounds.x !== 0 || d.bounds.y !== 0);
        }
        if (!targetDisplay) {
            targetDisplay = displays[1] || displays[0];
        }
    }

    const isMultiScreen = displays.length > 1;
    const targetRatio = targetDisplay.bounds.width / Math.max(1, targetDisplay.bounds.height);

    // 2. If projector window already exists (warm/hidden or visible): show instantly (< 16ms)
    if (projectorWindow && !projectorWindow.isDestroyed()) {
        if (hiddenPrewarm) return;
        if (process.platform === 'darwin') {
            // On macOS, skipTransformProcessType keeps Mirato visible in the Dock while
            // screen-saver level covers the projector display edge-to-edge above the menu bar.
            projectorWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false, skipTransformProcessType: true });
            projectorWindow.setAlwaysOnTop(true, 'screen-saver');
            projectorWindow.setBounds({
                x: targetDisplay.bounds.x,
                y: targetDisplay.bounds.y,
                width: targetDisplay.bounds.width,
                height: targetDisplay.bounds.height
            });
        } else {
            projectorWindow.setBounds({
                x: targetDisplay.bounds.x,
                y: targetDisplay.bounds.y,
                width: targetDisplay.bounds.width,
                height: targetDisplay.bounds.height
            });
            projectorWindow.setFullScreen(true);
            projectorWindow.setAlwaysOnTop(isMultiScreen);
        }
        projectorWindow.webContents.setBackgroundThrottling?.(false);
        projectorWindow.show();
        if (process.platform === 'darwin') {
            // Re-assert screen-saver level + full display bounds after show() so macOS never clamps below the menu bar
            projectorWindow.setAlwaysOnTop(true, 'screen-saver');
            projectorWindow.setBounds({
                x: targetDisplay.bounds.x,
                y: targetDisplay.bounds.y,
                width: targetDisplay.bounds.width,
                height: targetDisplay.bounds.height
            });
        }
        projectorWindow.focus();
        if (isProjectorLoaded && mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('projector-ready', { ratio: targetRatio, isResize: false });
        }
        return;
    }

    isProjectorLoaded = false;
    projectorWindow = new BrowserWindow({
        x: targetDisplay.bounds.x,
        y: targetDisplay.bounds.y,
        width: targetDisplay.bounds.width,
        height: targetDisplay.bounds.height,
        show: !hiddenPrewarm,
        fullscreen: !hiddenPrewarm && process.platform !== 'darwin',
        simpleFullscreen: false,
        autoHideMenuBar: true,
        frame: false,
        roundedCorners: false,
        hasShadow: false,
        resizable: false,
        movable: false,
        minimizable: false,
        maximizable: false,
        enableLargerThanScreen: true,
        alwaysOnTop: !hiddenPrewarm && (process.platform === 'darwin' || isMultiScreen),
        backgroundColor: '#000000',
        title: 'Mirato — Live Output',
        webPreferences: {
            preload: getPreloadPath(),
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
            backgroundThrottling: hiddenPrewarm,
            autoplayPolicy: 'no-user-gesture-required'
        },
    });
    attachNavigationGuards(projectorWindow);

    if (!hiddenPrewarm) {
        if (process.platform === 'darwin') {
            projectorWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false, skipTransformProcessType: true });
            projectorWindow.setAlwaysOnTop(true, 'screen-saver');
        }
        projectorWindow.setBounds({
            x: targetDisplay.bounds.x,
            y: targetDisplay.bounds.y,
            width: targetDisplay.bounds.width,
            height: targetDisplay.bounds.height
        });
    }

    console.log('Main Process: Projector Window Created on display', targetDisplay.id, targetDisplay.bounds, { isMultiScreen, hiddenPrewarm });

    if (VITE_DEV_SERVER_URL) {
        const baseUrl = VITE_DEV_SERVER_URL.replace(/\/+$/, '');
        projectorWindow.loadURL(`${baseUrl}/projector.html`);
    } else {
        // audit-ignore: Node.js main process environment
        projectorWindow.loadFile(path.join(process.env.DIST || '', 'projector.html'));
    }

    // Reliably notify main window when projector page is loaded (only if actually visible, not during silent prewarm)
    projectorWindow.webContents.on('did-finish-load', () => {
        isProjectorLoaded = true;
        if (projectorWindow && !projectorWindow.isDestroyed() && projectorWindow.isVisible() && mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('projector-ready', { ratio: targetRatio, isResize: false });
        }
    });

    // Keep projector warm/hidden when closed so subsequent opens are instant (0ms)
    projectorWindow.on('close', (e) => {
        if (!isMainWindowClosing && projectorWindow && !projectorWindow.isDestroyed()) {
            e.preventDefault();
            hideProjectorWindow();
        }
    });

    projectorWindow.on('closed', () => {
        projectorWindow = null;
        isProjectorLoaded = false;
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('projector-closed');
        }
    });
}

function hideProjectorWindow(): void {
    if (!projectorWindow || projectorWindow.isDestroyed()) return;
    projectorWindow.webContents.send('projector-command', 'clear');
    if (process.platform === 'darwin') {
        if (projectorWindow.isSimpleFullScreen()) projectorWindow.setSimpleFullScreen(false);
    } else if (projectorWindow.isFullScreen()) {
        projectorWindow.setFullScreen(false);
    }
    projectorWindow.setAlwaysOnTop(false);
    projectorWindow.hide();
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('projector-closed');
    }
}

export function createStageWindow(displaySettings?: ElectronDisplaySettings | null): void {
    if (displaySettings) {
        lastStageDisplaySettings = displaySettings;
    } else {
        displaySettings = lastStageDisplaySettings;
    }

    const displays = screen.getAllDisplays();
    let display: Electron.Display | undefined;

    if (displaySettings && displaySettings.stageDisplayId !== undefined) {
        display = displays.find(d => d.id === displaySettings.stageDisplayId);
    }

    // Safety guard: Do NOT open stage window if no specific stage display is configured,
    // or if the requested stage display is disconnected. This prevents covering the operator's workspace.
    if (!display) {
        console.log('Main Process: Stage window creation skipped — stage display is not assigned or disconnected.');
        return;
    }

    if (stageWindow && !stageWindow.isDestroyed()) {
        stageWindow.setBounds({
            x: display.bounds.x,
            y: display.bounds.y,
            width: display.bounds.width,
            height: display.bounds.height
        });
        if (process.platform === 'darwin') {
            stageWindow.setSimpleFullScreen(true);
        } else {
            stageWindow.setFullScreen(true);
        }
        stageWindow.setAlwaysOnTop(true, 'screen-saver');
        stageWindow.show();
        stageWindow.focus();
        return;
    }

    stageWindow = new BrowserWindow({
        x: display.bounds.x,
        y: display.bounds.y,
        width: display.bounds.width,
        height: display.bounds.height,
        fullscreen: process.platform !== 'darwin',
        simpleFullscreen: process.platform === 'darwin',
        autoHideMenuBar: true,
        frame: false,
        roundedCorners: false,
        hasShadow: false,
        alwaysOnTop: true,
        enableLargerThanScreen: true,
        backgroundColor: '#000000',
        webPreferences: {
            preload: getPreloadPath(),
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
            autoplayPolicy: 'no-user-gesture-required'
        },
    });
    attachNavigationGuards(stageWindow);

    stageWindow.setBounds({
        x: display.bounds.x,
        y: display.bounds.y,
        width: display.bounds.width,
        height: display.bounds.height
    });

    if (process.platform === 'darwin') {
        stageWindow.setSimpleFullScreen(true);
    } else {
        stageWindow.setFullScreen(true);
    }
    stageWindow.setAlwaysOnTop(true, 'screen-saver');

    console.log('Main Process: Stage Window Created on display', display.id, display.bounds);

    if (VITE_DEV_SERVER_URL) {
        const baseUrl = VITE_DEV_SERVER_URL.replace(/\/+$/, '');
        stageWindow.loadURL(`${baseUrl}/stage.html`);
    } else {
        // audit-ignore: Node.js main process environment
        stageWindow.loadFile(path.join(process.env.DIST || '', 'stage.html'));
    }

    stageWindow.on('closed', () => {
        stageWindow = null;
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('stage-closed');
        }
    });
}

export function broadcastAspectRatio() {
    broadcastAspectRatioForWindows(mainWindow, projectorWindow);
}

export function setupWindowIpc(): void {
    app.on('before-quit', () => {
        isMainWindowClosing = true;
        if (prewarmTimer) {
            clearTimeout(prewarmTimer);
            prewarmTimer = null;
        }
        if (projectorWindow && !projectorWindow.isDestroyed()) {
            projectorWindow.destroy();
            projectorWindow = null;
        }
    });

    ipcMain.handle('open-projector', (_event, displaySettings) => {
        createProjectorWindow(displaySettings);
        return true;
    });

    ipcMain.handle('open-stage', (_event, displaySettings) => {
        createStageWindow(displaySettings);
        return true;
    });

    ipcMain.handle('get-displays', () => serializeDisplays());

    ipcMain.on('projector-command', (event, command, payload) => {
        const windows = BrowserWindow.getAllWindows();
        windows.forEach(win => {
            if (!win || win.isDestroyed() || win.webContents === event.sender) return;
            const isHiddenProjector =
                win === projectorWindow &&
                command !== 'clear' &&
                typeof win.isVisible === 'function' &&
                !win.isVisible();
            if (isHiddenProjector) return;
            win.webContents.send('projector-command', command, payload);
        });
    });

    ipcMain.on('projector-ready', (_event, payload) => {
        if (projectorWindow && !projectorWindow.isDestroyed() && projectorWindow.isVisible() && mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('projector-ready', payload);
        }
    });

    ipcMain.on('projector:render-error', (_event, payload) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('projector:render-error', payload);
        }
    });

    ipcMain.on('relay-keydown', (_event, payload) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('relay-keydown', payload);
        }
    });

    ipcMain.on('navigate-verse', (_event, direction) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('navigate-verse', direction);
        }
    });

    ipcMain.handle('close-projector', () => {
        hideProjectorWindow();
        return true;
    });

    ipcMain.handle('projector:toggle-fullscreen', () => {
        if (!projectorWindow || projectorWindow.isDestroyed()) return false;
        const isFS = projectorWindow.isFullScreen();
        projectorWindow.setFullScreen(!isFS);
        return !isFS;
    });

    ipcMain.handle('close-stage', () => {
        if (stageWindow && !stageWindow.isDestroyed()) {
            stageWindow.close();
            stageWindow = null;
        }
        return true;
    });

    const handleDisplayChange = () => {
        broadcastAspectRatio();
        if (projectorWindow && !projectorWindow.isDestroyed() && projectorWindow.isVisible()) {
            console.log('Main Process: Display changed, updating projector window...');
            createProjectorWindow();
        }
        if (stageWindow && !stageWindow.isDestroyed()) {
            console.log('Main Process: Display changed, updating stage window...');
            createStageWindow();
        }
    };

    screen.on('display-added', handleDisplayChange);
    screen.on('display-removed', handleDisplayChange);
    screen.on('display-metrics-changed', handleDisplayChange);
}

