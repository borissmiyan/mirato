import { app, clipboard, dialog, ipcMain, ShareMenu, shell, BrowserWindow } from 'electron';
import { execFile } from 'child_process';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { assertPathInside, getAllowedMediaRoots, registerAuthorizedRoot, sanitizeFilename } from './pathSecurity';

const BACKUP_FILENAME_RE = /^(?:mirato|deck-ce)-backup-[\w-]+\.json$/;

function isBackupFilename(name: string): boolean {
    return BACKUP_FILENAME_RE.test(name);
}

function extractBackupTimestampKey(name: string): string {
    return name.replace(/^(?:mirato|deck-ce)-backup-/, '');
}

export function registerFileSystemHandlers(getMainWindow: () => BrowserWindow | null) {
    ipcMain.handle('select-file', async (_event, options) => {
        try {
            const mainWindow = getMainWindow();
            const result = await dialog.showOpenDialog(mainWindow!, {
                properties: ['openFile'],
                filters: [
                    { name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'gif', 'svg', 'webp'] }
                ],
                ...options
            });
            
            if (result.canceled) return null;
            for (const fp of result.filePaths) {
                registerAuthorizedRoot(fp);
            }
            return result.filePaths;
        } catch (error) {
            console.error('IPC: select-file error:', error);
            return null;
        }
    });

    ipcMain.handle('select-folder', async () => {
        try {
            const mainWindow = getMainWindow();
            const result = await dialog.showOpenDialog(mainWindow!, {
                properties: ['openDirectory']
            });
            if (result.filePaths[0]) {
                registerAuthorizedRoot(result.filePaths[0]);
            }
            return result.filePaths[0];
        } catch (error) {
            console.error('IPC: select-folder error:', error);
            return null;
        }
    });

    ipcMain.handle('shell:show-item-in-folder', async (_event, fullPath: string) => {
        try {
            const safePath = assertPathInside(fullPath, getAllowedMediaRoots());
            if (fs.existsSync(safePath)) {
                shell.showItemInFolder(safePath);
                return true;
            }
            return false;
        } catch (error) {
            console.error('IPC: shell:show-item-in-folder error:', error);
            return false;
        }
    });

    ipcMain.handle('read-directory-recursive', async (_event, dirPath, customExtensions?: string[]) => {
        const safeRootDir = assertPathInside(dirPath, getAllowedMediaRoots());
        const IGNORED_DIRS = new Set([
            '.git', 'node_modules', '.Spotlight-V100', '.Trashes', '.fseventsd',
            '.DocumentRevisions-V100', '.TemporaryItems', 'Library', '$RECYCLE.BIN',
            'System Volume Information', 'Caches', '.cache'
        ]);

        const validExtensions = (Array.isArray(customExtensions) && customExtensions.length > 0)
            ? customExtensions.map(e => e.toLowerCase())
            : ['.jpg', '.jpeg', '.png', '.gif', '.svg', '.webp'];

        const results: string[] = [];
        const MAX_FILES = 2500;

        async function walk(dir: string, depth: number) {
            if (depth > 5 || results.length >= MAX_FILES) return;
            try {
                const dirents = await fs.promises.readdir(dir, { withFileTypes: true });
                for (const dirent of dirents) {
                    if (results.length >= MAX_FILES) break;
                    if (dirent.name.startsWith('.') || IGNORED_DIRS.has(dirent.name)) continue;

                    const fullPath = path.resolve(dir, dirent.name);
                    if (dirent.isDirectory()) {
                        await walk(fullPath, depth + 1);
                    } else if (dirent.isFile()) {
                        const ext = path.extname(dirent.name).toLowerCase();
                        if (validExtensions.includes(ext) || validExtensions.includes('*')) {
                            results.push(fullPath);
                        }
                    }
                }
            } catch {}
        }

        try {
            await walk(safeRootDir, 0);
            return results.map(f => ({
                id: crypto.randomUUID(),
                name: path.basename(f),
                url: `local-resource://localhost${f.startsWith('/') ? '' : '/'}${f}`
            }));
        } catch (err) {
            console.error('Error reading directory:', err);
            return [];
        }
    });

    ipcMain.handle('read-file-data', async (_event, filePath: string) => {
        try {
            const ext = path.extname(filePath).toLowerCase();
            const mimeMap: Record<string, string> = {
                '.png': 'image/png',
                '.jpg': 'image/jpeg',
                '.jpeg': 'image/jpeg',
                '.gif': 'image/gif',
                '.svg': 'image/svg+xml',
                '.webp': 'image/webp',
                '.mp3': 'audio/mpeg',
                '.ogg': 'audio/ogg',
                '.aac': 'audio/aac',
                '.wav': 'audio/wav',
                '.m4a': 'audio/mp4',
                '.mp4': 'video/mp4',
                '.webm': 'video/webm',
                '.mov': 'video/quicktime',
                '.mrt': 'application/zip',
                '.mrtp': 'application/zip',
                '.mrtmp': 'application/zip',
                '.mrtgl': 'application/zip',
                '.mrta': 'application/zip',
                '.zip': 'application/zip',
                '.ekt': 'application/zip',
                '.ektp': 'application/zip',
                '.ektmp': 'application/zip',
                '.ektgl': 'application/zip',
                '.sqlite3': 'application/x-sqlite3',
                '.sqlite': 'application/x-sqlite3',
                '.db': 'application/x-sqlite3',
                '.xml': 'application/xml',
                '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
            };

            const mimeType = mimeMap[ext];
            if (!mimeType) {
                console.warn(`[IPC:read-file-data] Blocked reading file with unsupported extension: ${ext}`);
                return null;
            }

            const buffer = await fs.promises.readFile(filePath);
            return {
                data: buffer,
                mimeType
            };
        } catch (error) {
            console.error('IPC: read-file-data error:', error);
            return null;
        }
    });

    ipcMain.handle('export:save-file', async (_event, { filename, data, title, filters }) => {
        try {
            const mainWindow = getMainWindow();
            const result = await dialog.showSaveDialog(mainWindow!, {
                title: title || 'Save File',
                defaultPath: filename,
                filters: filters || []
            });

            if (!result.canceled && result.filePath) {
                await fs.promises.writeFile(result.filePath, Buffer.from(data));
                return true;
            }
            return false;
        } catch (error) {
            console.error('IPC: export:save-file error:', error);
            return false;
        }
    });

    ipcMain.handle('export:save-collection', async (_event, { folderPath, files }) => {
        try {
            const safeFolder = assertPathInside(folderPath, getAllowedMediaRoots());
            for (const file of files) {
                const safeName = sanitizeFilename(file.filename);
                const filePath = assertPathInside(path.join(safeFolder, safeName), [safeFolder]);
                await fs.promises.writeFile(filePath, Buffer.from(file.data));
            }
            return true;
        } catch (error) {
            console.error('IPC: export:save-collection error:', error);
            return false;
        }
    });

    ipcMain.handle('get-file-stats', async (_event, filePath: string) => {
        try {
            const safePath = assertPathInside(filePath, getAllowedMediaRoots());
            const stats = await fs.promises.stat(safePath);
            return {
                size: stats.size,
                mtime: stats.mtimeMs
            };
        } catch {
            return null;
        }
    });

    ipcMain.handle('backup:save-snapshot', async (_event, data: string) => {
        try {
            const backupDir = path.join(app.getPath('userData'), 'backups');
            if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });

            const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
            const filename = sanitizeFilename(`mirato-backup-${timestamp}.json`);
            const filePath = assertPathInside(path.join(backupDir, filename), [backupDir]);
            await fs.promises.writeFile(filePath, data, 'utf8');

            const files = await fs.promises.readdir(backupDir);
            const backupFiles = files
                .filter(isBackupFilename)
                .sort((a, b) => extractBackupTimestampKey(b).localeCompare(extractBackupTimestampKey(a)));

            for (let i = 15; i < backupFiles.length; i++) {
                await fs.promises.unlink(path.join(backupDir, backupFiles[i])).catch(() => {});
            }
            return { success: true, path: filePath };
        } catch (err) {
            console.error('IPC: backup:save-snapshot error:', err);
            return { success: false, error: String(err) };
        }
    });

    ipcMain.handle('backup:list-snapshots', async () => {
        try {
            const backupDir = path.join(app.getPath('userData'), 'backups');
            if (!fs.existsSync(backupDir)) return [];

            const files = await fs.promises.readdir(backupDir);
            const backupFiles = files
                .filter(isBackupFilename)
                .sort((a, b) => extractBackupTimestampKey(b).localeCompare(extractBackupTimestampKey(a)));

            const snapshots: Array<{
                filename: string;
                size: number;
                mtimeMs: number;
                createdAt: string;
                servicesCount: number;
                presentationsCount: number;
                audioScopesCount: number;
            }> = [];

            for (const filename of backupFiles) {
                const fullPath = path.join(backupDir, filename);
                try {
                    const stats = await fs.promises.stat(fullPath);
                    const raw = await fs.promises.readFile(fullPath, 'utf8');
                    const parsed = JSON.parse(raw) as {
                        createdAt?: string;
                        tables?: {
                            serviceFiles?: unknown[];
                            presentationFiles?: unknown[];
                            audioScopes?: unknown[];
                        };
                    };
                    snapshots.push({
                        filename,
                        size: stats.size,
                        mtimeMs: stats.mtimeMs,
                        createdAt: parsed.createdAt || new Date(stats.mtimeMs).toISOString(),
                        servicesCount: Array.isArray(parsed.tables?.serviceFiles) ? parsed.tables.serviceFiles.length : 0,
                        presentationsCount: Array.isArray(parsed.tables?.presentationFiles) ? parsed.tables.presentationFiles.length : 0,
                        audioScopesCount: Array.isArray(parsed.tables?.audioScopes) ? parsed.tables.audioScopes.length : 0,
                    });
                } catch {
                    // Skip unreadable or corrupted snapshot files
                }
            }
            return snapshots;
        } catch (err) {
            console.error('IPC: backup:list-snapshots error:', err);
            return [];
        }
    });

    ipcMain.handle('backup:read-snapshot', async (_event, filename: string) => {
        try {
            if (typeof filename !== 'string' || !isBackupFilename(filename)) {
                return { success: false, error: 'Invalid backup filename' };
            }
            const backupDir = path.join(app.getPath('userData'), 'backups');
            const safeName = sanitizeFilename(filename);
            const fullPath = assertPathInside(path.join(backupDir, safeName), [backupDir]);
            if (!fs.existsSync(fullPath)) {
                return { success: false, error: 'Backup file not found' };
            }
            const data = await fs.promises.readFile(fullPath, 'utf8');
            return { success: true, data };
        } catch (err) {
            console.error('IPC: backup:read-snapshot error:', err);
            return { success: false, error: String(err) };
        }
    });

    ipcMain.handle('backup:reveal-snapshot', async (_event, filename: string) => {
        try {
            if (typeof filename !== 'string' || !isBackupFilename(filename)) {
                return false;
            }
            const fullPath = path.join(app.getPath('userData'), 'backups', filename);
            if (!fs.existsSync(fullPath)) return false;
            shell.showItemInFolder(fullPath);
            return true;
        } catch (err) {
            console.error('IPC: backup:reveal-snapshot error:', err);
            return false;
        }
    });

    ipcMain.handle('backup:open-folder', async () => {
        try {
            const backupDir = path.join(app.getPath('userData'), 'backups');
            if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
            await shell.openPath(backupDir);
            return true;
        } catch (err) {
            console.error('IPC: backup:open-folder error:', err);
            return false;
        }
    });

    ipcMain.handle('backup:export-snapshot', async (_event, filename: string) => {
        try {
            if (typeof filename !== 'string' || !isBackupFilename(filename)) {
                return { success: false, canceled: false, error: 'Invalid backup filename' };
            }
            const srcPath = path.join(app.getPath('userData'), 'backups', filename);
            if (!fs.existsSync(srcPath)) {
                return { success: false, canceled: false, error: 'Backup file not found' };
            }
            const mainWindow = getMainWindow();
            const result = await dialog.showSaveDialog(mainWindow!, {
                title: 'Сохранить копию бэкапа',
                defaultPath: filename,
                filters: [{ name: 'Mirato Backup (.json)', extensions: ['json'] }],
            });
            if (result.canceled || !result.filePath) {
                return { success: false, canceled: true };
            }
            await fs.promises.copyFile(srcPath, result.filePath);
            return { success: true, canceled: false, path: result.filePath };
        } catch (err) {
            console.error('IPC: backup:export-snapshot error:', err);
            return { success: false, canceled: false, error: String(err) };
        }
    });

    // @harness-ignore: darwin-silent-copy (backup:share-snapshot uses dialog.showSaveDialog on Windows/Linux, not media compression)
    ipcMain.handle('backup:share-snapshot', async (_event, filename: string) => {
        try {
            if (typeof filename !== 'string' || !isBackupFilename(filename)) {
                return { success: false, error: 'Invalid backup filename' };
            }
            const srcPath = path.join(app.getPath('userData'), 'backups', filename);
            if (!fs.existsSync(srcPath)) {
                return { success: false, error: 'Backup file not found' };
            }
            const mainWindow = getMainWindow();
            if (process.platform === 'darwin') {
                const shareMenu = new ShareMenu({ filePaths: [srcPath] });
                shareMenu.popup({ window: mainWindow ?? undefined });
                return { success: true, mode: 'share-menu' };
            }
            const result = await dialog.showSaveDialog(mainWindow!, {
                title: 'Сохранить копию бэкапа',
                defaultPath: filename,
                filters: [{ name: 'Mirato Backup (.json)', extensions: ['json'] }],
            });
            if (result.canceled || !result.filePath) {
                return { success: false, canceled: true };
            }
            await fs.promises.copyFile(srcPath, result.filePath);
            return { success: true, mode: 'save-dialog', path: result.filePath };
        } catch (err) {
            console.error('IPC: backup:share-snapshot error:', err);
            return { success: false, error: String(err) };
        }
    });

    ipcMain.handle('backup:copy-snapshot', async (_event, filename: string) => {
        try {
            if (typeof filename !== 'string' || !isBackupFilename(filename)) {
                return { success: false, error: 'Invalid backup filename' };
            }
            const backupDir = path.join(app.getPath('userData'), 'backups');
            const safeName = sanitizeFilename(filename);
            const srcPath = assertPathInside(path.join(backupDir, safeName), [backupDir]);
            if (!fs.existsSync(srcPath)) {
                return { success: false, error: 'Backup file not found' };
            }

            if (process.platform === 'darwin') {
                await new Promise<void>((resolve, reject) => {
                    execFile(
                        'osascript',
                        ['-e', 'on run argv\nset the clipboard to (POSIX file (item 1 of argv))\nend run', srcPath],
                        (err) => (err ? reject(err) : resolve())
                    );
                });
                return { success: true };
            }

            if (process.platform === 'win32') {
                await new Promise<void>((resolve, reject) => {
                    execFile(
                        'powershell',
                        ['-NoProfile', '-Command', 'Set-Clipboard -LiteralPath $args[0]', srcPath],
                        (err) => (err ? reject(err) : resolve())
                    );
                });
                return { success: true };
            }

            clipboard.writeText(srcPath);
            return { success: true };
        } catch (err) {
            console.error('IPC: backup:copy-snapshot error:', err);
            return { success: false, error: String(err) };
        }
    });

    ipcMain.handle('backup:delete-snapshot', async (_event, filename: string) => {
        try {
            if (typeof filename !== 'string' || !isBackupFilename(filename)) {
                return { success: false, error: 'Invalid backup filename' };
            }
            const fullPath = path.join(app.getPath('userData'), 'backups', filename);
            if (!fs.existsSync(fullPath)) {
                return { success: false, error: 'Backup file not found' };
            }
            await fs.promises.unlink(fullPath);
            return { success: true };
        } catch (err) {
            console.error('IPC: backup:delete-snapshot error:', err);
            return { success: false, error: String(err) };
        }
    });

    ipcMain.handle('backup:import-snapshot-file', async () => {
        try {
            const mainWindow = getMainWindow();
            const result = await dialog.showOpenDialog(mainWindow!, {
                title: 'Выберите файл бэкапа Mirato (.json)',
                properties: ['openFile'],
                filters: [{ name: 'Mirato Backup (.json)', extensions: ['json'] }],
            });
            if (result.canceled || result.filePaths.length === 0) {
                return { success: false, canceled: true };
            }
            const pickedPath = result.filePaths[0];
            const data = await fs.promises.readFile(pickedPath, 'utf8');
            return { success: true, canceled: false, filename: path.basename(pickedPath), data };
        } catch (err) {
            console.error('IPC: backup:import-snapshot-file error:', err);
            return { success: false, canceled: false, error: String(err) };
        }
    });
}

