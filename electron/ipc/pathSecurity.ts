import { app } from 'electron';
import path from 'path';
import fs from 'fs';
import os from 'os';

const SENSITIVE_DIR_SEGMENTS = new Set(['.ssh', '.aws', '.gnupg', '.kube', '.docker']);
const SENSITIVE_SYSTEM_PREFIXES = [
    '/etc',
    '/private/etc',
    '/System',
    '/var/db',
    'c:\\windows\\system32',
    'c:\\windows\\syswow64',
];

export const ALLOWED_REMOTE_HOSTS = new Set([
    'github.com',
    'raw.githubusercontent.com',
    'objects.githubusercontent.com',
    'release-assets.githubusercontent.com',
    'github-releases.githubusercontent.com',
    'codeload.github.com',
]);

const authorizedUserRoots = new Set<string>();
let rootsLoaded = false;

function getAuthorizedRootsFile(): string | null {
    try {
        if (!app || typeof app.getPath !== 'function') return null;
        return path.join(app.getPath('userData'), 'authorized-roots.json');
    } catch {
        return null;
    }
}

function loadAuthorizedRootsOnce(): void {
    if (rootsLoaded) return;
    rootsLoaded = true;
    const filePath = getAuthorizedRootsFile();
    if (!filePath || !fs.existsSync(filePath)) return;
    try {
        const raw = fs.readFileSync(filePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
            for (const entry of parsed) {
                if (typeof entry === 'string' && entry.trim()) {
                    authorizedUserRoots.add(path.resolve(entry));
                }
            }
        }
    } catch {
        // Ignore corrupted roots file
    }
}

function persistAuthorizedRoots(): void {
    const filePath = getAuthorizedRootsFile();
    if (!filePath) return;
    try {
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        fs.writeFileSync(filePath, JSON.stringify(Array.from(authorizedUserRoots)), 'utf8');
    } catch {
        // Ignore persistence errors
    }
}

export function registerAuthorizedRoot(dirOrFilePath: string): void {
    if (!dirOrFilePath || typeof dirOrFilePath !== 'string') return;
    loadAuthorizedRootsOnce();
    const resolved = path.resolve(dirOrFilePath);
    if (isSensitiveSystemPath(resolved)) return;
    const rootToAdd = fs.existsSync(resolved) && fs.statSync(resolved).isFile()
        ? path.dirname(resolved)
        : resolved;
    if (!authorizedUserRoots.has(rootToAdd)) {
        authorizedUserRoots.add(rootToAdd);
        persistAuthorizedRoots();
    }
}

function normalizeForCompare(p: string): string {
    const resolved = path.resolve(p).normalize('NFC');
    return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

export function isSensitiveSystemPath(targetPath: string): boolean {
    const norm = normalizeForCompare(targetPath);
    const lower = norm.toLowerCase();
    for (const prefix of SENSITIVE_SYSTEM_PREFIXES) {
        const normPrefix = prefix.toLowerCase();
        if (lower === normPrefix || lower.startsWith(normPrefix + path.sep) || lower.startsWith(normPrefix + '/')) {
            return true;
        }
    }
    const segments = norm.split(/[\\/]+/);
    return segments.some((seg) => SENSITIVE_DIR_SEGMENTS.has(seg.toLowerCase()));
}

export function isPathInside(targetPath: string, rootDir: string): boolean {
    if (!targetPath || !rootDir) return false;
    const normTarget = normalizeForCompare(targetPath);
    const normRoot = normalizeForCompare(rootDir);
    if (normTarget === normRoot) return true;
    const prefix = normRoot.endsWith(path.sep) ? normRoot : normRoot + path.sep;
    return normTarget.startsWith(prefix);
}

export function assertPathInside(targetPath: string, allowedRoots: string[]): string {
    if (!targetPath || typeof targetPath !== 'string') {
        throw new Error('Invalid file path');
    }
    const resolved = path.resolve(targetPath);
    if (isSensitiveSystemPath(resolved)) {
        throw new Error(`Access denied to sensitive path: ${resolved}`);
    }
    const allowed = allowedRoots.some((root) => root && isPathInside(resolved, root));
    if (!allowed) {
        throw new Error(`Path outside allowed directories: ${resolved}`);
    }
    return resolved;
}

const WIN_RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;

export function sanitizeFilename(name: string): string {
    if (!name || typeof name !== 'string') {
        throw new Error('Invalid filename');
    }
    const base = path.basename(name.replace(/\0/g, ''));
    if (!base || base === '.' || base === '..') {
        throw new Error(`Unsafe filename: ${name}`);
    }
    // Strip Windows-forbidden characters (< > : " / \ | ? * and control chars) and trailing dots/spaces
    const cleaned = base
        .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
        .replace(/[. ]+$/, '');
    if (!cleaned || cleaned === '.' || cleaned === '..') {
        throw new Error(`Unsafe filename: ${name}`);
    }
    return WIN_RESERVED_NAMES.test(cleaned) ? `_${cleaned}` : cleaned;
}

export function getAllowedMediaRoots(): string[] {
    loadAuthorizedRootsOnce();
    const roots = new Set<string>(authorizedUserRoots);

    const safeAppPaths: Array<Parameters<typeof app.getPath>[0]> = [
        'userData',
        'temp',
        'documents',
        'downloads',
        'desktop',
        'pictures',
        'music',
        'videos',
    ];
    for (const key of safeAppPaths) {
        try {
            if (app && typeof app.getPath === 'function') {
                const p = app.getPath(key);
                if (p) roots.add(path.resolve(p));
            }
        } catch {
            // Some OS profiles lack optional folders (e.g. headless Linux)
        }
    }

    try {
        if (app && typeof app.getPath === 'function') {
            const userData = app.getPath('userData');
            if (userData) {
                roots.add(path.resolve(path.dirname(userData), 'ekklesienter'));
            }
        }
    } catch { /* ignore */ }

    try {
        if (app && typeof app.getAppPath === 'function') {
            roots.add(path.resolve(app.getAppPath()));
        }
    } catch { /* ignore */ }

    if (process.resourcesPath) {
        roots.add(path.resolve(process.resourcesPath));
    }

    const tmpDir = os.tmpdir();
    if (tmpDir) roots.add(path.resolve(tmpDir));

    return Array.from(roots);
}

export function isPathAllowed(targetPath: string, extraRoots: string[] = []): boolean {
    if (!targetPath || typeof targetPath !== 'string') return false;
    const resolved = path.resolve(targetPath);
    if (isSensitiveSystemPath(resolved)) return false;
    const roots = [...getAllowedMediaRoots(), ...extraRoots];
    return roots.some((root) => root && isPathInside(resolved, root));
}

export function isAllowedRemoteUrl(rawUrl: string): boolean {
    if (!rawUrl || typeof rawUrl !== 'string') return false;
    try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol !== 'https:') return false;
        return ALLOWED_REMOTE_HOSTS.has(parsed.hostname.toLowerCase());
    } catch {
        return false;
    }
}

export function validateArchiveEntries(entries: string[], destDir: string): void {
    const destRoot = normalizeForCompare(destDir);
    const destPrefix = destRoot.endsWith(path.sep) ? destRoot : destRoot + path.sep;

    for (const rawEntry of entries) {
        const entry = rawEntry.replace(/\r/g, '').trim();
        if (!entry || entry === '.' || entry === './') continue;
        if (entry.startsWith('/') || entry.startsWith('\\') || /^[a-zA-Z]:/.test(entry)) {
            throw new Error(`Zip Slip detected (absolute path): ${entry}`);
        }
        const segments = entry.split(/[\\/]+/);
        if (segments.includes('..')) {
            throw new Error(`Zip Slip detected (parent traversal): ${entry}`);
        }
        const resolved = normalizeForCompare(path.resolve(destDir, entry));
        if (resolved !== destRoot && !resolved.startsWith(destPrefix)) {
            throw new Error(`Zip Slip detected (escapes destination): ${entry}`);
        }
    }
}

/**
 * Safe recursive directory copy without `fs.promises.cp` / `fs.cpSync`
 * (avoids Electron 40 Windows ASAR-patched fs crash 0xc0000409).
 */
export async function copyDirSafe(src: string, dest: string): Promise<void> {
    const st = await fs.promises.stat(src);
    if (!st.isDirectory()) {
        await fs.promises.mkdir(path.dirname(dest), { recursive: true });
        await fs.promises.copyFile(src, dest);
        return;
    }
    await fs.promises.mkdir(dest, { recursive: true });
    const entries = await fs.promises.readdir(src, { withFileTypes: true });
    for (const entry of entries) {
        const srcPath = path.join(src, entry.name);
        const destPath = path.join(dest, entry.name);
        if (entry.isDirectory()) {
            await copyDirSafe(srcPath, destPath);
        } else if (entry.isFile()) {
            await fs.promises.copyFile(srcPath, destPath);
        }
    }
}
