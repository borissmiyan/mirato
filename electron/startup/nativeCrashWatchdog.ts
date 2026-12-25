import { spawn } from 'child_process';
import { MAX_AUTO_RELAUNCH_ATTEMPTS, appendStartupLog, getGpuBootPendingPath } from './gpuResilience';

export interface WatchdogOptions {
    parentPid: number;
    userDataDir: string;
    execPath: string;
    currentAttempt: number;
    maxAttempts?: number;
    pollIntervalMs?: number;
    maxWaitMs?: number;
}

/**
 * Builds a minimal, self-contained Node.js script executed via `ELECTRON_RUN_AS_NODE=1`.
 *
 * Watches `parentPid` during startup (until `gpu-boot-pending.json` is cleared by
 * `did-finish-load` or `before-quit`). If the parent dies natively (e.g., Windows
 * 0xc0000409 Chromium crash) while the boot sentinel still exists and
 * `attempt < maxAttempts`, it waits briefly for OS file handles to close and
 * automatically relaunches the application so inexperienced users never see a dead crash.
 */
export function buildWatchdogScript(): string {
    return [
        'const fs = require("fs");',
        'const { spawn } = require("child_process");',
        'const parentPid = Number(process.env.MIRATO_WATCHDOG_PID || 0);',
        'const sentinelPath = process.env.MIRATO_WATCHDOG_SENTINEL || "";',
        'const execPath = process.env.MIRATO_WATCHDOG_EXEC || "";',
        'const maxAttempts = Number(process.env.MIRATO_WATCHDOG_MAX || 5);',
        'const pollMs = Number(process.env.MIRATO_WATCHDOG_POLL_MS || 400);',
        'const maxWaitMs = Number(process.env.MIRATO_WATCHDOG_MAX_WAIT_MS || 30000);',
        'const startedAt = Date.now();',
        'if (!parentPid || !sentinelPath || !execPath) process.exit(0);',
        'function isAlive(pid) {',
        '  try { process.kill(pid, 0); return true; }',
        '  catch (e) { return e && e.code === "EPERM"; }',
        '}',
        'function readAttempt() {',
        '  try { const d = JSON.parse(fs.readFileSync(sentinelPath, "utf8")); return Number(d.attempt || 1); }',
        '  catch { return 1; }',
        '}',
        'const timer = setInterval(() => {',
        '  if (!fs.existsSync(sentinelPath)) { clearInterval(timer); process.exit(0); return; }',
        '  if (Date.now() - startedAt > maxWaitMs) { clearInterval(timer); process.exit(0); return; }',
        '  if (isAlive(parentPid)) return;',
        '  clearInterval(timer);',
        '  if (!fs.existsSync(sentinelPath)) { process.exit(0); return; }',
        '  const attempt = readAttempt();',
        '  if (attempt >= maxAttempts) { process.exit(0); return; }',
        '  setTimeout(() => {',
        '    if (!fs.existsSync(sentinelPath)) { process.exit(0); return; }',
        '    const childEnv = { ...process.env };',
        '    delete childEnv.ELECTRON_RUN_AS_NODE;',
        '    delete childEnv.MIRATO_WATCHDOG_PID;',
        '    delete childEnv.MIRATO_WATCHDOG_SENTINEL;',
        '    delete childEnv.MIRATO_WATCHDOG_EXEC;',
        '    delete childEnv.MIRATO_WATCHDOG_MAX;',
        '    delete childEnv.MIRATO_WATCHDOG_POLL_MS;',
        '    delete childEnv.MIRATO_WATCHDOG_MAX_WAIT_MS;',
        '    try {',
        '      const child = spawn(execPath, [], { detached: true, stdio: "ignore", windowsHide: false, env: childEnv });',
        '      child.unref();',
        '    } catch {}',
        '    process.exit(0);',
        '  }, 600);',
        '}, pollMs);',
    ].join('\n');
}

/**
 * Spawns a detached pure-Node startup watchdog using Electron's `ELECTRON_RUN_AS_NODE=1`.
 * Never spawns a console window on Windows (`windowsHide: true`).
 * Does nothing if `currentAttempt >= maxAttempts`.
 */
export function spawnNativeCrashWatchdog(options: WatchdogOptions): boolean {
    const maxAttempts = options.maxAttempts ?? MAX_AUTO_RELAUNCH_ATTEMPTS;
    if (options.currentAttempt >= maxAttempts) {
        appendStartupLog(
            options.userDataDir,
            `[Watchdog] Reached max auto-relaunch attempts (${options.currentAttempt}/${maxAttempts}); watchdog disabled`
        );
        return false;
    }

    try {
        const sentinelPath = getGpuBootPendingPath(options.userDataDir);
        const child = spawn(options.execPath, ['-e', buildWatchdogScript()], {
            detached: true,
            stdio: 'ignore',
            windowsHide: true,
            env: {
                ...process.env,
                ELECTRON_RUN_AS_NODE: '1',
                MIRATO_WATCHDOG_PID: String(options.parentPid),
                MIRATO_WATCHDOG_SENTINEL: sentinelPath,
                MIRATO_WATCHDOG_EXEC: options.execPath,
                MIRATO_WATCHDOG_MAX: String(maxAttempts),
                MIRATO_WATCHDOG_POLL_MS: String(options.pollIntervalMs ?? 400),
                MIRATO_WATCHDOG_MAX_WAIT_MS: String(options.maxWaitMs ?? 30000),
            },
        });
        child.unref();
        appendStartupLog(
            options.userDataDir,
            `[Watchdog] Armed native-crash auto-relaunch watchdog (attempt=${options.currentAttempt}/${maxAttempts})`
        );
        return true;
    } catch (err) {
        appendStartupLog(
            options.userDataDir,
            `[Watchdog] Failed to spawn watchdog (non-fatal): ${err instanceof Error ? err.message : String(err)}`
        );
        return false;
    }
}
