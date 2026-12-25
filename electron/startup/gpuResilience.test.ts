import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    appendStartupLog,
    buildSafeModeRelaunchArgs,
    clearGpuBootPending,
    clearGpuSafeModeMarker,
    configureGpuAcceleration,
    getGpuBootPendingPath,
    getGpuSafeModePath,
    getStartupLogPath,
    hasGpuBootPending,
    markGpuBootPending,
    purgeCorruptedChromiumCaches,
    readGpuSafeModeMarker,
    writeGpuSafeModeMarker,
    type GpuAppLike,
} from './gpuResilience';

function createMockApp(userDataDir: string): GpuAppLike & {
    switches: string[];
    hwDisabled: boolean;
} {
    const switches: string[] = [];
    const mock = {
        switches,
        hwDisabled: false,
        getPath: vi.fn(() => userDataDir),
        getVersion: vi.fn(() => '2.4.7'),
        disableHardwareAcceleration: vi.fn(() => {
            mock.hwDisabled = true;
        }),
        commandLine: {
            appendSwitch: vi.fn((sw: string) => {
                switches.push(sw);
            }),
        },
    };
    return mock;
}

describe('gpuResilience (AMD/Intel/NVIDIA Windows GPU safety & startup.log)', () => {
    let tempDir: string;

    beforeEach(() => {
        tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mirato-gpu-test-'));
    });

    afterEach(() => {
        fs.rmSync(tempDir, { recursive: true, force: true });
    });

    it('uses clean Chromium GPU defaults on Windows (no ignore-gpu-blocklist or forced flags)', () => {
        const appMock = createMockApp(tempDir);
        const res = configureGpuAcceleration(appMock, 'win32', ['Mirato.exe']);

        expect(res.safeMode).toBe(false);
        expect(appMock.hwDisabled).toBe(false);
        expect(appMock.switches).toEqual([]);
        expect(fs.existsSync(getStartupLogPath(tempDir))).toBe(true);
    });

    it('auto-switches to software rendering and purges disposable Chromium caches while preserving user data', () => {
        fs.mkdirSync(path.join(tempDir, 'GPUCache'), { recursive: true });
        fs.mkdirSync(path.join(tempDir, 'WidevineCdm'), { recursive: true });
        fs.mkdirSync(path.join(tempDir, 'IndexedDB'), { recursive: true });
        fs.mkdirSync(path.join(tempDir, 'backups'), { recursive: true });
        fs.writeFileSync(path.join(tempDir, 'IndexedDB', 'keep.txt'), 'user-presentations');
        fs.writeFileSync(path.join(tempDir, 'backups', 'mirato-backup-1.json'), '{}');

        markGpuBootPending(tempDir, '2.4.6');
        expect(hasGpuBootPending(tempDir)).toBe(true);

        const appMock = createMockApp(tempDir);
        const res = configureGpuAcceleration(appMock, 'win32', ['Mirato.exe']);

        expect(res.safeMode).toBe(true);
        expect(res.reason).toBe('native-startup-crash');
        expect(appMock.hwDisabled).toBe(true);
        expect(appMock.switches).toContain('disable-direct-composition');
        expect(appMock.switches).toContain('disable-gpu-compositing');
        expect(fs.existsSync(getGpuBootPendingPath(tempDir))).toBe(false);
        expect(readGpuSafeModeMarker(tempDir)?.reason).toBe('native-startup-crash');

        // Disposable caches removed
        expect(fs.existsSync(path.join(tempDir, 'GPUCache'))).toBe(false);
        expect(fs.existsSync(path.join(tempDir, 'WidevineCdm'))).toBe(false);
        // User data strictly preserved
        expect(fs.existsSync(path.join(tempDir, 'IndexedDB', 'keep.txt'))).toBe(true);
        expect(fs.existsSync(path.join(tempDir, 'backups', 'mirato-backup-1.json'))).toBe(true);

        clearGpuBootPending(tempDir);
        expect(purgeCorruptedChromiumCaches(tempDir)).toEqual([]);
    });

    it('keeps Metal GPU rasterization flags on macOS', () => {
        const appMock = createMockApp(tempDir);
        const res = configureGpuAcceleration(appMock, 'darwin', ['Mirato']);

        expect(res.safeMode).toBe(false);
        expect(appMock.switches).toContain('enable-accelerated-video-decode');
        expect(appMock.switches).toContain('enable-gpu-rasterization');
        expect(appMock.switches).toContain('ignore-gpu-blocklist');
    });

    it('disables hardware acceleration immediately when --disable-gpu CLI flag is passed', () => {
        const appMock = createMockApp(tempDir);
        const res = configureGpuAcceleration(appMock, 'win32', ['Mirato.exe', '--disable-gpu']);

        expect(res.safeMode).toBe(true);
        expect(res.reason).toBe('cli-flag');
        expect(appMock.hwDisabled).toBe(true);
        expect(appMock.switches).toEqual(['disable-direct-composition', 'disable-gpu-compositing']);
    });

    it('activates software safe mode when gpu-safe-mode.json marker exists from a previous crash', () => {
        writeGpuSafeModeMarker(tempDir, {
            enabledAt: '2026-12-25T15:00:00.000Z',
            reason: 'gpu-crashed',
            exitCode: -1073741819,
            appVersion: '2.4.7',
        });

        const appMock = createMockApp(tempDir);
        const res = configureGpuAcceleration(appMock, 'win32', ['Mirato.exe']);

        expect(res.safeMode).toBe(true);
        expect(res.reason).toContain('gpu-crashed');
        expect(appMock.hwDisabled).toBe(true);
        expect(appMock.switches).toEqual(['disable-direct-composition', 'disable-gpu-compositing']);
    });

    it('clears persisted safe-mode marker when --reset-gpu-safe-mode is passed', () => {
        writeGpuSafeModeMarker(tempDir, {
            enabledAt: '2026-12-25T15:00:00.000Z',
            reason: 'gpu-crashed',
        });
        expect(readGpuSafeModeMarker(tempDir)).not.toBeNull();

        const appMock = createMockApp(tempDir);
        const res = configureGpuAcceleration(appMock, 'win32', ['Mirato.exe', '--reset-gpu-safe-mode']);

        expect(res.safeMode).toBe(false);
        expect(fs.existsSync(getGpuSafeModePath(tempDir))).toBe(false);
    });

    it('writes timestamped startup log entries and builds deduplicated relaunch args', () => {
        appendStartupLog(tempDir, '[Test] Boot step 1');
        clearGpuSafeModeMarker(tempDir);
        const logContent = fs.readFileSync(getStartupLogPath(tempDir), 'utf8');
        expect(logContent).toContain('[Test] Boot step 1');

        const args = buildSafeModeRelaunchArgs(['Mirato.exe', '--foo', '--disable-gpu', '--reset-gpu-safe-mode']);
        expect(args).toEqual(['--foo', '--disable-gpu']);
    });
});
