#!/usr/bin/env node
// scripts/verify-electron-security.mjs
// 🛡️ [Electron Security Gate — Universal AI Yak Harness]
// Detects IPC path traversal, unrestricted preload bridges, PowerShell/shell
// command injection, Electron 40 fs.cp crashes, wildcard permissions, SSRF,
// Zip Slip, and missing navigation/sandbox guards in Electron main/preload code.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function walkFiles(dir, exts, out = []) {
    if (!fs.existsSync(dir)) return out;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'dist-electron') continue;
            walkFiles(full, exts, out);
        } else if (
            exts.some((ext) => entry.name.endsWith(ext)) &&
            !entry.name.includes('.test.') &&
            !entry.name.includes('.spec.')
        ) {
            out.push(full);
        }
    }
    return out;
}

function lineOf(content, index) {
    return content.slice(0, index).split('\n').length;
}

function runElectronSecurityGate(targetRoot = rootDir) {
    const electronDir = path.join(targetRoot, 'electron');
    if (!fs.existsSync(electronDir)) {
        console.log('✅ [Electron Security Gate] Директория electron/ отсутствует, проверка пропущена.');
        return { violations: [] };
    }

    const files = walkFiles(electronDir, ['.ts', '.js', '.mjs', '.cjs']);
    const violations = [];

    const addViolation = (rule, severity, file, line, message) => {
        violations.push({ rule, severity, file, line, message });
    };

    let hasBrowserWindow = false;
    let hasNavGuard = false;

    for (const fullPath of files) {
        const relPath = path.relative(targetRoot, fullPath).replace(/\\/g, '/');
        const content = fs.readFileSync(fullPath, 'utf8');

        if (content.includes('new BrowserWindow(')) hasBrowserWindow = true;
        if (content.includes('will-navigate') || content.includes('setWindowOpenHandler')) hasNavGuard = true;

        // 1. PRELOAD_UNRESTRICTED_IPC
        if (/preload\.(?:ts|js|cjs|mjs)$/.test(relPath)) {
            const rawBridgeRe = /ipcRenderer\.(?:send|invoke|on)\s*\(\s*channel\b/g;
            const hasWhitelist = /ALLOWED_CHANNELS|VALID_CHANNELS|CHANNEL_WHITELIST|allowedChannels/i.test(content);
            if (rawBridgeRe.test(content) && !hasWhitelist && !content.includes('@harness-ignore: preload-ipc-whitelist')) {
                rawBridgeRe.lastIndex = 0;
                const m = rawBridgeRe.exec(content);
                addViolation(
                    'PRELOAD_UNRESTRICTED_IPC',
                    'BLOCKER',
                    relPath,
                    lineOf(content, m.index),
                    'preload пробрасывает сырой ipcRenderer.send/invoke/on(channel, ...) без allowlist каналов.'
                );
            }
        }

        // 2. POWERSHELL_COMMAND_INJECTION
        const psRe = /exec(?:File)?(?:Async|Sync)?\s*\(\s*['"`]powershell(?:\.exe)?['"`]\s*,\s*\[[\s\S]{0,300}?-Command['"`]\s*,\s*([a-zA-Z0-9_$`'"]+)/g;
        for (const m of content.matchAll(psRe)) {
            const argExpr = m[1];
            const usesArgs = m[0].includes('$args');
            if (!usesArgs && !content.includes('@harness-ignore: powershell-command')) {
                // Check if variable was built via template literal with ${...}
                const varDeclRe = new RegExp(`(?:const|let)\\s+${argExpr}\\s*=\\s*\`[\\s\\S]{0,400}?\\$\\{`);
                if (argExpr.startsWith('`') || varDeclRe.test(content)) {
                    addViolation(
                        'POWERSHELL_COMMAND_INJECTION',
                        'BLOCKER',
                        relPath,
                        lineOf(content, m.index),
                        `PowerShell -Command получает интерполированную строку (${argExpr}) без передачи параметров через $args.`
                    );
                }
            }
        }

        // 3. ELECTRON_UNSAFE_FS_CP (fs.cpSync or fs.promises.cp)
        const cpRe = /\bfs(?:\.promises)?\.(?:cpSync|cp)\s*\(/g;
        for (const m of content.matchAll(cpRe)) {
            if (!content.includes('@harness-ignore: electron-fs-cp')) {
                addViolation(
                    'ELECTRON_UNSAFE_FS_CP',
                    'HIGH',
                    relPath,
                    lineOf(content, m.index),
                    `Использование ${m[0].replace('(', '')}() в Electron main process (риск Windows краша 0xc0000409 в ASAR-patched fs).`
                );
            }
        }

        // 4. ELECTRON_WILDCARD_PERMISSIONS
        const permRe = /setPermissionRequestHandler\s*\([\s\S]{0,250}?callback\s*\(\s*true\s*\)/g;
        for (const m of content.matchAll(permRe)) {
            if (!/allowed|whitelist|permission\s*===/i.test(m[0]) && !content.includes('@harness-ignore: permission-handler')) {
                addViolation(
                    'ELECTRON_WILDCARD_PERMISSIONS',
                    'HIGH',
                    relPath,
                    lineOf(content, m.index),
                    'setPermissionRequestHandler безусловно разрешает все системные разрешения (callback(true) без allowlist).'
                );
            }
        }

        // 5. ELECTRON_SANDBOX_DISABLED
        const sandboxRe = /sandbox\s*:\s*false\b/g;
        for (const m of content.matchAll(sandboxRe)) {
            if (!content.includes('@harness-ignore: sandbox-false')) {
                addViolation(
                    'ELECTRON_SANDBOX_DISABLED',
                    'HIGH',
                    relPath,
                    lineOf(content, m.index),
                    'BrowserWindow создан с sandbox: false в webPreferences.'
                );
            }
        }

        // 6. LOCAL_PROTOCOL_NO_ALLOWLIST
        const protoRe = /protocol\.handle\s*\(\s*['"`](local-resource|app-file|media)['"`]/g;
        for (const m of content.matchAll(protoRe)) {
            const slice = content.slice(m.index, m.index + 3500);
            const hasContainment = /startsWith\s*\([\s\S]{0,80}?path\.sep|ALLOWED_ROOTS|isPathAllowed/i.test(slice);
            if (!hasContainment && !content.includes('@harness-ignore: local-protocol-allowlist')) {
                addViolation(
                    'LOCAL_PROTOCOL_NO_ALLOWLIST',
                    'BLOCKER',
                    relPath,
                    lineOf(content, m.index),
                    `Кастомный протокол ${m[1]}:// отдаёт файлы без проверки allowlist директорий.`
                );
            }
        }

        // 7. IPC_FS_PATH_TRAVERSAL (ipcMain.handle with fs.* and no containment check)
        const ipcHandleRe = /ipcMain\.handle\s*\(\s*['"`]([^'"`]+)['"`]\s*,\s*async\s*\([^)]*\)\s*=>\s*\{/g;
        for (const m of content.matchAll(ipcHandleRe)) {
            const channel = m[1];
            const block = content.slice(m.index, m.index + 2400);
            const hasFsOp = /\bfs(?:\.promises)?\.(?:readFile|writeFile|rm|unlink|readdir|stat|copyFile|mkdir|rename)\b/.test(block);
            if (!hasFsOp) continue;

            // Skip handlers that use dialog.showOpenDialog/showSaveDialog or fixed paths with no user path args
            const usesDialog = /dialog\.show(?:Open|Save)Dialog/.test(block);
            const hasUserArg = /ipcMain\.handle\s*\(\s*['"`][^'"`]+['"`]\s*,\s*async\s*\(\s*_[^,)]*,\s*[a-zA-Z0-9_{]/.test(m[0]);
            if (usesDialog || !hasUserArg) continue;

            const hasStrictContainment =
                /path\.resolve\s*\([\s\S]{0,400}?startsWith\s*\([\s\S]{0,120}?path\.sep/.test(block) ||
                /isPathInside|assertPathInside|sanitizeFilename|ALLOWED_DIRS/i.test(block);

            if (!hasStrictContainment && !block.includes('@harness-ignore: ipc-path-containment')) {
                addViolation(
                    'IPC_FS_PATH_TRAVERSAL',
                    'BLOCKER',
                    relPath,
                    lineOf(content, m.index),
                    `IPC-канал "${channel}" выполняет файловые операции с пользовательским аргументом без path.resolve() + containment check (+ path.sep).`
                );
            }
        }

        // 8. ELECTRON_MAIN_SSRF (fetch with dynamic URL without https/host allowlist)
        const fetchRe = /\bfetch\s*\(\s*([a-zA-Z0-9_.]+)\s*[,)]/g;
        for (const m of content.matchAll(fetchRe)) {
            const varName = m[1];
            if (/^['"`]/.test(varName)) continue;
            const context = content.slice(Math.max(0, m.index - 600), m.index + 200);
            const hasUrlValidation = /ALLOWED_HOSTS|allowedHosts|protocol\s*!==\s*['"]https:['"]|isAllowedRemoteUrl/i.test(context);
            if (!hasUrlValidation && !context.includes('@harness-ignore: main-ssrf')) {
                addViolation(
                    'ELECTRON_MAIN_SSRF',
                    'HIGH',
                    relPath,
                    lineOf(content, m.index),
                    `fetch(${varName}) в Electron main process без проверки протокола https: и allowlist доменов (SSRF).`
                );
            }
        }

        // 9. ELECTRON_ZIP_SLIP
        const zipExtractRe = /execFile(?:Async)?\s*\(\s*['"`](?:unzip|tar)['"`]/g;
        for (const m of content.matchAll(zipExtractRe)) {
            const context = content.slice(Math.max(0, m.index - 800), m.index + 400);
            const hasZipSlipCheck = /zipSlip|validateArchiveEntries|\.\.[/\\]|isSafeEntry/i.test(context);
            if (!hasZipSlipCheck && !context.includes('@harness-ignore: zip-slip')) {
                addViolation(
                    'ELECTRON_ZIP_SLIP',
                    'HIGH',
                    relPath,
                    lineOf(content, m.index),
                    'Распаковка архива через tar/unzip без предварительной проверки записей на Zip Slip (../).'
                );
            }
        }
    }

    if (hasBrowserWindow && !hasNavGuard) {
        addViolation(
            'ELECTRON_NO_NAV_GUARD',
            'HIGH',
            'electron/windows/windowManager.ts',
            1,
            'Ни один BrowserWindow не защищён обработчиками will-navigate / setWindowOpenHandler.'
        );
    }

    // 10. ELECTRON_MISSING_CSP
    const htmlEntries = fs.existsSync(targetRoot)
        ? fs
              .readdirSync(targetRoot, { withFileTypes: true })
              .filter((e) => e.isFile() && e.name.endsWith('.html') && e.name !== 'design-showcase.html')
              .map((e) => e.name)
        : [];
    const hasMainCspHeader = files.some((f) => fs.readFileSync(f, 'utf8').includes('Content-Security-Policy'));
    if (!hasMainCspHeader) {
        for (const htmlFile of htmlEntries) {
            const fullHtml = path.join(targetRoot, htmlFile);
            const htmlContent = fs.readFileSync(fullHtml, 'utf8');
            if (!/Content-Security-Policy/i.test(htmlContent)) {
                addViolation(
                    'ELECTRON_MISSING_CSP',
                    'HIGH',
                    htmlFile,
                    1,
                    `Отсутствует Content-Security-Policy в ${htmlFile} и в electron/ main session headers.`
                );
            }
        }
    }

    // 11. ELECTRON_UNSAFE_WIN_FILENAME
    const pathSecurityPath = path.join(targetRoot, 'electron', 'ipc', 'pathSecurity.ts');
    if (fs.existsSync(pathSecurityPath)) {
        const psContent = fs.readFileSync(pathSecurityPath, 'utf8');
        const fnIdx = psContent.indexOf('export function sanitizeFilename');
        if (fnIdx !== -1) {
            const fnSnippet = psContent.slice(fnIdx, fnIdx + 800);
            const stripsWinChars = /\[<>\:"\/\\\\\|\?\*/.test(fnSnippet) || /\[<>:"/.test(fnSnippet);
            if (!stripsWinChars) {
                addViolation(
                    'ELECTRON_UNSAFE_WIN_FILENAME',
                    'HIGH',
                    'electron/ipc/pathSecurity.ts',
                    lineOf(psContent, fnIdx),
                    'sanitizeFilename() не очищает запрещённые в Windows символы (< > : " / \\ | ? *) — риск ENOENT/EINVAL при записи на Windows.'
                );
            }
        }
    }

    console.log(`🛡️ [Electron Security Gate] Проверено ${files.length} файлов electron/: найдено ${violations.length} нарушений.`);
    for (const v of violations) {
        console.error(`  ✖ [${v.severity}] [${v.rule}] ${v.file}:${v.line} — ${v.message}`);
    }

    return { violations };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
    const { violations } = runElectronSecurityGate(rootDir);
    if (violations.length > 0) process.exit(1);
}

export { runElectronSecurityGate };
