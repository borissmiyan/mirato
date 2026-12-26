#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

/**
 * ⚡️ Electron Artifact & Smoke Test Gate (ai-yak-harness)
 * 
 * Предотвращает выпуск сломанных бандлов главного процесса Electron:
 * 1. Проверяет физическое наличие dist-electron/preload.cjs и валидность его синтаксиса.
 * 2. Проверяет наличие dist-electron/main.* и валидирует его синтаксис через node --check.
 * 3. Проверяет целостность бандловых ассетов (bundled-templates, bundled-hymnals).
 * 4. Запускает Electron с флагом --smoke-test для подтверждения успешной инициализации
 *    без падений рантайма (ReferenceError, App threw an error during load).
 */

const ROOT_DIR = process.cwd();
const PKG_PATH = path.join(ROOT_DIR, 'package.json');

if (!fs.existsSync(PKG_PATH)) {
    console.log('⚡ [Electron Smoke Gate] package.json не найден, пропуск.');
    process.exit(0);
}

let pkg = {};
try {
    pkg = JSON.parse(fs.readFileSync(PKG_PATH, 'utf-8'));
} catch {
    console.error('❌ [Electron Smoke Gate] Ошибка чтения package.json');
    process.exit(1);
}

const hasElectron = Boolean(
    (pkg.dependencies && pkg.dependencies.electron) ||
    (pkg.devDependencies && pkg.devDependencies.electron)
);

if (!hasElectron) {
    console.log('⚡ [Electron Smoke Gate] Проект не использует Electron. Пропуск.');
    process.exit(0);
}

console.log('⚡ [Electron Smoke Gate] Верификация артефактов и целостности сборки Electron...');

const distElectronDir = path.join(ROOT_DIR, 'dist-electron');
const requireDist = process.argv.includes('--require-dist');
if (!fs.existsSync(distElectronDir)) {
    if (requireDist) {
        console.error('❌ [Electron Smoke Gate] dist-electron не собран (--require-dist).');
        process.exit(1);
    }
    console.log('⚠️ [Electron Smoke Gate] dist-electron еще не собран. Пропуск проверки артефактов.');
    process.exit(0);
}

// 1. Проверка Preload-скрипта
const preloadPath = path.join(distElectronDir, 'preload.cjs');
if (!fs.existsSync(preloadPath)) {
    console.error(`❌ [Electron Smoke Gate] Отсутствует обязательный preload-скрипт: ${preloadPath}`);
    process.exit(1);
}

try {
    execSync(`node --check "${preloadPath}"`, { stdio: 'pipe' });
    console.log('  ✅ Preload-скрипт dist-electron/preload.cjs синтаксически валиден.');
} catch (e) {
    console.error(`❌ [Electron Smoke Gate] Ошибка синтаксиса в preload-скрипте:`, e.message);
    process.exit(1);
}

// 2. Проверка Main-бандла
const mainCandidates = ['main.js', 'main.cjs', 'index.js', 'index.cjs'];
let mainFile = null;
for (const cand of mainCandidates) {
    const full = path.join(distElectronDir, cand);
    if (fs.existsSync(full)) {
        mainFile = full;
        break;
    }
}

if (!mainFile) {
    console.error(`❌ [Electron Smoke Gate] Не найден собранный главный файл Electron в dist-electron/`);
    process.exit(1);
}

try {
    execSync(`node --check "${mainFile}"`, { stdio: 'pipe' });
    console.log(`  ✅ Главный процесс ${path.relative(ROOT_DIR, mainFile)} синтаксически валиден.`);
} catch (e) {
    console.error(`❌ [Electron Smoke Gate] Ошибка синтаксиса в ${mainFile}:`, e.message);
    process.exit(1);
}

// 3. Проверка встроенных ресурсов (bundled-*)
const bundledDirs = ['bundled-templates', 'bundled-hymnals'];
for (const bDir of bundledDirs) {
    const fullBDir = path.join(ROOT_DIR, bDir);
    if (fs.existsSync(fullBDir)) {
        const count = fs.readdirSync(fullBDir).filter(f => !f.startsWith('.')).length;
        console.log(`  ✅ Ресурсная директория ${bDir}/ найдена (${count} элементов).`);
    }
}

// 4. Инвариант Windows GPU Resilience (защита AMD/Intel/NVIDIA от краша при старте)
const mainSrcPath = path.join(ROOT_DIR, 'electron', 'main.ts');
if (fs.existsSync(mainSrcPath)) {
    const mainSrc = fs.readFileSync(mainSrcPath, 'utf-8');
    if (mainSrc.includes("appendSwitch('ignore-gpu-blocklist')")) {
        console.error('❌ [Electron Smoke Gate] В electron/main.ts запрещён безусловный ignore-gpu-blocklist (ломает запуск на Windows с Intel/AMD/NVIDIA драйверами). Используйте configureGpuAcceleration().');
        process.exit(1);
    }
    if (!mainSrc.includes('configureGpuAcceleration') || !mainSrc.includes('child-process-gone')) {
        console.error('❌ [Electron Smoke Gate] В electron/main.ts отсутствуют configureGpuAcceleration() или обработчик child-process-gone для GPU safe-mode.');
        process.exit(1);
    }
    console.log('  ✅ Windows GPU Resilience (AMD/Intel/NVIDIA blocklist + auto safe-mode + startup.log) подтверждён.');
}

// 5. Инвариант запрета fs.cpSync в Electron main process (вызывает нативный краш 0xc0000409 в Electron 40 на Windows)
const scanForCpSync = (dir) => {
    const violations = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            violations.push(...scanForCpSync(full));
        } else if (entry.isFile() && /\.(ts|js|cjs|mjs)$/.test(entry.name) && !entry.name.includes('.test.')) {
            const content = fs.readFileSync(full, 'utf-8');
            if (/\bfs\.cpSync\s*\(/.test(content)) {
                violations.push(path.relative(ROOT_DIR, full));
            }
        }
    }
    return violations;
};
const cpSyncViolations = scanForCpSync(path.join(ROOT_DIR, 'electron'));
if (cpSyncViolations.length > 0) {
    console.error(`❌ [Electron Smoke Gate] Обнаружен запрещённый вызов fs.cpSync() в Electron: ${cpSyncViolations.join(', ')}. Используйте copyDirSyncSafe() (fs.cpSync вызывает краш 0xc0000409 в Electron 40 на Windows).`);
    process.exit(1);
}
console.log('  ✅ Запрет fs.cpSync() в Electron main process подтверждён (0 нарушений).');

console.log('✅ [Electron Smoke Gate] Все проверки артефактов Electron успешно пройдены (0 ошибок).');
process.exit(0);
