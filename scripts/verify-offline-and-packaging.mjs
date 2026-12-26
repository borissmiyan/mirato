#!/usr/bin/env node
// scripts/verify-offline-and-packaging.mjs
// 🛡️ [Offline-First & Packaging Hygiene Gate — Universal AI Yak Harness]
// Detects runtime CDN dependencies, hardcoded third-party API keys, fake DOMPurify
// sanitizers, macOS-only native stubs without cross-platform fallback, and dead/dev
// packages bloating Electron production dependencies.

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

const DEV_ONLY_PACKAGES = new Set([
    'react-scan',
    'why-did-you-render',
    'storybook',
    '@storybook/react',
    'msw',
    'faker',
    '@faker-js/faker',
    'vitest',
    '@playwright/test',
    'eslint',
]);

function runOfflineAndPackagingGate(targetRoot = rootDir) {
    const violations = [];
    const addViolation = (rule, severity, file, line, message) => {
        violations.push({ rule, severity, file, line, message });
    };

    const srcFiles = walkFiles(path.join(targetRoot, 'src'), ['.ts', '.tsx', '.js', '.jsx']);
    const electronFiles = walkFiles(path.join(targetRoot, 'electron'), ['.ts', '.js', '.mjs']);
    const allCode = [];

    for (const fullPath of [...srcFiles, ...electronFiles]) {
        const relPath = path.relative(targetRoot, fullPath).replace(/\\/g, '/');
        const content = fs.readFileSync(fullPath, 'utf8');
        allCode.push({ relPath, content });

        // 1. RUNTIME_EXTERNAL_CDN (breaks offline-first)
        const cdnRe = /https?:\/\/(?:unpkg\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|images\.unsplash\.com)[^\s'"`)]*/g;
        for (const m of content.matchAll(cdnRe)) {
            if (!content.includes('@harness-ignore: runtime-external-cdn')) {
                addViolation(
                    'RUNTIME_EXTERNAL_CDN',
                    'BLOCKER',
                    relPath,
                    lineOf(content, m.index),
                    `Зависимость от внешнего CDN в runtime (${m[0].slice(0, 60)}...) нарушает offline-first инвариант.`
                );
            }
        }

        // 2. FAKE_DOMPURIFY_SANITIZER
        if (/sanitizeHtml\.(?:ts|js)$/.test(relPath)) {
            const usesDomParser = /new\s+DOMParser\s*\(/.test(content);
            const importsDomPurify = /from\s+['"]dompurify['"]/.test(content);
            if (usesDomParser && !importsDomPurify && !content.includes('@harness-ignore: custom-sanitizer')) {
                addViolation(
                    'FAKE_DOMPURIFY_SANITIZER',
                    'HIGH',
                    relPath,
                    1,
                    'sanitizeHtml использует самописный DOMParser вместо установленного пакета dompurify (риск mXSS).'
                );
            }
        }

        // 3. HARDCODED_PUBLIC_API_KEY
        const keyRe = /(?:const|let)\s+([A-Z0-9_]*(?:API_KEY|ACCESS_KEY|SECRET_KEY))\s*=\s*['"`]([A-Za-z0-9_\-]{16,})['"`]/g;
        for (const m of content.matchAll(keyRe)) {
            if (!content.includes('@harness-ignore: hardcoded-api-key')) {
                addViolation(
                    'HARDCODED_PUBLIC_API_KEY',
                    'HIGH',
                    relPath,
                    lineOf(content, m.index),
                    `Захардкоженный API-ключ ${m[1]} в клиентском бандле.`
                );
            }
        }

        // 4. DARWIN_ONLY_HANDLER & DARWIN_SILENT_COPY_FALLBACK in electron/ipc
        if (relPath.startsWith('electron/ipc/')) {
            const macOnlyThrowRe = /only supported on macOS/gi;
            for (const m of content.matchAll(macOnlyThrowRe)) {
                if (!content.includes('@harness-ignore: darwin-only')) {
                    addViolation(
                        'DARWIN_ONLY_HANDLER',
                        'HIGH',
                        relPath,
                        lineOf(content, m.index),
                        'IPC-хендлер бросает ошибку на Windows/Linux ("only supported on macOS").'
                    );
                }
            }
            const silentCopyRe = /process\.platform\s*(?:===|!==)\s*['"]darwin['"][\s\S]{0,1200}?copyFile\s*\(/g;
            for (const m of content.matchAll(silentCopyRe)) {
                if (!content.includes('@harness-ignore: darwin-silent-copy')) {
                    addViolation(
                        'DARWIN_SILENT_COPY_FALLBACK',
                        'HIGH',
                        relPath,
                        lineOf(content, m.index),
                        'На Windows/Linux медиа-компрессия молча делает copyFile() без сжатия, возвращая success: true.'
                    );
                }
            }
        }
    }

    // 5. VITE_ENV_SECRET_EXPOSURE
    const viteConfigPath = path.join(targetRoot, 'vite.config.ts');
    if (fs.existsSync(viteConfigPath)) {
        const viteContent = fs.readFileSync(viteConfigPath, 'utf8');
        const secretDefineRe = /['"]process\.env\.[A-Z0-9_]*API_KEY['"]\s*:/g;
        for (const m of viteContent.matchAll(secretDefineRe)) {
            if (!viteContent.includes('@harness-ignore: vite-api-key')) {
                addViolation(
                    'VITE_ENV_SECRET_EXPOSURE',
                    'MEDIUM',
                    'vite.config.ts',
                    lineOf(viteContent, m.index),
                    'vite.config.ts вшивает API_KEY из окружения в клиентский бандл через define.'
                );
            }
        }
    }

    // 6. DEAD_PROD_DEPENDENCIES & DEV_PKG_IN_PROD_DEPS
    const pkgPath = path.join(targetRoot, 'package.json');
    if (fs.existsSync(pkgPath)) {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
        const deps = Object.keys(pkg.dependencies || {});
        const joinedCode = allCode.map((f) => f.content).join('\n');
        const cssFiles = walkFiles(path.join(targetRoot, 'src'), ['.css']);
        const joinedCss = cssFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
        const allText = `${joinedCode}\n${joinedCss}`;

        for (const dep of deps) {
            if (DEV_ONLY_PACKAGES.has(dep)) {
                addViolation(
                    'DEV_PKG_IN_PROD_DEPS',
                    'HIGH',
                    'package.json',
                    1,
                    `Dev-пакет "${dep}" находится в production dependencies и упаковывается в app.asar.`
                );
                continue;
            }
            // Check if package is referenced anywhere in src/ or electron/ (including Vite ?url/?raw suffixes)
            const escaped = dep.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const importRe = new RegExp(`['"\`]${escaped}(?:\\?|\\/|['"\`])`);
            if (!importRe.test(allText)) {
                addViolation(
                    'DEAD_PROD_DEPENDENCIES',
                    'MEDIUM',
                    'package.json',
                    1,
                    `Пакет "${dep}" в dependencies не импортируется ни в src/, ни в electron/ (раздувает app.asar).`
                );
            }
        }

        // 7. UNSIGNED_RELEASE_CONFIG (advisory/blocker check for Electron desktop releases)
        if (pkg.build?.mac?.hardenedRuntime === false) {
            addViolation(
                'UNSIGNED_RELEASE_CONFIG',
                'BLOCKER',
                'package.json',
                1,
                'mac.hardenedRuntime: false — релиз не подписан и не нотаризован (Gatekeeper блокирует запуск на macOS).'
            );
        }
        const isElectronPackagedApp = Boolean(
            pkg.devDependencies?.electron &&
            (pkg.build?.publish || pkg.build?.mac || pkg.build?.win)
        );
        const hasUpdaterDep = Boolean(pkg.dependencies?.['electron-updater']);
        if (isElectronPackagedApp && !hasUpdaterDep) {
            addViolation(
                'MISSING_AUTO_UPDATER',
                'BLOCKER',
                'package.json',
                1,
                'Отсутствует electron-updater в production dependencies — нет механизма доставки обновлений пользователям.'
            );
        }
        const pub = pkg.build?.publish;
        const hasValidPublish = Array.isArray(pub)
            ? pub.length > 0
            : Boolean(pub && typeof pub === 'object' && Object.keys(pub).length > 0) || (typeof pub === 'string' && pub.trim().length > 0);
        if (hasUpdaterDep && !hasValidPublish) {
            addViolation(
                'MISSING_UPDATER_PUBLISH_CONFIG',
                'HIGH',
                'package.json',
                1,
                'electron-updater установлен, но в package.json отсутствует build.publish — автообновления не смогут найти сервер релизов.'
            );
        }
    }

    console.log(`🛡️ [Offline & Packaging Gate] Проверено ${allCode.length} файлов + package.json: найдено ${violations.length} нарушений.`);
    for (const v of violations) {
        console.error(`  ✖ [${v.severity}] [${v.rule}] ${v.file}:${v.line} — ${v.message}`);
    }

    return { violations };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
    const { violations } = runOfflineAndPackagingGate(rootDir);
    if (violations.length > 0) process.exit(1);
}

export { runOfflineAndPackagingGate };
