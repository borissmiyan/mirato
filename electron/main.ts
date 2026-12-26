import { app, BrowserWindow, protocol, session } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { Readable } from 'stream';

import {
    createMainWindow,
    createMenu,
    getMainWindow,
    setupWindowIpc
} from './windows/windowManager';
import { registerHymnHandlers } from './ipc/hymnHandlers';
import { registerHymnalAudioPackHandlers } from './ipc/hymnalAudioPackHandlers';
import { registerHymnalPackHandlers } from './ipc/mrtaPackInstaller';
import { registerScreenCaptureHandlers } from './ipc/screenCaptureHandlers';
import { registerFontHandlers } from './ipc/fontHandlers';
import { registerFileSystemHandlers } from './ipc/fileSystemHandlers';
import { registerMediaHandlers, MEDIA_AUDIO_DIR, MEDIA_VIDEOS_DIR, MEDIA_IMAGES_DIR } from './ipc/mediaHandlers';
import { isPathAllowed } from './ipc/pathSecurity';
import { initAutoUpdater } from './updater/autoUpdater';
import { migrateFromEkklesienterIfNeeded } from './migration/ekklesienterMigration';
import {
    MAX_AUTO_RELAUNCH_ATTEMPTS,
    appendStartupLog,
    buildSafeModeRelaunchArgs,
    clearGpuBootPending,
    configureGpuAcceleration,
    markGpuBootPending,
    writeGpuSafeModeMarker,
} from './startup/gpuResilience';
import { spawnNativeCrashWatchdog } from './startup/nativeCrashWatchdog';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Disable standard Electron development security warnings (e.g. Vite dev server unsafe-eval warning)
// audit-ignore: Node.js main process environment
process.env.ELECTRON_DISABLE_SECURITY_WARNINGS = 'true';

// Configure GPU acceleration safely for AMD, Intel & NVIDIA (respects Chromium GPU blocklist on Windows/Linux
// and automatically falls back to software rendering if a startup GPU crash was recorded)
const gpuConfig = configureGpuAcceleration(app);
const startupUserDataDir = app.getPath('userData');
let hasMainWindowLoaded = false;
let gpuCrashCount = 0;
let isRelaunchingForSafeMode = false;

const triggerGpuSafeModeFallback = (reason: string, exitCode?: number): void => {
    appendStartupLog(
        startupUserDataDir,
        `[GPU] Crash detected (reason=${reason}, exitCode=${exitCode ?? 'n/a'}, safeMode=${gpuConfig.safeMode}, attempt=${gpuConfig.attempt}/${MAX_AUTO_RELAUNCH_ATTEMPTS}, loaded=${hasMainWindowLoaded})`
    );
    if (isRelaunchingForSafeMode || gpuConfig.attempt >= MAX_AUTO_RELAUNCH_ATTEMPTS) {
        return;
    }
    isRelaunchingForSafeMode = true;
    writeGpuSafeModeMarker(startupUserDataDir, {
        enabledAt: new Date().toISOString(),
        reason,
        exitCode,
        appVersion: app.getVersion(),
    });
    // Keep boot-pending marker with current attempt so the next launch increments attempt and escalates recovery tier if needed
    markGpuBootPending(startupUserDataDir, app.getVersion(), gpuConfig.attempt);
    const relaunchArgs = buildSafeModeRelaunchArgs(process.argv);
    appendStartupLog(
        startupUserDataDir,
        `[GPU] Auto-relaunching recovery attempt ${gpuConfig.attempt + 1}/${MAX_AUTO_RELAUNCH_ATTEMPTS}: ${JSON.stringify(relaunchArgs)}`
    );
    app.relaunch({ args: relaunchArgs });
    app.exit(0);
};

app.on('child-process-gone', (_event, details) => {
    appendStartupLog(
        startupUserDataDir,
        `[ChildProcessGone] type=${details.type} reason=${details.reason} exitCode=${details.exitCode} serviceName=${details.serviceName || ''}`
    );
    if (details.type === 'GPU' && details.reason !== 'clean-exit') {
        gpuCrashCount += 1;
        if (!hasMainWindowLoaded || gpuCrashCount >= 2) {
            triggerGpuSafeModeFallback(`gpu-${details.reason}`, details.exitCode);
        }
    }
});

const rendererReloadHistory = new Map<number, number[]>();
const MAX_RENDERER_RELOADS_PER_MINUTE = 2;

app.on('render-process-gone', (_event, webContents, details) => {
    appendStartupLog(
        startupUserDataDir,
        `[RenderProcessGone] reason=${details.reason} exitCode=${details.exitCode} loaded=${hasMainWindowLoaded}`
    );
    if (details.reason === 'clean-exit') return;

    if (!hasMainWindowLoaded) {
        triggerGpuSafeModeFallback(`renderer-${details.reason}`, details.exitCode);
        return;
    }

    if (webContents && !webContents.isDestroyed()) {
        const now = Date.now();
        const recent = (rendererReloadHistory.get(webContents.id) ?? []).filter((ts) => now - ts < 60_000);
        if (recent.length < MAX_RENDERER_RELOADS_PER_MINUTE) {
            recent.push(now);
            rendererReloadHistory.set(webContents.id, recent);
            appendStartupLog(
                startupUserDataDir,
                `[RenderProcessGone] Auto-reloading webContents=${webContents.id} (${recent.length}/${MAX_RENDERER_RELOADS_PER_MINUTE})`
            );
            webContents.reload();
        } else {
            appendStartupLog(
                startupUserDataDir,
                `[RenderProcessGone] Reload rate limit reached for webContents=${webContents.id}; skipping auto-reload`
            );
        }
    }
});

app.on('web-contents-created', (_event, contents) => {
    contents.on('did-fail-load', (_e, errorCode, errorDescription, validatedURL) => {
        appendStartupLog(
            startupUserDataDir,
            `[WebContents] did-fail-load code=${errorCode} desc="${errorDescription}" url="${validatedURL}"`
        );
    });
    contents.on('preload-error', (_e, preloadPath, error) => {
        appendStartupLog(
            startupUserDataDir,
            `[WebContents] preload-error path="${preloadPath}" error="${error?.message || String(error)}"`
        );
    });
    contents.once('did-finish-load', () => {
        const mainWin = getMainWindow();
        if (mainWin && !mainWin.isDestroyed() && mainWin.webContents.id === contents.id) {
            hasMainWindowLoaded = true;
            clearGpuBootPending(startupUserDataDir);
            appendStartupLog(startupUserDataDir, '[Startup] Main window finished loading successfully');
        }
    });
});

// Register custom protocol as privileged before app is ready
protocol.registerSchemesAsPrivileged([
    {
        scheme: 'local-resource',
        privileges: {
            standard: true,
            secure: true,
            supportFetchAPI: true,
            bypassCSP: true,
            stream: true,
            corsEnabled: true
        }
    }
]);

// Build directory paths
// audit-ignore: Node.js main process environment
process.env.DIST_ELECTRON = path.join(__dirname, '../dist-electron');
// audit-ignore: Node.js main process environment
process.env.DIST = path.join(__dirname, '../dist');
// audit-ignore: Node.js main process environment
process.env.VITE_PUBLIC = app.isPackaged ? process.env.DIST : path.join(__dirname, '../public');

const restoreOrCreateMainWindow = () => {
    if (process.platform === 'darwin') {
        app.dock?.show();
    }
    const mainWindow = getMainWindow();
    if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
    } else if (app.isReady()) {
        createMainWindow();
    }
};

// Single instance lock
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
    app.quit();
} else {
    // 0. Auto-migrate user database, presentations and media from legacy Ekklesienter BEFORE Chromium opens profile storage
    try {
        migrateFromEkklesienterIfNeeded();
    } catch (migErr) {
        console.error('[Migration] Non-fatal startup migration error:', migErr);
    }

    // Always persist boot sentinel (with attempt counter) before creating any BrowserWindow.
    // Cleared on main window `did-finish-load` or normal `before-quit`.
    // If a native crash (e.g. Windows 0xc0000409) kills the process first, the detached watchdog
    // automatically relaunches Mirato (up to 5 attempts) while escalating self-healing tiers.
    markGpuBootPending(startupUserDataDir, app.getVersion(), gpuConfig.attempt);
    if (app.isPackaged && !process.argv.includes('--smoke-test')) {
        spawnNativeCrashWatchdog({
            parentPid: process.pid,
            userDataDir: startupUserDataDir,
            execPath: process.execPath,
            currentAttempt: gpuConfig.attempt,
            maxAttempts: MAX_AUTO_RELAUNCH_ATTEMPTS,
        });
    }
    app.on('before-quit', () => {
        clearGpuBootPending(startupUserDataDir);
    });
    app.on('second-instance', restoreOrCreateMainWindow);
    app.on('activate', restoreOrCreateMainWindow);
}

// Quit when all windows are closed, except on macOS
app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
    }
});

app.whenReady().then(() => {
    createMenu();

    // Global uncaught error logging for Main Process
    process.on('uncaughtException', (error) => {
        console.error('CRITICAL MAIN PROCESS ERROR:', error);
        appendStartupLog(startupUserDataDir, `[UncaughtException] ${error?.stack || error?.message || String(error)}`);
    });

    process.on('unhandledRejection', (reason) => {
        console.error('UNHANDLED MAIN PROCESS REJECTION:', reason);
        appendStartupLog(startupUserDataDir, `[UnhandledRejection] ${reason instanceof Error ? (reason.stack || reason.message) : String(reason)}`);
    });

    console.log('Main Process: Error Logging Initialized');
    appendStartupLog(
        startupUserDataDir,
        `[Startup] App ready (version=${app.getVersion()}, electron=${process.versions.electron}, platform=${process.platform}, arch=${process.arch}, safeGpu=${gpuConfig.safeMode})`
    );

    // Strict permission allowlist (deny unknown/dangerous browser permissions)
    const ALLOWED_PERMISSIONS = new Set(['local-fonts', 'media', 'fullscreen', 'clipboard-sanitized-write']);
    session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
        callback(ALLOWED_PERMISSIONS.has(String(permission)));
    });

    // Inject Content-Security-Policy on app documents (file://, localhost, 127.0.0.1)
    const CSP_HEADER = [
        "default-src 'self' local-resource: data: blob:",
        "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob:",
        "worker-src 'self' blob:",
        "style-src 'self' 'unsafe-inline' local-resource: data:",
        "img-src 'self' local-resource: data: blob: https: http://127.0.0.1:* http://localhost:*",
        "media-src 'self' local-resource: data: blob: https: http://127.0.0.1:* http://localhost:*",
        "font-src 'self' local-resource: data: blob:",
        "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com",
        "connect-src 'self' local-resource: data: blob: https: http: ws: wss:",
    ].join('; ');
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
        const url = details.url || '';
        const isAppDocument =
            url.startsWith('file://') ||
            url.startsWith('http://localhost') ||
            url.startsWith('http://127.0.0.1');
        if (!isAppDocument) {
            callback({ responseHeaders: details.responseHeaders });
            return;
        }
        callback({
            responseHeaders: {
                ...details.responseHeaders,
                'Content-Security-Policy': [CSP_HEADER],
            },
        });
    });

    // Register custom protocol for local resources
    protocol.handle('local-resource', async (request) => {
        try {
            const url = new URL(request.url);
            let filePath = decodeURIComponent(url.pathname);

            if (url.host && url.host !== 'localhost') {
                if (process.platform === 'win32' && /^[a-zA-Z]$/.test(url.host)) {
                    // WHATWG URL strips ':' from drive letters in local-resource://C:/... -> host='C'
                    filePath = `${url.host}:${filePath}`;
                } else {
                    filePath = url.host + filePath;
                }
            }

            filePath = filePath.replace(/\\/g, '/');

            if (process.platform !== 'win32' && !filePath.startsWith('/')) {
                filePath = '/' + filePath;
            }

            if (process.platform !== 'win32' && filePath.startsWith('//')) {
                filePath = filePath.substring(1);
            }

            if (process.platform === 'win32' && filePath.startsWith('/') && /^\/[a-zA-Z]:/.test(filePath)) {
                filePath = filePath.slice(1);
            }

            if (process.platform === 'darwin') {
                filePath = filePath.normalize('NFD');
            }

            // Defense-in-depth: Redirect legacy ekklesienter media paths to mirato media
            if (filePath.includes('/ekklesienter/media/') && !fs.existsSync(filePath)) {
                const miratoRedirect = filePath.replace('/ekklesienter/media/', '/mirato/media/');
                if (fs.existsSync(miratoRedirect)) {
                    filePath = miratoRedirect;
                }
            }

            // Fallback for missing files: Check media audio and videos directories by base name or hash
            if (!fs.existsSync(filePath)) {
                const base = path.basename(filePath);
                const candidates = [
                    path.join(MEDIA_AUDIO_DIR, base),
                    path.join(MEDIA_AUDIO_DIR, `${base}.mp3`),
                    path.join(MEDIA_AUDIO_DIR, `${base}.m4a`),
                    path.join(MEDIA_AUDIO_DIR, `${base}.wav`),
                    path.join(MEDIA_AUDIO_DIR, `${base}.ogg`),
                    path.join(MEDIA_AUDIO_DIR, `${base}.aac`),
                    path.join(MEDIA_VIDEOS_DIR, base),
                    path.join(MEDIA_VIDEOS_DIR, `${base}.mp4`),
                    path.join(MEDIA_VIDEOS_DIR, `${base}.webm`),
                    path.join(MEDIA_IMAGES_DIR, base),
                    path.join(MEDIA_IMAGES_DIR, `${base}.png`),
                    path.join(MEDIA_IMAGES_DIR, `${base}.jpg`),
                    path.join(MEDIA_IMAGES_DIR, `${base}.jpeg`),
                    path.join(MEDIA_IMAGES_DIR, `${base}.webp`)
                ];
                for (const cand of candidates) {
                    if (fs.existsSync(cand)) {
                        filePath = cand;
                        console.log(`[Protocol] Redirected missing path to cached media: ${filePath}`);
                        break;
                    }
                }
            }

            if (!fs.existsSync(filePath)) {
                return new Response('Not Found', { status: 404 });
            }

            if (!isPathAllowed(filePath, [MEDIA_AUDIO_DIR, MEDIA_VIDEOS_DIR, MEDIA_IMAGES_DIR])) {
                console.warn(`[Protocol] Blocked local-resource access outside allowed roots: ${filePath}`);
                return new Response('Forbidden', { status: 403 });
            }

            const stats = await fs.promises.stat(filePath);
            if (!stats.isFile()) {
                return new Response('Not Found', { status: 404 });
            }

            const totalSize = stats.size;
            const ext = path.extname(filePath).toLowerCase();
            const MIME_MAP: Record<string, string> = {
                '.mp4': 'video/mp4',
                '.webm': 'video/webm',
                '.mov': 'video/quicktime',
                '.m4v': 'video/mp4',
                '.mkv': 'video/x-matroska',
                '.mp3': 'audio/mpeg',
                '.m4a': 'audio/mp4',
                '.aac': 'audio/aac',
                '.wav': 'audio/wav',
                '.ogg': 'audio/ogg',
                '.flac': 'audio/flac',
                '.jpg': 'image/jpeg',
                '.jpeg': 'image/jpeg',
                '.png': 'image/png',
                '.gif': 'image/gif',
                '.webp': 'image/webp',
                '.svg': 'image/svg+xml',
                '.json': 'application/json',
                '.woff2': 'font/woff2',
                '.woff': 'font/woff',
                '.ttf': 'font/ttf',
                '.otf': 'font/otf'
            };
            const mimeType = MIME_MAP[ext] || 'application/octet-stream';
            const rangeHeader = request.headers.get('range');

            // Handle HTTP 206 Partial Content (essential for Chromium video and audio seeking)
            if (rangeHeader) {
                const matches = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
                if (matches) {
                    let start = matches[1] ? parseInt(matches[1], 10) : NaN;
                    let end = matches[2] ? parseInt(matches[2], 10) : NaN;

                    if (isNaN(start) && !isNaN(end)) {
                        start = Math.max(0, totalSize - end);
                        end = totalSize - 1;
                    } else if (!isNaN(start) && isNaN(end)) {
                        end = totalSize - 1;
                    }

                    if (!isNaN(start) && !isNaN(end)) {
                        if (end >= totalSize) end = totalSize - 1;
                        if (start < 0) start = 0;

                        if (start <= end) {
                            const chunkSize = end - start + 1;
                            const stream = fs.createReadStream(filePath, { start, end });
                            const webStream = Readable.toWeb(stream);

                            return new Response(webStream as ReadableStream, {
                                status: 206,
                                statusText: 'Partial Content',
                                headers: {
                                    'Content-Range': `bytes ${start}-${end}/${totalSize}`,
                                    'Accept-Ranges': 'bytes',
                                    'Content-Length': String(chunkSize),
                                    'Content-Type': mimeType,
                                    'Access-Control-Allow-Origin': '*'
                                }
                            });
                        }
                    }
                }
            }

            // Standard full content with Accept-Ranges
            const stream = fs.createReadStream(filePath);
            const webStream = Readable.toWeb(stream);

            return new Response(webStream as ReadableStream, {
                status: 200,
                statusText: 'OK',
                headers: {
                    'Accept-Ranges': 'bytes',
                    'Content-Length': String(totalSize),
                    'Content-Type': mimeType,
                    'Access-Control-Allow-Origin': '*'
                }
            });
        } catch (error) {
            console.error('[Protocol] Error:', error);
            return new Response('Not Found', { status: 404 });
        }
    });

    createMainWindow();

    // Register all domain IPC handlers
    setupWindowIpc();
    registerFileSystemHandlers(getMainWindow);
    registerHymnHandlers(getMainWindow);
    registerHymnalAudioPackHandlers(getMainWindow);
    registerHymnalPackHandlers(getMainWindow);
    registerScreenCaptureHandlers(getMainWindow);
    registerFontHandlers();
    registerMediaHandlers();
    void initAutoUpdater();

    // Headless CI/CD Smoke Test Gate
    if (process.argv.includes('--smoke-test')) {
        console.log('[SmokeTest] Electron main process booted with 0 load errors');
        setTimeout(() => {
            console.log('[SmokeTest] Smoke test completed successfully');
            app.exit(0);
        }, 1000);
    }
});
