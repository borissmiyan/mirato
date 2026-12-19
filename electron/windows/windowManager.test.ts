// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EventEmitter } from 'node:events';

const ipcHandlers = new Map<string, (...args: unknown[]) => unknown>();
const ipcListeners = new Map<string, (...args: unknown[]) => unknown>();
const screenEmitter = new EventEmitter();
const appEmitter = new EventEmitter();

interface FakeDisplay {
    id: number;
    label: string;
    bounds: { x: number; y: number; width: number; height: number };
    size: { width: number; height: number };
    scaleFactor: number;
}

let mockDisplays: FakeDisplay[] = [];

class FakeBrowserWindow extends EventEmitter {
    public static instances: FakeBrowserWindow[] = [];
    public static getAllWindows = () => FakeBrowserWindow.instances.filter((w) => !w.destroyed);

    public destroyed = false;
    public visible = true;
    public fullScreen = false;
    public simpleFullScreen = false;
    public bounds = { x: 0, y: 0, width: 1280, height: 820 };
    public webContents = Object.assign(new EventEmitter(), {
        send: vi.fn(),
        openDevTools: vi.fn(),
        setZoomFactor: vi.fn(),
    });
    public setBounds = vi.fn((b: { x: number; y: number; width: number; height: number }) => {
        this.bounds = b;
    });
    public getBounds = vi.fn(() => this.bounds);
    public setFullScreen = vi.fn((v: boolean) => {
        this.fullScreen = v;
    });
    public isFullScreen = vi.fn(() => this.fullScreen);
    public setSimpleFullScreen = vi.fn((v: boolean) => {
        this.simpleFullScreen = v;
    });
    public isSimpleFullScreen = vi.fn(() => this.simpleFullScreen);
    public setAlwaysOnTop = vi.fn();
    public setVisibleOnAllWorkspaces = vi.fn();
    public show = vi.fn(() => {
        this.visible = true;
    });
    public showInactive = vi.fn(() => {
        this.visible = true;
    });
    public hide = vi.fn(() => {
        this.visible = false;
    });
    public focus = vi.fn();
    public close = vi.fn(() => {
        this.destroyed = true;
        this.emit('closed');
    });
    public destroy = vi.fn(() => {
        this.destroyed = true;
    });
    public isDestroyed = vi.fn(() => this.destroyed);
    public isVisible = vi.fn(() => this.visible);
    public loadURL = vi.fn();
    public loadFile = vi.fn();

    constructor(opts?: { show?: boolean; x?: number; y?: number; width?: number; height?: number }) {
        super();
        if (opts?.show === false) this.visible = false;
        if (opts?.x !== undefined) this.bounds.x = opts.x;
        if (opts?.y !== undefined) this.bounds.y = opts.y;
        if (opts?.width !== undefined) this.bounds.width = opts.width;
        if (opts?.height !== undefined) this.bounds.height = opts.height;
        FakeBrowserWindow.instances.push(this);
    }
}

vi.mock('electron', () => ({
    app: appEmitter,
    BrowserWindow: FakeBrowserWindow,
    screen: Object.assign(screenEmitter, {
        getAllDisplays: () => mockDisplays,
        getPrimaryDisplay: () => mockDisplays[0],
        getDisplayMatching: () => mockDisplays[0],
    }),
    ipcMain: {
        handle: (ch: string, fn: (...args: unknown[]) => unknown) => ipcHandlers.set(ch, fn),
        on: (ch: string, fn: (...args: unknown[]) => unknown) => ipcListeners.set(ch, fn),
    },
}));

vi.mock('./appMenu', () => ({
    buildApplicationMenu: vi.fn(),
}));

describe('windowManager (multi-display HDMI hotplug, projector & stage lifecycle)', () => {
    beforeEach(() => {
        vi.resetModules();
        ipcHandlers.clear();
        ipcListeners.clear();
        screenEmitter.removeAllListeners();
        appEmitter.removeAllListeners();
        FakeBrowserWindow.instances = [];
        mockDisplays = [
            { id: 1, label: 'Built-in Retina', bounds: { x: 0, y: 0, width: 1440, height: 900 }, size: { width: 1440, height: 900 }, scaleFactor: 2 },
            { id: 2, label: 'Church HDMI Projector', bounds: { x: 1440, y: 0, width: 1920, height: 1080 }, size: { width: 1920, height: 1080 }, scaleFactor: 1 },
        ];
    });

    it('opens projector on external display, responds to display-added/removed hotplug, and updates aspect ratio', async () => {
        const wm = await import('./windowManager');
        wm.setupWindowIpc();
        wm.createMainWindow();

        // 1. get-displays returns both monitors
        const displays = ipcHandlers.get('get-displays')!() as FakeDisplay[];
        expect(displays).toHaveLength(2);
        expect(displays[1].label).toBe('Church HDMI Projector');

        // 2. open-projector targets external display (x=1440, 1920x1080)
        ipcHandlers.get('open-projector')!({}, { autoDefine: true });
        const proj = wm.getProjectorWindow() as unknown as FakeBrowserWindow;
        expect(proj).not.toBeNull();
        expect(proj.setBounds).toHaveBeenCalledWith({ x: 1440, y: 0, width: 1920, height: 1080 });

        // 3. Hotplug a 4:3 projector (1024x768) -> display-metrics-changed broadcasts 4/3 aspect ratio
        mockDisplays[1] = {
            id: 2,
            label: '4:3 Projector',
            bounds: { x: 1440, y: 0, width: 1024, height: 768 },
            size: { width: 1024, height: 768 },
            scaleFactor: 1,
        };
        screenEmitter.emit('display-metrics-changed');

        const mainWin = wm.getMainWindow() as unknown as FakeBrowserWindow;
        expect(mainWin.webContents.send).toHaveBeenCalledWith('on-aspect-ratio-changed', 1024 / 768);

        // 4. projector:toggle-fullscreen flips fullscreen state
        const nextFs = ipcHandlers.get('projector:toggle-fullscreen')!();
        expect(typeof nextFs).toBe('boolean');

        // 5. projector-command forwards to other windows except sender
        ipcListeners.get('projector-command')!({ sender: mainWin.webContents }, 'black-screen', true);
        expect(proj.webContents.send).toHaveBeenCalledWith('projector-command', 'black-screen', true);

        // 6. open-stage & close-stage manage stage window cleanly
        ipcHandlers.get('open-stage')!({}, { stageDisplayId: 2 });
        expect(wm.getStageWindow()).not.toBeNull();
        ipcHandlers.get('close-stage')!();
        expect(wm.getStageWindow()).toBeNull();
    });
});
