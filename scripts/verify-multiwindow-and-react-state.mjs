#!/usr/bin/env node
// scripts/verify-multiwindow-and-react-state.mjs
// 🛡️ [Multi-Window & React State Integrity Gate — Universal AI Yak Harness]
// Detects secondary Electron windows mutating persisted Zustand stores (corrupting
// shared localStorage), side effects inside React setState(prev => ...) updaters,
// debounced Dexie/DB writes without flush/beforeunload, and production crash-handling gaps.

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

function runMultiWindowAndReactStateGate(targetRoot = rootDir) {
    const violations = [];
    const addViolation = (rule, severity, file, line, message) => {
        violations.push({ rule, severity, file, line, message });
    };

    const srcFiles = walkFiles(path.join(targetRoot, 'src'), ['.ts', '.tsx']);

    // 1. Discover persisted Zustand stores automatically
    const persistedStores = new Set();
    for (const fullPath of srcFiles) {
        const content = fs.readFileSync(fullPath, 'utf8');
        if (!content.includes('persist(')) continue;
        for (const m of content.matchAll(/export\s+const\s+(use[A-Za-z0-9_]+Store)\s*=/g)) {
            persistedStores.add(m[1]);
        }
    }

    const secondaryWindowFileRe = /(?:ProjectorView|StageView|SecondaryWindow|DisplayView|projector|stage)\.(?:ts|tsx)$/;

    for (const fullPath of srcFiles) {
        const relPath = path.relative(targetRoot, fullPath).replace(/\\/g, '/');
        const content = fs.readFileSync(fullPath, 'utf8');

        // 2. SECONDARY_WINDOW_PERSIST_MUTATION
        if (secondaryWindowFileRe.test(relPath) && !content.includes('@harness-ignore: secondary-window-persist')) {
            for (const storeName of persistedStores) {
                const callRe = new RegExp(`${storeName}\\.getState\\(\\)\\.(set[A-Z][A-Za-z0-9_]*|update[A-Z][A-Za-z0-9_]*|remove[A-Z][A-Za-z0-9_]*|add[A-Z][A-Za-z0-9_]*)\\s*\\(`, 'g');
                for (const m of content.matchAll(callRe)) {
                    addViolation(
                        'SECONDARY_WINDOW_PERSIST_MUTATION',
                        'BLOCKER',
                        relPath,
                        lineOf(content, m.index),
                        `Вторичное окно вызывает ${storeName}.getState().${m[1]}(), перезаписывая общий localStorage главного окна.`
                    );
                }
            }
        }

        // 3. SIDE_EFFECT_IN_STATE_UPDATER (StrictMode double-invocation hazard)
        const updaterRe = /\bset[A-Z][A-Za-z0-9_]*\s*\(\s*(?:\(?\s*prev[A-Za-z0-9_]*(?:\s*:\s*[^)]+)?\s*\)?)\s*=>\s*\{/g;
        for (const m of content.matchAll(updaterRe)) {
            // Scan balanced braces up to 1500 chars
            const start = m.index + m[0].length - 1;
            let depth = 0;
            let end = start;
            for (let i = start; i < Math.min(content.length, start + 2500); i++) {
                if (content[i] === '{') depth++;
                else if (content[i] === '}') {
                    depth--;
                    if (depth === 0) {
                        end = i + 1;
                        break;
                    }
                }
            }
            const body = content.slice(start, end);
            const sideEffectMatch = body.match(/\b(localStorage\.setItem|clearInterval|setTimeout|runSequence|onChange\s*\(|\w+Ref\.current\.muted\s*=)/);
            if (sideEffectMatch && !body.includes('@harness-ignore: updater-side-effect')) {
                addViolation(
                    'SIDE_EFFECT_IN_STATE_UPDATER',
                    'HIGH',
                    relPath,
                    lineOf(content, m.index),
                    `Побочный эффект "${sideEffectMatch[1]}" внутри setState(prev => ...) — дублируется в React StrictMode.`
                );
            }
        }

        // 4. DEBOUNCED_DB_WRITE_NO_FLUSH (module-level debounced save maps without flush/beforeunload)
        const debouncedSaveMatch = /pending[A-Za-z0-9_]*Updates|debouncedDbUpdate/.exec(content);
        if (debouncedSaveMatch && /setTimeout\s*\([\s\S]{0,800}?\bdb\.[a-zA-Z0-9_]+\.(?:update|put|bulkPut)\s*\(/.test(content)) {
            const hasFlush = /beforeunload|pagehide|flushPending/i.test(content);
            if (!hasFlush && !content.includes('@harness-ignore: debounced-db-flush')) {
                addViolation(
                    'DEBOUNCED_DB_WRITE_NO_FLUSH',
                    'BLOCKER',
                    relPath,
                    lineOf(content, debouncedSaveMatch.index),
                    'Debounced-запись в Dexie без flushPending() и без обработчика beforeunload — потеря правок при закрытии/экспорте.'
                );
            }
        }

        // 5. PROD_UNHANDLED_REJECTION_MISSING in src/main.tsx
        if (relPath === 'src/main.tsx') {
            if (/import\.meta\.env\.DEV[\s\S]{0,200}?unhandledrejection/.test(content) && !content.includes('@harness-ignore: prod-unhandled-rejection')) {
                const m = /unhandledrejection/.exec(content);
                addViolation(
                    'PROD_UNHANDLED_REJECTION_MISSING',
                    'HIGH',
                    relPath,
                    lineOf(content, m.index),
                    'Глобальный обработчик unhandledrejection включён только в DEV-режиме (в продакшне ошибки не перехватываются).'
                );
            }
        }

        // 5b. REMOTE_MISSING_ERROR_BOUNDARY in secondary MPA entry points (src/*/main.tsx)
        if (/^src\/[^/]+\/main\.tsx$/.test(relPath) && content.includes('createRoot')) {
            if (!content.includes('ErrorBoundary') && !content.includes('@harness-ignore: remote-error-boundary')) {
                addViolation(
                    'REMOTE_MISSING_ERROR_BOUNDARY',
                    'MEDIUM',
                    relPath,
                    1,
                    `В ${relPath} отсутствует ErrorBoundary — любая ошибка рендера во вторичном окне/пульте даёт белый экран.`
                );
            }
        }

        // 5c. DB_INIT_SWALLOWS_CORRUPTION in database initialization hooks/services calling db.open()
        if (/\bdb\.(?:open|waitForFullReady)\s*\(/.test(content)) {
            const hasCorruptionRecovery = /recoverFromCorruption|dbCorruption|backupRecovery|restoreFromBackup|openRecovery/i.test(content);
            if (!hasCorruptionRecovery && !content.includes('@harness-ignore: db-corruption-recovery')) {
                const m = /\bdb\.(?:open|waitForFullReady)\s*\(/.exec(content);
                addViolation(
                    'DB_INIT_SWALLOWS_CORRUPTION',
                    'HIGH',
                    relPath,
                    lineOf(content, m.index),
                    `${relPath} вызывает db.open()/waitForFullReady() без механизма восстановления повреждённой IndexedDB из бэкапа.`
                );
            }
        }

        // 5d. ASYNC_NAV_NO_RACE_GUARD in store/slice files with async navigation methods
        if (/(?:Slice|Store|store)\.(?:ts|tsx)$/.test(relPath)) {
            const asyncNavMatch = /\b(?:setActiveService|setActivePresentation|setPreviewSlide|navigateNext|navigatePrev)\s*:\s*async\b/.exec(content);
            if (asyncNavMatch && !/navRequestSeq|navigationSeq|previewSeq|navSeq|requestId|raceGuard/i.test(content) && !content.includes('@harness-ignore: async-nav-race')) {
                addViolation(
                    'ASYNC_NAV_NO_RACE_GUARD',
                    'HIGH',
                    relPath,
                    lineOf(content, asyncNavMatch.index),
                    `Async-метод навигации в ${relPath} не имеет монотонного race-guard (sequence ID) при быстрых переключениях.`
                );
            }
        }

        // 5e. USE_LIVE_QUERY_IN_LIST_ITEM — forbids Dexie useLiveQuery inside repeated card/row/item components
        // (except explicit @harness-ignore: live-query-list-item) to prevent N*table-write storms on low-end PCs.
        if (/(?:Card|Row|Item|Tile)\.tsx$/.test(relPath) && !content.includes('@harness-ignore: live-query-list-item')) {
            const liveQueryMatches = [...content.matchAll(/\buseLiveQuery\s*\(/g)];
            if (liveQueryMatches.length > 0) {
                addViolation(
                    'USE_LIVE_QUERY_IN_LIST_ITEM',
                    'HIGH',
                    relPath,
                    lineOf(content, liveQueryMatches[0].index),
                    `Компонент списка/карточки ${relPath} вызывает useLiveQuery (${liveQueryMatches.length}x) — пробрасывайте данные сверху из родительского кэша/Map.`
                );
            }
        }
    }

    // 6. RENDER_PROCESS_GONE_STARTUP_ONLY in electron/main.ts
    const electronMainPath = path.join(targetRoot, 'electron', 'main.ts');
    if (fs.existsSync(electronMainPath)) {
        const mainContent = fs.readFileSync(electronMainPath, 'utf8');
        const goneIdx = mainContent.indexOf("'render-process-gone'");
        if (goneIdx !== -1 && !mainContent.includes('@harness-ignore: render-process-gone')) {
            const goneBlock = mainContent.slice(goneIdx, goneIdx + 1200);
            const hasStartupOnlyGuard = /!hasMainWindowLoaded/.test(goneBlock);
            const hasRuntimeRecovery = /webContents\.reload\s*\(|app\.relaunch\s*\(/.test(goneBlock);
            if (hasStartupOnlyGuard && !hasRuntimeRecovery) {
                addViolation(
                    'RENDER_PROCESS_GONE_STARTUP_ONLY',
                    'HIGH',
                    'electron/main.ts',
                    lineOf(mainContent, goneIdx),
                    'render-process-gone обрабатывается только до !hasMainWindowLoaded — падение рендера во время работы оставляет мёртвый экран.'
                );
            }
        }
    }

    console.log(`🛡️ [Multi-Window & React State Gate] Проверено ${srcFiles.length} файлов (${persistedStores.size} persisted stores): найдено ${violations.length} нарушений.`);
    for (const v of violations) {
        console.error(`  ✖ [${v.severity}] [${v.rule}] ${v.file}:${v.line} — ${v.message}`);
    }

    return { violations };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
    const { violations } = runMultiWindowAndReactStateGate(rootDir);
    if (violations.length > 0) process.exit(1);
}

export { runMultiWindowAndReactStateGate };
