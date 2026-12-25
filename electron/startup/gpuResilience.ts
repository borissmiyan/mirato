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

export function markGpuBootPending(userDataDir: string, appVersion?: string): boolean {
    try {
        if (!fs.existsSync(userDataDir)) {
            fs.mkdirSync(userDataDir, { recursive: true });
        }
        fs.writeFileSync(
            getGpuBootPendingPath(userDataDir),
            JSON.stringify({ startedAt: new Date().toISOString(), pid: process.pid, appVersion }, null, 2),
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
}

/**
 * Configures GPU flags safely BEFORE `app.whenReady()`.
 *
 * - Supports AMD, Intel, and NVIDIA hardware acceleration natively via Chromium's
 *   built-in driver blocklist on Windows/Linux (NEVER forces `ignore-gpu-blocklist`
 *   on Windows, which causes instant GPU crashes on certain Intel/AMD/hybrid drivers).
 * - Automatically engages software rendering (`app.disableHardwareAcceleration()`)
 *   when `--disable-gpu`, `--safe-gpu`, or a persisted `gpu-safe-mode.json` marker is present.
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
    const previousBootCrashed = !cliDisabled && !existingMarker && hasGpuBootPending(userDataDir);

    if (previousBootCrashed) {
        clearGpuBootPending(userDataDir);
        writeGpuSafeModeMarker(userDataDir, {
            enabledAt: new Date().toISOString(),
            reason: 'native-startup-crash',
            appVersion: appInstance.getVersion?.(),
        });
        appInstance.disableHardwareAcceleration();
        appendStartupLog(
            userDataDir,
            `[GPU] Previous hardware-accelerated launch crashed natively before window load. Switched to software rendering (platform=${platform})`
        );
        return { safeMode: true, reason: 'native-startup-crash' };
    }

    if (cliDisabled || existingMarker) {
        const reason = cliDisabled
            ? 'cli-flag'
            : `persisted-marker:${existingMarker?.reason || 'gpu-crash'}`;
        appInstance.disableHardwareAcceleration();
        appendStartupLog(
            userDataDir,
            `[GPU] Hardware acceleration disabled (safe mode: ${reason}, platform=${platform})`
        );
        return { safeMode: true, reason };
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
    return { safeMode: false, reason: 'hardware-accelerated' };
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
