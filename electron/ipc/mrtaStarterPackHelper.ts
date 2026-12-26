import path from 'path';
import fs from 'fs';
import { DOWNLOADED_BIBLES_DIR, DOWNLOADED_HYMNALS_DIR } from './hymnDirectories';
import { sanitizeId } from './hymnalAudioPackUtils';
import { copyDirSafe } from './pathSecurity';

function sanitizeFileName(name: string): string {
    return path.basename(name).replace(/[^a-zA-Z0-9._+-]/g, '_');
}

export function sanitizeLanguage(lang?: string): string {
    const cleaned = (lang || 'ru').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 8);
    return cleaned || 'ru';
}

const TRANSIENT_FS_ERRORS = new Set(['EBUSY', 'EPERM', 'EACCES']);
const RETRY_DELAYS_MS = [100, 200, 400, 800, 1200];

async function renameWithWindowsRetry(src: string, dest: string): Promise<void> {
    let lastErr: unknown;
    for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
        try {
            await fs.promises.rename(src, dest);
            return;
        } catch (err) {
            const code = (err as NodeJS.ErrnoException)?.code;
            if (code === 'EXDEV') {
                // Cross-drive move (e.g. USB D:\ -> C:\ on Windows)
                await copyDirSafe(src, dest);
                await fs.promises.rm(src, { recursive: true, force: true }).catch(() => {});
                return;
            }
            lastErr = err;
            if (!code || !TRANSIENT_FS_ERRORS.has(code) || attempt === RETRY_DELAYS_MS.length) {
                throw err;
            }
            await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt]));
        }
    }
    throw lastErr;
}

export async function swapDirAtomically(srcDir: string, finalDir: string): Promise<void> {
    await fs.promises.mkdir(path.dirname(finalDir), { recursive: true });
    const backupDir = `${finalDir}.bak-${Date.now()}`;
    try {
        if (fs.existsSync(finalDir)) {
            await renameWithWindowsRetry(finalDir, backupDir);
        }
        await renameWithWindowsRetry(srcDir, finalDir);
        if (fs.existsSync(backupDir)) {
            await fs.promises.rm(backupDir, { recursive: true, force: true }).catch(() => {});
        }
    } catch (err) {
        if (!fs.existsSync(finalDir) && fs.existsSync(backupDir)) {
            await renameWithWindowsRetry(backupDir, finalDir).catch(() => {});
        }
        throw err;
    }
}

function sanitizeLang(lang?: string): string {
    return sanitizeLanguage(lang);
}

/**
 * Extracts any `.SQLite3` / `.sqlite3` Bible module files found at the archive root
 * or inside a `bibles/` subdirectory into `userData/downloaded-bibles/`.
 */
export async function extractBibleFilesFromDir(extractDir: string): Promise<string[]> {
    const installedPaths: string[] = [];
    const candidateDirs = [path.join(extractDir, 'bibles'), extractDir];
    await fs.promises.mkdir(DOWNLOADED_BIBLES_DIR, { recursive: true });
    const seen = new Set<string>();

    for (const dir of candidateDirs) {
        if (!fs.existsSync(dir)) continue;
        const entries = await fs.promises.readdir(dir, { withFileTypes: true });
        for (const entry of entries) {
            if (!entry.isFile()) continue;
            if (!/\.sqlite3$/i.test(entry.name)) continue;
            const safeName = sanitizeFileName(entry.name);
            if (seen.has(safeName)) continue;
            seen.add(safeName);
            const destPath = path.join(DOWNLOADED_BIBLES_DIR, safeName);
            await fs.promises.copyFile(path.join(dir, entry.name), destPath);
            installedPaths.push(destPath);
        }
    }

    return installedPaths;
}

/**
 * Installs multiple hymnal directories from a `starter-pack` archive's `hymnals/` folder
 * into `userData/Hymnals/downloaded/<lang>/<hymnalId>/`.
 */
export async function installStarterPackHymnals(
    extractDir: string,
    defaultLang: string,
    swapDirAtomically: (srcDir: string, finalDir: string) => Promise<void>
): Promise<number> {
    const hymnalsRoot = path.join(extractDir, 'hymnals');
    if (!fs.existsSync(hymnalsRoot)) return 0;

    const baseResolved = path.resolve(DOWNLOADED_HYMNALS_DIR) + path.sep;
    let count = 0;

    async function walk(dir: string, depth: number) {
        if (depth > 3) return;
        const manifestPath = path.join(dir, 'hymnal.json');
        if (fs.existsSync(manifestPath)) {
            try {
                const raw = JSON.parse(await fs.promises.readFile(manifestPath, 'utf-8')) as {
                    id?: string;
                    language?: string;
                    hymns?: unknown[];
                };
                const safeId = sanitizeId(raw.id || path.basename(dir));
                const safeLang = sanitizeLang(raw.language || defaultLang);
                if (!safeId || !Array.isArray(raw.hymns) || raw.hymns.length === 0) return;
                const targetDir = path.resolve(DOWNLOADED_HYMNALS_DIR, safeLang, safeId);
                if (!targetDir.startsWith(baseResolved)) return;
                await swapDirAtomically(dir, targetDir);
                count++;
                return;
            } catch {
                return;
            }
        }
        const entries = await fs.promises.readdir(dir, { withFileTypes: true });
        for (const e of entries) {
            if (e.isDirectory()) {
                await walk(path.join(dir, e.name), depth + 1);
            }
        }
    }

    await walk(hymnalsRoot, 0);
    return count;
}
