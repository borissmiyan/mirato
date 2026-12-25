import fs from 'fs';
import path from 'path';

export interface GpuSafeModeMarker {
    enabledAt: string;
    reason: string;
    exitCode?: number;
    appVersion?: string;
}

export interface GpuAppLike {
    getPath: (name: 'userData') => string;
    getVersion?: () => string;
    disableHardwareAcceleration: () => void;
    commandLine: {
        appendSwitch: (switchName: string, value?: string) => void;
    };
}

const MAX_STARTUP_LOG_BYTES = 512 * 1024;
const SAFE_MODE_FILENAME = 'gpu-safe-mode.json';
const BOOT_PENDING_FILENAME = 'gpu-boot-pending.json';
const STARTUP_LOG_FILENAME = 'startup.log';

/**
 * Maximum consecutive automatic relaunch attempts during startup crash recovery.
 * Prevents infinite restart loops while ensuring inexperienced users recover automatically.
 */
export const MAX_AUTO_RELAUNCH_ATTEMPTS = 5;

export interface GpuBootPendingMarker {
    startedAt: string;
    pid: number;
    appVersion?: string;
    attempt: number;
}

/**
 * Disposable Chromium/Electron cache and state entries that can become corrupted
 * across Electron major upgrades or native crashes (causing 0xc0000409 on Windows).
 * NEVER includes user data (`IndexedDB`, `Local Storage`, `backups`, `media`, `Hymnals`, `hymnal-audio`, `downloaded-bibles`, `templates`).
 */
export const DISPOSABLE_CHROMIUM_CACHES = [
    'Cache',
    'Code Cache',
    'GPUCache',
    'DawnGraphiteCache',
    'DawnWebGPUCache',
    'ShaderCache',
    'GrShaderCache',
    'GraphiteDawnCache',
    'Service Worker',
    'WidevineCdm',
    'MediaFoundationWidevineCdm',
    'component_crx_cache',
    'Session Storage',
    'Shared Dictionary',
    'Network',
    'Network Persistent State',
    'TransportSecurity',
    'WebStorage',
    'DIPS',
    'DIPS-wal',
    'DIPS-shm',
    'Cookies',
    'Cookies-journal',
    'Trust Tokens',
    'Trust Tokens-journal',
    'SharedStorage',
    'SharedStorage-wal',
    'shared_proto_db',
    'VideoDecodeStats',
    'Crashpad',
    'Preferences',
    'Local State',
] as const;

/**
 * Non-destructively quarantines a corrupted `Local Storage` folder by renaming it
 * to `Local Storage.corrupted-<timestamp>.bak` so Chromium can recreate a clean
 * Local Storage without touching `IndexedDB`, `backups`, `media`, `Hymnals`, or `downloaded-bibles`.
 */
export function quarantineLocalStorage(userDataDir: string): string | null {
    const localStoragePath = path.join(userDataDir, 'Local Storage');
    try {
        if (!fs.existsSync(localStoragePath)) return null;
        const backupName = `Local Storage.corrupted-${Date.now()}.bak`;
        const backupPath = path.join(userDataDir, backupName);
        fs.renameSync(localStoragePath, backupPath);
        return backupName;
    } catch {
        return null;
    }
}

/**
 * Safely removes disposable Chromium caches inside `userDataDir` while strictly preserving
 * all user databases, backups, media, and hymnals. Returns the list of removed entries.
 */
export function purgeCorruptedChromiumCaches(userDataDir: string): string[] {
    const removed: string[] = [];
    for (const entry of DISPOSABLE_CHROMIUM_CACHES) {
        const target = path.join(userDataDir, entry);
        try {
            if (fs.existsSync(target)) {
                fs.rmSync(target, { recursive: true, force: true });
                removed.push(entry);
            }
        } catch {
            // Best-effort cleanup; locked files are skipped without crashing
        }
    }
    return removed;
}

export function getStartupLogPath(userDataDir: string): string {
    return path.join(userDataDir, STARTUP_LOG_FILENAME);
}

export function getGpuSafeModePath(userDataDir: string): string {
    return path.join(userDataDir, SAFE_MODE_FILENAME);
}

export function getGpuBootPendingPath(userDataDir: string): string {
    return path.join(userDataDir, BOOT_PENDING_FILENAME);
}

/**
 * Appends a timestamped diagnostic line to `<userData>/startup.log` with automatic size rotation.
 * Never throws so logging can never crash the main process.
 */
export function appendStartupLog(userDataDir: string, message: string): void {
    try {
        if (!fs.existsSync(userDataDir)) {
            fs.mkdirSync(userDataDir, { recursive: true });
        }
        const logPath = getStartupLogPath(userDataDir);
        if (fs.existsSync(logPath)) {
            const stats = fs.statSync(logPath);
            if (stats.size > MAX_STARTUP_LOG_BYTES) {
                const content = fs.readFileSync(logPath, 'utf8');
                const trimmed = content.slice(-Math.floor(MAX_STARTUP_LOG_BYTES / 2));
                fs.writeFileSync(logPath, `[log rotated]\n${trimmed}`, 'utf8');
            }
        }
        const line = `[${new Date().toISOString()}] ${message}\n`;
        fs.appendFileSync(logPath, line, 'utf8');
    } catch {
        // Non-fatal: startup logger must never crash Electron boot
    }
}

export function readGpuSafeModeMarker(userDataDir: string): GpuSafeModeMarker | null {
    try {
        const markerPath = getGpuSafeModePath(userDataDir);
        if (!fs.existsSync(markerPath)) return null;
        const raw = fs.readFileSync(markerPath, 'utf8');
        return JSON.parse(raw) as GpuSafeModeMarker;
    } catch {
        return null;
    }
}

export function writeGpuSafeModeMarker(userDataDir: string, marker: GpuSafeModeMarker): boolean {
    try {
        if (!fs.existsSync(userDataDir)) {
            fs.mkdirSync(userDataDir, { recursive: true });
        }
        fs.writeFileSync(getGpuSafeModePath(userDataDir), JSON.stringify(marker, null, 2), 'utf8');
        return true;
    } catch {
        return false;
    }
}

export function clearGpuSafeModeMarker(userDataDir: string): void {
    try {
        const markerPath = getGpuSafeModePath(userDataDir);
        if (fs.existsSync(markerPath)) {
            fs.unlinkSync(markerPath);
        }
    } catch {
        // Ignore cleanup failure
    }
}

export function readGpuBootPending(userDataDir: string): GpuBootPendingMarker | null {
    try {
        const pendingPath = getGpuBootPendingPath(userDataDir);
        if (!fs.existsSync(pendingPath)) return null;
        const raw = fs.readFileSync(pendingPath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<GpuBootPendingMarker>;
        return {
            startedAt: parsed.startedAt || new Date().toISOString(),
            pid: typeof parsed.pid === 'number' ? parsed.pid : 0,
            appVersion: parsed.appVersion,
            attempt: typeof parsed.attempt === 'number' && parsed.attempt >= 1 ? parsed.attempt : 1,
        };
    } catch {
        return {
            startedAt: new Date().toISOString(),
            pid: 0,
            attempt: 1,
        };
    }
}

export function markGpuBootPending(userDataDir: string, appVersion?: string, attempt = 1): boolean {
    try {
        if (!fs.existsSync(userDataDir)) {
            fs.mkdirSync(userDataDir, { recursive: true });
        }
        const payload: GpuBootPendingMarker = {
            startedAt: new Date().toISOString(),
            pid: process.pid,
            appVersion,
            attempt: Math.max(1, attempt),
        };
        fs.writeFileSync(
            getGpuBootPendingPath(userDataDir),
            JSON.stringify(payload, null, 2),
            'utf8'
        );
        return true;
    } catch {
        return false;
    }
}

export function clearGpuBootPending(userDataDir: string): void {
    try {
        const pendingPath = getGpuBootPendingPath(userDataDir);
        if (fs.existsSync(pendingPath)) {
            fs.unlinkSync(pendingPath);
        }
    } catch {
        // Ignore cleanup failure
    }
}

export function hasGpuBootPending(userDataDir: string): boolean {
    try {
        return fs.existsSync(getGpuBootPendingPath(userDataDir));
    } catch {
        return false;
    }
}

export interface GpuConfigResult {
    safeMode: boolean;
    reason: string;
    attempt: number;
    quarantinedLocalStorage?: string | null;
}

/**
 * Configures GPU flags safely BEFORE `app.whenReady()`.
 *
 * - Supports AMD, Intel, and NVIDIA hardware acceleration natively via Chromium's
 *   built-in driver blocklist on Windows/Linux (NEVER forces `ignore-gpu-blocklist`
 *   on Windows, which causes instant GPU crashes on certain Intel/AMD/hybrid drivers).
 * - Multi-tier native crash self-healing:
 *   - Attempt 2 (after 1st crash): purges all disposable Chromium caches + engages software GPU.
 *   - Attempt 3+ (if crash persists even with software GPU): non-destructively quarantines
 *     corrupted `Local Storage` into `Local Storage.corrupted-<ts>.bak` + purges caches.
 *   - NEVER touches `IndexedDB`, `backups`, `media`, `Hymnals`, `hymnal-audio`, `downloaded-bibles`, `templates`.
 */
export function configureGpuAcceleration(
    appInstance: GpuAppLike,
    platform: NodeJS.Platform = process.platform,
    argv: string[] = process.argv
): GpuConfigResult {
    const userDataDir = appInstance.getPath('userData');

    if (argv.includes('--reset-gpu-safe-mode')) {
        clearGpuSafeModeMarker(userDataDir);
        clearGpuBootPending(userDataDir);
        appendStartupLog(userDataDir, '[GPU] Cleared gpu-safe-mode.json via --reset-gpu-safe-mode');
    }

    const cliDisabled = argv.includes('--disable-gpu') || argv.includes('--safe-gpu');
    const existingMarker = readGpuSafeModeMarker(userDataDir);
    const pendingBoot = !cliDisabled && hasGpuBootPending(userDataDir)
        ? readGpuBootPending(userDataDir)
        : null;

    if (pendingBoot) {
        const nextAttempt = pendingBoot.attempt + 1;
        clearGpuBootPending(userDataDir);
        const purged = purgeCorruptedChromiumCaches(userDataDir);
        appendStartupLog(
            userDataDir,
            `[Recovery] Previous launch (attempt=${pendingBoot.attempt}) crashed natively before window load. Purged ${purged.length} disposable Chromium cache(s): ${purged.join(', ') || 'none'}`
        );

        let quarantined: string | null = null;
        if (nextAttempt >= 3 || existingMarker) {
            quarantined = quarantineLocalStorage(userDataDir);
            if (quarantined) {
                appendStartupLog(
                    userDataDir,
                    `[Recovery] Tier-2 recovery (attempt=${nextAttempt}): quarantined corrupted Local Storage to "${quarantined}" (IndexedDB/backups/media preserved)`
                );
            }
        }

        if (!existingMarker) {
            writeGpuSafeModeMarker(userDataDir, {
                enabledAt: new Date().toISOString(),
                reason: 'native-startup-crash',
                appVersion: appInstance.getVersion?.(),
            });
        }
        appInstance.disableHardwareAcceleration();
        if (platform === 'win32') {
            appInstance.commandLine.appendSwitch('disable-direct-composition');
            appInstance.commandLine.appendSwitch('disable-gpu-compositing');
        }
        appendStartupLog(
            userDataDir,
            `[GPU] Switched to software rendering after native startup crash (platform=${platform}, attempt=${nextAttempt}/${MAX_AUTO_RELAUNCH_ATTEMPTS})`
        );
        return {
            safeMode: true,
            reason: 'native-startup-crash',
            attempt: nextAttempt,
            quarantinedLocalStorage: quarantined,
        };
    }

    if (cliDisabled || existingMarker) {
        const reason = cliDisabled
            ? 'cli-flag'
            : `persisted-marker:${existingMarker?.reason || 'gpu-crash'}`;
        appInstance.disableHardwareAcceleration();
        if (platform === 'win32') {
            appInstance.commandLine.appendSwitch('disable-direct-composition');
            appInstance.commandLine.appendSwitch('disable-gpu-compositing');
        }
        appendStartupLog(
            userDataDir,
            `[GPU] Hardware acceleration disabled (safe mode: ${reason}, platform=${platform})`
        );
        return { safeMode: true, reason, attempt: 1 };
    }

    // Standard hardware-accelerated path for AMD / Intel / NVIDIA GPUs.
    // On macOS (Metal), enable explicit GPU rasterization & video decode flags.
    // On Windows/Linux, let Chromium use its native GPU/DXVA defaults and respect the GPU blocklist
    // so incompatible AMD/Intel/NVIDIA driver revisions do not crash the process at startup.
    if (platform === 'darwin') {
        appInstance.commandLine.appendSwitch('enable-accelerated-video-decode');
        appInstance.commandLine.appendSwitch('enable-gpu-rasterization');
        appInstance.commandLine.appendSwitch('ignore-gpu-blocklist');
    }

    appendStartupLog(
        userDataDir,
        `[GPU] Hardware acceleration enabled (platform=${platform}, blocklist=${platform === 'darwin' ? 'ignored' : 'respected'})`
    );
    return { safeMode: false, reason: 'hardware-accelerated', attempt: 1 };
}

/**
 * Computes relaunch arguments with `--disable-gpu` appended without duplicating flags.
 */
export function buildSafeModeRelaunchArgs(argv: string[]): string[] {
    const clean = argv
        .slice(1)
        .filter((arg) => arg !== '--disable-gpu' && arg !== '--safe-gpu' && arg !== '--reset-gpu-safe-mode');
    return [...clean, '--disable-gpu'];
}
