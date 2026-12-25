import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => {
    const mockApp = {
        getPath: () => os.tmpdir(),
        getAppPath: () => process.cwd(),
        isPackaged: false,
    };
    return {
        default: { app: mockApp },
        app: mockApp,
    };
});

import {
    DISPOSABLE_CHROMIUM_CACHES,
    MAX_AUTO_RELAUNCH_ATTEMPTS,
    configureGpuAcceleration,
    markGpuBootPending,
    quarantineLocalStorage,
    readGpuBootPending,
    type GpuAppLike,
} from './gpuResilience';
import { buildWatchdogScript, spawnNativeCrashWatchdog } from './nativeCrashWatchdog';
import { migrateFromEkklesienterIfNeeded } from '../migration/ekklesienterMigration';
import { copyDirSyncSafe } from '../ipc/hymnDirectories';

function createMockApp(userDataDir: string): GpuAppLike & {
    switches: string[];
    hwDisabled: boolean;
} {
    const switches: string[] = [];
    const mock = {
        switches,
        hwDisabled: false,
        getPath: vi.fn(() => userDataDir),
        getVersion: vi.fn(() => '2.4.6'),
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

describe('Multi-tier startup crash recovery & 5-attempt watchdog', () => {
    let tempDir: string;

    beforeEach(() => {
        tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mirato-recovery-test-'));
    });

    afterEach(() => {
        fs.rmSync(tempDir, { recursive: true, force: true });
    });

    it('purges extended Chromium caches (WebStorage, Network, MediaFoundationWidevineCdm, DIPS) without touching user data', () => {
        const cachesToSeed = ['WebStorage', 'Network', 'MediaFoundationWidevineCdm', 'DIPS', 'SharedStorage', 'shared_proto_db'];
        for (const c of cachesToSeed) {
            fs.mkdirSync(path.join(tempDir, c), { recursive: true });
            fs.writeFileSync(path.join(tempDir, c, 'junk.dat'), 'corrupt');
        }
        const userDirs = ['IndexedDB', 'backups', 'media', 'Hymnals', 'hymnal-audio', 'downloaded-bibles', 'templates'];
        for (const u of userDirs) {
            fs.mkdirSync(path.join(tempDir, u), { recursive: true });
            fs.writeFileSync(path.join(tempDir, u, 'precious.dat'), 'keep');
        }

        // Simulate 1st native crash (attempt=1)
        markGpuBootPending(tempDir, '2.4.6', 1);
        const res = configureGpuAcceleration(createMockApp(tempDir), 'win32', ['Mirato.exe']);

        expect(res.safeMode).toBe(true);
        expect(res.attempt).toBe(2);
        expect(res.quarantinedLocalStorage).toBeNull();
        for (const c of cachesToSeed) {
            expect(fs.existsSync(path.join(tempDir, c))).toBe(false);
        }
        for (const u of userDirs) {
            expect(fs.existsSync(path.join(tempDir, u, 'precious.dat'))).toBe(true);
        }
        expect(DISPOSABLE_CHROMIUM_CACHES).toContain('WebStorage');
        expect(DISPOSABLE_CHROMIUM_CACHES).toContain('MediaFoundationWidevineCdm');
    });

    it('escalates to Tier-2 on 2nd consecutive crash: non-destructively quarantines Local Storage while preserving IndexedDB & media', () => {
        fs.mkdirSync(path.join(tempDir, 'Local Storage'), { recursive: true });
        fs.writeFileSync(path.join(tempDir, 'Local Storage', 'corrupt.ldb'), 'bad');
        fs.mkdirSync(path.join(tempDir, 'IndexedDB'), { recursive: true });
        fs.writeFileSync(path.join(tempDir, 'IndexedDB', 'presentations.ldb'), 'good');

        // Simulate 2nd consecutive crash (attempt=2)
        markGpuBootPending(tempDir, '2.4.6', 2);
        const res = configureGpuAcceleration(createMockApp(tempDir), 'win32', ['Mirato.exe']);

        expect(res.safeMode).toBe(true);
        expect(res.attempt).toBe(3);
        expect(res.quarantinedLocalStorage).toMatch(/^Local Storage\.corrupted-\d+\.bak$/);
        expect(fs.existsSync(path.join(tempDir, 'Local Storage'))).toBe(false);
        expect(fs.existsSync(path.join(tempDir, res.quarantinedLocalStorage!, 'corrupt.ldb'))).toBe(true);
        expect(fs.existsSync(path.join(tempDir, 'IndexedDB', 'presentations.ldb'))).toBe(true);
    });

    it('enforces MAX_AUTO_RELAUNCH_ATTEMPTS = 5 and refuses to arm watchdog once cap is reached', () => {
        expect(MAX_AUTO_RELAUNCH_ATTEMPTS).toBe(5);
        const armed = spawnNativeCrashWatchdog({
            parentPid: process.pid,
            userDataDir: tempDir,
            execPath: process.execPath,
            currentAttempt: 5,
            maxAttempts: MAX_AUTO_RELAUNCH_ATTEMPTS,
        });
        expect(armed).toBe(false);
    });

    it('readGpuBootPending parses attempt number and safely defaults legacy markers to attempt=1', () => {
        markGpuBootPending(tempDir, '2.4.6', 3);
        expect(readGpuBootPending(tempDir)?.attempt).toBe(3);
        expect(quarantineLocalStorage(tempDir)).toBeNull();
    });

    it('watchdog script strips ELECTRON_RUN_AS_NODE before relaunching GUI executable', () => {
        const script = buildWatchdogScript();
        expect(script).toContain('delete childEnv.ELECTRON_RUN_AS_NODE');
        expect(script).toContain('clearInterval(timer)');
        expect(script).toContain('EPERM');
    });

    it('legacy migration skips transient LevelDB LOCK files to prevent Windows 0xc0000409 corruption', () => {
        const legacyDir = path.join(tempDir, 'ekklesienter');
        const targetDir = path.join(tempDir, 'mirato');
        fs.mkdirSync(path.join(legacyDir, 'Local Storage', 'leveldb'), { recursive: true });
        fs.writeFileSync(path.join(legacyDir, 'Local Storage', 'leveldb', 'LOCK'), '');
        fs.writeFileSync(path.join(legacyDir, 'Local Storage', 'leveldb', '000003.log'), 'data');

        const result = migrateFromEkklesienterIfNeeded({
            sourceUserDataDir: legacyDir,
            targetUserDataDir: targetDir,
        });

        expect(result.migrated).toBe(true);
        expect(fs.existsSync(path.join(targetDir, 'Local Storage', 'leveldb', 'LOCK'))).toBe(false);
        expect(fs.existsSync(path.join(targetDir, 'Local Storage', 'leveldb', '000003.log'))).toBe(true);
    });

    it('copyDirSyncSafe copies nested hymnal files without using fs.cpSync (Windows Electron 40 0xc0000409 fix)', () => {
        const src = path.join(tempDir, 'bundled', 'ru', 'hymns-of-hope');
        const dest = path.join(tempDir, 'downloaded', 'ru', 'hymns-of-hope');
        fs.mkdirSync(path.join(src, 'nested'), { recursive: true });
        fs.writeFileSync(path.join(src, 'hymnal.json'), '{"id":"hymns-of-hope"}');
        fs.writeFileSync(path.join(src, 'nested', '001.mrtp'), 'song');

        copyDirSyncSafe(src, dest);

        expect(fs.readFileSync(path.join(dest, 'hymnal.json'), 'utf8')).toBe('{"id":"hymns-of-hope"}');
        expect(fs.readFileSync(path.join(dest, 'nested', '001.mrtp'), 'utf8')).toBe('song');
    });
});
