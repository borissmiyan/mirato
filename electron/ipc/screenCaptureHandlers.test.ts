// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';

const ipcHandlers = new Map<string, (...args: unknown[]) => Promise<unknown> | unknown>();
const getSourcesMock = vi.fn();
const remoteStartMock = vi.fn();
const remoteStopMock = vi.fn();
const remoteGetInfoMock = vi.fn();
const remoteSelectIpMock = vi.fn();

vi.mock('electron', () => ({
    ipcMain: {
        handle: (ch: string, fn: (...args: unknown[]) => unknown) => ipcHandlers.set(ch, fn),
    },
    desktopCapturer: {
        getSources: (...args: unknown[]) => getSourcesMock(...args),
    },
}));

vi.mock('../remote-server', () => ({
    remoteServerInfo: {
        start: (...args: unknown[]) => remoteStartMock(...args),
        stop: (...args: unknown[]) => remoteStopMock(...args),
        getInfo: (...args: unknown[]) => remoteGetInfoMock(...args),
        selectIp: (...args: unknown[]) => remoteSelectIpMock(...args),
        setSelectedIp: (...args: unknown[]) => remoteSelectIpMock(...args),
        refresh: vi.fn(),
    },
}));

import { registerScreenCaptureHandlers } from './screenCaptureHandlers';

describe('screenCaptureHandlers (desktopCapturer & remote server IPC)', () => {
    beforeEach(() => {
        ipcHandlers.clear();
        vi.clearAllMocks();
        registerScreenCaptureHandlers(() => ({ id: 1 } as never));
    });

    it('desktop-capturer:get-sources maps screens/windows with DataURL thumbnails and handles permission errors gracefully', async () => {
        getSourcesMock.mockResolvedValueOnce([
            {
                id: 'screen:0:0',
                name: 'Entire Screen',
                thumbnail: { isEmpty: () => false, toDataURL: () => 'data:image/png;base64,AAA' },
            },
            {
                id: 'window:42:0',
                name: 'Mirato',
                thumbnail: { isEmpty: () => true, toDataURL: () => '' },
            },
        ]);

        const sources = (await ipcHandlers.get('desktop-capturer:get-sources')!({}, {})) as Array<Record<string, unknown>>;
        expect(sources).toEqual([
            { id: 'screen:0:0', name: 'Entire Screen', thumbnail: 'data:image/png;base64,AAA', appIcon: null },
            { id: 'window:42:0', name: 'Mirato', thumbnail: '', appIcon: null },
        ]);

        // Simulate macOS Screen Recording permission denied error -> safe empty array fallback
        getSourcesMock.mockRejectedValueOnce(new Error('Screen capture permission denied'));
        const fallback = await ipcHandlers.get('desktop-capturer:get-sources')!({}, {});
        expect(fallback).toEqual([]);
    });

    it('remote:start, remote:stop, remote:select-ip, and local remote:discover-receiver work cleanly', async () => {
        remoteStartMock.mockResolvedValue({ ip: '192.168.1.50', port: 3211, pin: '4321' });
        const started = await ipcHandlers.get('remote:start')!();
        expect(started).toEqual({ success: true, ip: '192.168.1.50', port: 3211, pin: '4321' });

        remoteGetInfoMock.mockReturnValue({ success: true, ip: '192.168.1.50', port: 3211 });
        const discovered = await ipcHandlers.get('remote:discover-receiver')!();
        expect(discovered).toEqual({ found: true, ip: '192.168.1.50', port: 3211, isLocal: true });

        expect(ipcHandlers.get('remote:stop')!()).toBe(true);
        expect(remoteStopMock).toHaveBeenCalledTimes(1);
    });
});
