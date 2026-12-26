import { dialog, ipcMain, BrowserWindow } from 'electron';
import path from 'path';
import fs from 'fs';
import { isMrtaContainer, decryptMrtaToZip } from './mrtaCrypto';
import { assertPathInside, isAllowedRemoteUrl } from './pathSecurity';
import { DOWNLOADED_HYMNALS_DIR } from './hymnDirectories';
import { extractBibleFilesFromDir, installStarterPackHymnals, sanitizeLanguage, swapDirAtomically } from './mrtaStarterPackHelper';
import {
    HymnalAudioVariant,
    DownloadPartSpec,
    getAudioRootDir,
    sanitizeId,
    normalizeVariant,
    resolvePackKey,
    computeDirStats,
    extractZipStreaming,
    checkFreeDiskSpace,
    computeFileSha256,
    downloadRemoteFile,
} from './hymnalAudioPackUtils';

export type MrtaPackKind = 'lyrics' | 'audio' | 'bible' | 'bundle' | 'starter-pack';

export interface MrtaPackManifest {
    schemaVersion?: number;
    kind: MrtaPackKind;
    hymnalId: string;
    language?: string;
    name?: string;
    version?: number;
    variant?: HymnalAudioVariant;
}

export interface MrtaPackInstallResult {
    success: boolean;
    canceled?: boolean;
    error?: string;
    kind?: MrtaPackKind;
    hymnalId?: string;
    language?: string;
    name?: string;
    lyricsInstalled?: boolean;
    audioInstalled?: boolean;
    audioVariant?: HymnalAudioVariant;
    trackCount?: number;
    installedBiblePaths?: string[];
    installedHymnalsCount?: number;
}

export interface MrtaPackProgressEvent {
    packId: string;
    phase: 'downloading' | 'verifying' | 'extracting' | 'done' | 'error' | 'canceled';
    percent: number;
    bytesReceived: number;
    totalBytes: number;
    speedBytesPerSec?: number;
    error?: string;
}

const activePackDownloads = new Map<string, AbortController>();

function emitPackProgress(getMainWindow: () => BrowserWindow | null, payload: MrtaPackProgressEvent): void {
    const win = getMainWindow();
    if (win && !win.isDestroyed()) {
        win.webContents.send('hymnal-packs:progress', payload);
    }
}

async function detectPackManifest(extractDir: string, fallbackId?: string, fallbackLang?: string): Promise<{
    manifest: MrtaPackManifest;
    lyricsSrcDir: string | null;
    audioSrcDir: string | null;
}> {
    const packJsonPath = path.join(extractDir, 'pack.json');
    let parsed: Partial<MrtaPackManifest> | null = null;

    if (fs.existsSync(packJsonPath)) {
        const raw = await fs.promises.readFile(packJsonPath, 'utf-8');
        parsed = JSON.parse(raw) as Partial<MrtaPackManifest>;
    }

    const lyricsSubdir = path.join(extractDir, 'lyrics');
    const audioSubdir = path.join(extractDir, 'audio');
    const hasLyricsSubdir = fs.existsSync(path.join(lyricsSubdir, 'hymnal.json'));
    const hasRootHymnal = fs.existsSync(path.join(extractDir, 'hymnal.json'));
    const lyricsSrcDir = hasLyricsSubdir ? lyricsSubdir : (hasRootHymnal ? extractDir : null);

    let audioSrcDir: string | null = null;
    if (fs.existsSync(audioSubdir)) {
        const stats = await computeDirStats(audioSubdir);
        if (stats.oggCount > 0) audioSrcDir = audioSubdir;
    }
    if (!audioSrcDir) {
        const rootStats = await computeDirStats(extractDir);
        if (rootStats.oggCount > 0) audioSrcDir = extractDir;
    }

    let hymnalMeta: { id?: string; name?: string; language?: string; manifestVersion?: number } = {};
    if (lyricsSrcDir) {
        try {
            hymnalMeta = JSON.parse(await fs.promises.readFile(path.join(lyricsSrcDir, 'hymnal.json'), 'utf-8'));
        } catch {
            throw new Error('Invalid hymnal.json inside pack');
        }
    }

    const detectedKind: MrtaPackKind =
        parsed?.kind === 'lyrics' ||
            parsed?.kind === 'audio' ||
            parsed?.kind === 'bible' ||
            parsed?.kind === 'bundle' ||
            parsed?.kind === 'starter-pack'
            ? parsed.kind
            : (fs.existsSync(path.join(extractDir, 'hymnals')) || fs.existsSync(path.join(extractDir, 'bibles'))
                ? 'starter-pack'
                : (lyricsSrcDir && audioSrcDir ? 'bundle' : (lyricsSrcDir ? 'lyrics' : 'audio')));

    const resolvedId = sanitizeId(parsed?.hymnalId || hymnalMeta.id || fallbackId || (detectedKind === 'starter-pack' || detectedKind === 'bible' ? detectedKind : ''));
    if (!resolvedId) {
        throw new Error('Pack is missing a valid hymnalId');
    }

    return {
        manifest: {
            schemaVersion: parsed?.schemaVersion ?? 1,
            kind: detectedKind,
            hymnalId: resolvedId,
            language: sanitizeLanguage(parsed?.language || hymnalMeta.language || fallbackLang),
            name: parsed?.name || hymnalMeta.name || resolvedId,
            version: parsed?.version ?? hymnalMeta.manifestVersion ?? 1,
            variant: normalizeVariant(parsed?.variant),
        },
        lyricsSrcDir,
        audioSrcDir,
    };
}

/**
 * Unpacks one or more `.mrta` / `.zip` archives into a staging directory, reads `pack.json`
 * (or auto-detects legacy lyrics/audio layout), and atomically installs lyrics and/or audio.
 */
export interface MrtaInstallFilter {
    includeLyrics?: boolean;
    includeMinus?: boolean;
    includePlus?: boolean;
}

async function installUniversalMrtaArchives(
    archivePaths: string[],
    getMainWindow: () => BrowserWindow | null,
    options: { packId: string; fallbackHymnalId?: string; fallbackLanguage?: string; filter?: MrtaInstallFilter }
): Promise<MrtaPackInstallResult> {
    const allowLyrics = options.filter?.includeLyrics ?? true;
    const allowMinus = options.filter?.includeMinus ?? true;
    const allowPlus = options.filter?.includePlus ?? true;
    const stagingRoot = path.join(DOWNLOADED_HYMNALS_DIR, `.staging-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    const decryptedTmpPaths: string[] = [];

    try {
        await fs.promises.mkdir(stagingRoot, { recursive: true });
        emitPackProgress(getMainWindow, {
            packId: options.packId,
            phase: 'extracting',
            percent: 95,
            bytesReceived: 0,
            totalBytes: 0,
        });

        for (let i = 0; i < archivePaths.length; i++) {
            const archivePath = archivePaths[i];
            let zipToExtract = archivePath;
            if (await isMrtaContainer(archivePath)) {
                const decPath = path.join(stagingRoot, `dec-${i}.zip`);
                decryptedTmpPaths.push(decPath);
                await decryptMrtaToZip(archivePath, decPath);
                zipToExtract = decPath;
            }
            const extractTarget = path.join(stagingRoot, 'extracted');
            await extractZipStreaming(zipToExtract, extractTarget);
        }

        const extractDir = path.join(stagingRoot, 'extracted');
        const { manifest, lyricsSrcDir, audioSrcDir } = await detectPackManifest(
            extractDir,
            options.fallbackHymnalId,
            options.fallbackLanguage
        );

        let lyricsInstalled = false;
        let audioInstalled = false;
        let trackCount = 0;
        let installedBiblePaths: string[] = [];
        let installedHymnalsCount = 0;

        if (manifest.kind === 'bible' || manifest.kind === 'starter-pack') {
            installedBiblePaths = await extractBibleFilesFromDir(extractDir);
        }

        if (manifest.kind === 'starter-pack' && allowLyrics) {
            installedHymnalsCount = await installStarterPackHymnals(
                extractDir,
                sanitizeLanguage(manifest.language),
                swapDirAtomically
            );
            if (installedHymnalsCount > 0) lyricsInstalled = true;
        }

        if (allowLyrics && (manifest.kind === 'lyrics' || manifest.kind === 'bundle') && lyricsSrcDir) {
            const safeLang = sanitizeLanguage(manifest.language);
            const targetLyricsDir = path.resolve(DOWNLOADED_HYMNALS_DIR, safeLang, manifest.hymnalId);
            const baseResolved = path.resolve(DOWNLOADED_HYMNALS_DIR) + path.sep;
            if (!targetLyricsDir.startsWith(baseResolved)) {
                throw new Error('Unsafe hymnal destination path');
            }
            // Validate manifest has hymns array before committing
            const hJson = JSON.parse(await fs.promises.readFile(path.join(lyricsSrcDir, 'hymnal.json'), 'utf-8'));
            if (!hJson || typeof hJson.id !== 'string' || !Array.isArray(hJson.hymns) || hJson.hymns.length === 0) {
                throw new Error('hymnal.json is missing hymns list');
            }
            await swapDirAtomically(lyricsSrcDir, targetLyricsDir);
            // Prune any legacy sibling folder (e.g. Cyrillic migrated copy) with the same hymnal id
            try {
                const langDir = path.resolve(DOWNLOADED_HYMNALS_DIR, safeLang);
                const siblings = await fs.promises.readdir(langDir, { withFileTypes: true });
                for (const entry of siblings) {
                    if (!entry.isDirectory() || entry.name === manifest.hymnalId) continue;
                    const sibDir = path.join(langDir, entry.name);
                    const sibJsonPath = path.join(sibDir, 'hymnal.json');
                    if (!fs.existsSync(sibJsonPath)) continue;
                    const sibJson = JSON.parse(await fs.promises.readFile(sibJsonPath, 'utf-8'));
                    if (sibJson?.id === manifest.hymnalId) {
                        await fs.promises.rm(sibDir, { recursive: true, force: true }).catch(() => {});
                    }
                }
            } catch { /* non-fatal cleanup */ }
            lyricsInstalled = true;
        }

        if ((manifest.kind === 'audio' || manifest.kind === 'bundle') && audioSrcDir) {
            const variant = normalizeVariant(manifest.variant);
            if (variant === 'plus' ? allowPlus : allowMinus) {
                const packKey = resolvePackKey(manifest.hymnalId, variant);
                const audioRoot = getAudioRootDir();
                const targetAudioDir = path.resolve(audioRoot, packKey);
                const stats = await computeDirStats(audioSrcDir);
                if (stats.oggCount === 0) throw new Error('Audio pack contains no audio tracks');
                const meta = { hymnalId: manifest.hymnalId, variant, packKey, version: manifest.version ?? 1, trackCount: stats.oggCount, installedAt: new Date().toISOString() };
                await fs.promises.writeFile(path.join(audioSrcDir, 'pack-meta.json'), JSON.stringify(meta, null, 2), 'utf-8');
                await swapDirAtomically(audioSrcDir, targetAudioDir);
                audioInstalled = true;
                trackCount = stats.oggCount;
            }
        }

        if (!lyricsInstalled && !audioInstalled && installedBiblePaths.length === 0) {
            throw new Error(options.filter
                ? 'В выбранном пакете .mrta нет отмеченных компонентов'
                : 'Archive does not contain a valid hymnal, Bible (.SQLite3), or audio tracks');
        }

        emitPackProgress(getMainWindow, {
            packId: options.packId,
            phase: 'done',
            percent: 100,
            bytesReceived: 0,
            totalBytes: 0,
        });

        return {
            success: true,
            kind: manifest.kind,
            hymnalId: manifest.hymnalId,
            language: manifest.language,
            name: manifest.name,
            lyricsInstalled,
            audioInstalled,
            audioVariant: audioInstalled ? normalizeVariant(manifest.variant) : undefined,
            trackCount: audioInstalled ? trackCount : undefined,
            installedBiblePaths: installedBiblePaths.length > 0 ? installedBiblePaths : undefined,
            installedHymnalsCount: installedHymnalsCount > 0 ? installedHymnalsCount : undefined,
        };
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        emitPackProgress(getMainWindow, {
            packId: options.packId,
            phase: 'error',
            percent: 0,
            bytesReceived: 0,
            totalBytes: 0,
            error: message,
        });
        return { success: false, error: message };
    } finally {
        for (const p of decryptedTmpPaths) {
            await fs.promises.unlink(p).catch(() => { });
        }
        await fs.promises.rm(stagingRoot, { recursive: true, force: true }).catch(() => { });
    }
}

export function registerHymnalPackHandlers(getMainWindow: () => BrowserWindow | null): void {
    ipcMain.handle('hymnal-packs:fetch-catalog', async (
        _event,
        params: { url: string; etag?: string }
    ): Promise<{ ok: boolean; status: number; notModified?: boolean; data?: unknown; etag?: string; error?: string }> => {
        if (!isAllowedRemoteUrl(params.url)) {
            return { ok: false, status: 400, error: 'Blocked remote URL outside allowlist' };
        }
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        try {
            const headers: Record<string, string> = { Accept: 'application/json' };
            if (params.etag) headers['If-None-Match'] = params.etag;
            const res = await fetch(params.url, { headers, signal: controller.signal, redirect: 'follow' });
            if (res.status === 304) {
                return { ok: true, status: 304, notModified: true, etag: params.etag };
            }
            if (!res.ok) {
                return { ok: false, status: res.status, error: `HTTP ${res.status}` };
            }
            const data = await res.json();
            return {
                ok: true,
                status: res.status,
                data,
                etag: res.headers.get('etag') || undefined,
            };
        } catch (err) {
            return { ok: false, status: 0, error: err instanceof Error ? err.message : String(err) };
        } finally {
            clearTimeout(timeout);
        }
    });

    ipcMain.handle('hymnal-packs:download-pack', async (
        _event,
        params: {
            hymnalId: string;
            language?: string;
            url?: string;
            expectedSha256?: string;
            expectedBytes?: number;
            parts?: DownloadPartSpec[];
        }
    ): Promise<MrtaPackInstallResult> => {
        const safeId = sanitizeId(params.hymnalId);
        const packId = `lyrics:${safeId}`;
        const parts: DownloadPartSpec[] = (params.parts && params.parts.length > 0)
            ? params.parts
            : (params.url ? [{ url: params.url, sha256: params.expectedSha256, sizeBytes: params.expectedBytes }] : []);

        if (!safeId || parts.length === 0) return { success: false, error: 'Invalid parameters' };
        if (activePackDownloads.has(packId)) return { success: false, error: 'Download already in progress' };

        await fs.promises.mkdir(DOWNLOADED_HYMNALS_DIR, { recursive: true });
        const totalExpectedBytes = parts.reduce((sum, p) => sum + (p.sizeBytes || 0), 0) || params.expectedBytes || 0;
        const requiredBytes = Math.max(totalExpectedBytes, 10 * 1024 * 1024) * 2;
        const space = await checkFreeDiskSpace(DOWNLOADED_HYMNALS_DIR, requiredBytes);
        if (!space.ok) {
            return { success: false, error: 'Insufficient disk space' };
        }

        const partFiles: string[] = [];
        const controller = new AbortController();
        activePackDownloads.set(packId, controller);

        try {
            let totalBytes = totalExpectedBytes;
            let bytesReceived = 0;
            let lastEmit = Date.now();
            let lastEmitBytes = 0;

            const emitDl = () => {
                const now = Date.now();
                const dtMs = now - lastEmit;
                if (dtMs >= 150) {
                    const speedBytesPerSec = Math.round(((bytesReceived - lastEmitBytes) * 1000) / Math.max(1, dtMs));
                    lastEmit = now;
                    lastEmitBytes = bytesReceived;
                    const percent = totalBytes > 0 ? Math.min(90, Math.round((bytesReceived / totalBytes) * 90)) : 0;
                    emitPackProgress(getMainWindow, {
                        packId,
                        phase: 'downloading',
                        percent,
                        bytesReceived,
                        totalBytes,
                        speedBytesPerSec,
                    });
                }
            };

            for (let i = 0; i < parts.length; i++) {
                const spec = parts[i];
                const partPath = path.join(DOWNLOADED_HYMNALS_DIR, `.${safeId}.part${i + 1}.mrta`);
                partFiles.push(partPath);
                await downloadRemoteFile(
                    spec.url,
                    partPath,
                    spec.sizeBytes || 0,
                    controller.signal,
                    (delta, resolvedSize) => {
                        if (resolvedSize && parts.length === 1 && resolvedSize > totalBytes) {
                            totalBytes = resolvedSize;
                        }
                        bytesReceived += delta;
                        emitDl();
                    }
                );

                if (spec.sha256) {
                    emitPackProgress(getMainWindow, {
                        packId,
                        phase: 'verifying',
                        percent: 92,
                        bytesReceived,
                        totalBytes,
                    });
                    const actualSha = await computeFileSha256(partPath);
                    if (actualSha.toLowerCase() !== spec.sha256.toLowerCase()) {
                        throw new Error('Checksum mismatch (archive corrupted during download)');
                    }
                }
            }

            return await installUniversalMrtaArchives(partFiles, getMainWindow, {
                packId,
                fallbackHymnalId: safeId,
                fallbackLanguage: params.language,
            });
        } catch (err) {
            const isAbort = err instanceof Error && err.name === 'AbortError';
            const message = isAbort ? 'Canceled' : (err instanceof Error ? err.message : String(err));
            emitPackProgress(getMainWindow, {
                packId,
                phase: isAbort ? 'canceled' : 'error',
                percent: 0,
                bytesReceived: 0,
                totalBytes: 0,
                error: isAbort ? undefined : message,
            });
            return { success: false, canceled: isAbort, error: isAbort ? undefined : message };
        } finally {
            activePackDownloads.delete(packId);
            for (const pf of partFiles) {
                await fs.promises.unlink(pf).catch(() => { });
            }
        }
    });

    ipcMain.handle('hymnal-packs:cancel-download', (_event, hymnalId: string) => {
        const packId = `lyrics:${sanitizeId(hymnalId)}`;
        const controller = activePackDownloads.get(packId);
        if (controller) {
            controller.abort();
            return true;
        }
        return false;
    });

    ipcMain.handle('hymnal-packs:install-from-file', async (_event, filter?: MrtaInstallFilter): Promise<MrtaPackInstallResult> => {
        const win = getMainWindow();
        const picked = await dialog.showOpenDialog(win!, {
            title: 'Выберите пакет сборника (.mrta / .zip)',
            filters: [{ name: 'Mirato Content Pack', extensions: ['mrta', 'zip'] }],
            properties: ['openFile', 'multiSelections'],
        });
        if (picked.canceled || picked.filePaths.length === 0) {
            return { success: false, canceled: true };
        }
        return await installUniversalMrtaArchives(picked.filePaths, getMainWindow, {
            packId: 'local-file',
            filter,
        });
    });

    ipcMain.handle('hymnal-packs:remove-downloaded', async (_event, hymnalId: string, language?: string) => {
        try {
            const safeId = sanitizeId(hymnalId);
            if (!safeId) return { success: false };
            if (language) {
                const target = assertPathInside(path.join(DOWNLOADED_HYMNALS_DIR, sanitizeLanguage(language), safeId), [DOWNLOADED_HYMNALS_DIR]);
                if (fs.existsSync(target)) {
                    await fs.promises.rm(target, { recursive: true, force: true });
                    return { success: true };
                }
            }
            // Fallback: scan language folders in DOWNLOADED_HYMNALS_DIR
            if (fs.existsSync(DOWNLOADED_HYMNALS_DIR)) {
                const langs = await fs.promises.readdir(DOWNLOADED_HYMNALS_DIR, { withFileTypes: true });
                for (const l of langs) {
                    if (!l.isDirectory()) continue;
                    const candidate = assertPathInside(path.join(DOWNLOADED_HYMNALS_DIR, l.name, safeId), [DOWNLOADED_HYMNALS_DIR]);
                    if (fs.existsSync(candidate)) {
                        await fs.promises.rm(candidate, { recursive: true, force: true });
                        return { success: true };
                    }
                }
            }
            return { success: false };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : String(err) };
        }
    });
}
