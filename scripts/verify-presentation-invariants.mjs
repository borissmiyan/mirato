#!/usr/bin/env node
// scripts/verify-presentation-invariants.mjs
// ⚡ [Presentation & AudioScope Integrity Gate]
// Guarantees that cloning, importing, or previewing presentations NEVER drops
// relational `db.audioScopes` across any screen, modal, context menu, or hook.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const RAW_PRESENTATION_WRITE_ALLOWLIST = new Set([
    'src/features/presenter/services/presentationCloneService.ts',
    'src/features/presenter/services/ektpService.ts',
    'src/features/presenter/store/slices/createPresentationSlice.ts',
    'src/features/presenter/services/LibraryImportService.ts',
    'src/features/presenter/hooks/presentationManagementUtils.ts',
    'src/features/onboarding/services/welcomeServiceSeeder.ts',
    'src/features/presenter/hooks/useRemoteCastListener.ts',
    'src/features/presenter/components/library/ServicePicker.tsx',
    'src/features/presenter/components/library/servicePickerActions.ts',
]);

const SLIDE_ID_REGEN_ALLOWLIST = new Set([
    'src/features/presenter/services/presentationCloneService.ts',
    'src/features/presenter/store/slices/slideClipboardHelpers.ts',
    'src/features/presenter/store/slices/slideDuplicationHelpers.ts',
    'src/features/presenter/store/slices/hymnAddOperation.ts',
    'src/features/presenter/store/slices/hymnDetachOperations.ts',
]);

function walkSrc(dir, out = []) {
    if (!fs.existsSync(dir)) return out;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            if (entry.name === 'node_modules' || entry.name === '__tests__') continue;
            walkSrc(full, out);
        } else if (
            (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) &&
            !entry.name.endsWith('.test.ts') &&
            !entry.name.endsWith('.test.tsx') &&
            !entry.name.endsWith('.spec.ts') &&
            !entry.name.endsWith('.spec.tsx')
        ) {
            out.push(full);
        }
    }
    return out;
}

let errorsCount = 0;

function pass(msg) {
    console.log(`  \x1b[32m✔\x1b[0m ${msg}`);
}

function fail(msg) {
    console.error(`  \x1b[31m✖ [VIOLATION]\x1b[0m ${msg}`);
    errorsCount++;
}

console.log('====================================================================');
console.log('⚡ [Presentation & AudioScope Gate] Проверка инвариантов аудиодорожек');
console.log('====================================================================\n');

const srcFiles = walkSrc(path.join(rootDir, 'src'));

// 1. NO_RAW_PRESENTATION_WRITE
const rawWriteViolations = [];
const legacyOnlyReadViolations = [];
const unmappedSlideRegenViolations = [];

const RAW_WRITE_RE = /\bdb\.presentationFiles\.(?:add|put)\s*\(/;
const LEGACY_SCOPE_ACCESS_RE = /\.\s*audioScopes\b/;
const RELATIONAL_SCOPE_READ_RE = /\bdb\.audioScopes\b|useAudioSyncData|collectPresentationAudioScopes/;
const SLIDE_REGEN_RE = /\.slides\.map\s*\([\s\S]{0,260}id\s*:\s*(?:crypto\.randomUUID\(\)|newSlideId|newId)/;
const AUDIO_CLONE_CALL_RE = /cloneAudioScopesForPresentation|clonePresentationWithAudio/;

for (const fullPath of srcFiles) {
    const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');
    const content = fs.readFileSync(fullPath, 'utf8');

    // Invariant 1: No raw db.presentationFiles.add/put outside allowlist
    if (
        RAW_WRITE_RE.test(content) &&
        !RAW_PRESENTATION_WRITE_ALLOWLIST.has(relPath) &&
        !content.includes('@harness-ignore: raw-presentation-write')
    ) {
        rawWriteViolations.push(relPath);
    }

    // Invariant 2: Any file (components, utils, services) reading .audioScopes/.audioScope must also read relational db.audioScopes
    if (
        relPath.startsWith('src/features/') &&
        !relPath.includes('navigationMigration.ts') &&
        !relPath.includes('presentationCloneService.ts') &&
        !relPath.includes('ektpService.ts') &&
        !relPath.includes('ektService.ts') &&
        (/\.\s*audioScopes?\b/.test(content)) &&
        !RELATIONAL_SCOPE_READ_RE.test(content) &&
        !content.includes('@harness-ignore: legacy-audio-scopes')
    ) {
        legacyOnlyReadViolations.push(relPath);
    }

    // Invariant 3: Regenerating slide IDs when copying presentations must remap audioScopes
    if (
        relPath.startsWith('src/features/presenter/') &&
        !SLIDE_ID_REGEN_ALLOWLIST.has(relPath) &&
        SLIDE_REGEN_RE.test(content) &&
        !AUDIO_CLONE_CALL_RE.test(content) &&
        !content.includes('@harness-ignore: slide-id-regen')
    ) {
        unmappedSlideRegenViolations.push(relPath);
    }
}

console.log('1. Проверка запрета прямого db.presentationFiles.add/put в обход presentationCloneService:');
if (rawWriteViolations.length === 0) {
    pass('Все экраны, меню, модалки и хуки используют presentationCloneService.ts');
} else {
    for (const f of rawWriteViolations) {
        fail(`${f}: прямой вызов db.presentationFiles.add/put вне allowlist. Используйте clonePresentationWithAudio() из presentationCloneService.ts, чтобы не потерять db.audioScopes.`);
    }
}

console.log('\n2. Проверка чтения реляционных db.audioScopes во всех UI-компонентах:');
if (legacyOnlyReadViolations.length === 0) {
    pass('Ни один UI-компонент не читает устаревшее slide.audioScopes в обход db.audioScopes');
} else {
    for (const f of legacyOnlyReadViolations) {
        fail(`${f}: компонент читает .audioScopes без обращения к db.audioScopes. Подключите db.audioScopes.where('presentationId').`);
    }
}

console.log('\n3. Проверка перемапливания audioScopes при перегенерации slide.id:');
if (unmappedSlideRegenViolations.length === 0) {
    pass('Все операции с перегенерацией slide.id переносят db.audioScopes с slideIdMap');
} else {
    for (const f of unmappedSlideRegenViolations) {
        fail(`${f}: обнаружена перегенерация slide.id без вызова cloneAudioScopesForPresentation / clonePresentationWithAudio.`);
    }
}

console.log('\n4. Проверка наличия герметичного cross-machine round-trip теста .mrtp:');
const roundTripTestPath = path.join(rootDir, 'src/features/presenter/services/mrtpAudioRoundTrip.test.ts');
if (fs.existsSync(roundTripTestPath)) {
    pass('Тест mrtpAudioRoundTrip.test.ts присутствует');
} else {
    fail('Отсутствует обязательный тест src/features/presenter/services/mrtpAudioRoundTrip.test.ts');
}

console.log('\n5. Проверка инвариантов защиты от потери данных и автовосстановления бэкапов:');
const appInitPath = path.join(rootDir, 'src/app/hooks/useAppInitialization.ts');
const autoBackupPath = path.join(rootDir, 'src/core/services/autoBackupService.ts');
const backupTestPath = path.join(rootDir, 'src/core/services/autoBackupRecovery.test.ts');

if (fs.existsSync(appInitPath)) {
    const appInitContent = fs.readFileSync(appInitPath, 'utf8');
    const recoverIdx = appInitContent.indexOf('autoRecoverIfEmpty');
    const scheduleIdx = appInitContent.indexOf('runScheduledBackup');
    if (recoverIdx !== -1 && scheduleIdx !== -1 && recoverIdx < scheduleIdx) {
        pass('useAppInitialization.ts запускает autoRecoverIfEmpty() строго ДО runScheduledBackup()');
    } else {
        fail('useAppInitialization.ts обязан вызывать AutoBackupService.autoRecoverIfEmpty() ДО runScheduledBackup()');
    }
}

if (fs.existsSync(autoBackupPath)) {
    const backupContent = fs.readFileSync(autoBackupPath, 'utf8');
    const hasEmptyGuard = /services\.length\s*===\s*0\s*&&\s*presentations\.length\s*===\s*0/.test(backupContent);
    const backsUpAudioScopes = /audioScopes/.test(backupContent);
    if (hasEmptyGuard && backsUpAudioScopes) {
        pass('autoBackupService.ts блокирует пустые снимки и включает db.audioScopes в бэкап');
    } else {
        fail('autoBackupService.ts обязан запрещать сохранение пустых снимков и включать audioScopes');
    }
}

const unguardedDbDeleteFiles = [];
for (const fullPath of srcFiles) {
    const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');
    const content = fs.readFileSync(fullPath, 'utf8');
    if (/\bdb\.delete\s*\(\s*\)/.test(content) && !content.includes('MANUAL_DB_RESET_FLAG')) {
        unguardedDbDeleteFiles.push(relPath);
    }
}
if (unguardedDbDeleteFiles.length === 0) {
    pass('Все вызовы db.delete() помечены флагом MANUAL_DB_RESET_FLAG');
} else {
    for (const f of unguardedDbDeleteFiles) {
        fail(`${f}: вызов db.delete() без установки MANUAL_DB_RESET_FLAG перед удалением.`);
    }
}

if (fs.existsSync(backupTestPath)) {
    pass('Тест autoBackupRecovery.test.ts присутствует');
} else {
    fail('Отсутствует обязательный тест src/core/services/autoBackupRecovery.test.ts');
}

console.log('\n6. Проверка каскадного удаления в Dexie (audioScopes и файлы шаблонов):');
const unsafeCascadeDeletes = [];
for (const fullPath of srcFiles) {
    const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');
    const content = fs.readFileSync(fullPath, 'utf8');

    const deletesPresOrService = /\bdb\.(?:presentationFiles|serviceFiles)\.(?:delete|bulkDelete)\s*\(/.test(content);
    if (deletesPresOrService && !/db\.audioScopes|deleteAudioScopesForPresentation/i.test(content) && !content.includes('@harness-ignore: cascade-delete-audio')) {
        unsafeCascadeDeletes.push(`${relPath}: удаление presentationFiles/serviceFiles без очистки db.audioScopes`);
    }

    const deletesTemplate = /\bdb\.templates\.delete\s*\(/.test(content);
    if (deletesTemplate && !/deleteFromFilesystem/i.test(content) && !content.includes('@harness-ignore: cascade-delete-template')) {
        unsafeCascadeDeletes.push(`${relPath}: удаление db.templates без удаления файла шаблона с диска (deleteFromFilesystem)`);
    }

    if (relPath === 'src/features/presenter/store/slices/createTemplateSlice.ts') {
        const removeBinIdx = content.indexOf('removePresentationBin:');
        if (removeBinIdx !== -1) {
            const removeBinBlock = content.slice(removeBinIdx, removeBinIdx + 900);
            if (!/parentId/.test(removeBinBlock)) {
                unsafeCascadeDeletes.push(`${relPath}: removePresentationBin не обновляет дочерние db.presentationBins с битым parentId`);
            }
        }
        const addMediaBinIdx = content.indexOf('addMediaBin:');
        if (addMediaBinIdx !== -1) {
            const addMediaBinBlock = content.slice(addMediaBinIdx, addMediaBinIdx + 500);
            if (!/\bdb\.|localStorage/.test(addMediaBinBlock)) {
                unsafeCascadeDeletes.push(`${relPath}: addMediaBin мутирует только эфемерный graceLibMediaBins в памяти (пропадает при перезапуске)`);
            }
        }
    }
}
if (unsafeCascadeDeletes.length === 0) {
    pass('Все удаления презентаций, сервисов и шаблонов выполняют каскадную очистку');
} else {
    for (const msg of unsafeCascadeDeletes) fail(msg);
}

console.log('\n7. Проверка полноты схемы в сервисах очистки/оптимизации медиа:');
const cleanerViolations = [];
for (const fullPath of srcFiles) {
    const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');
    if (!/(?:MediaCleaner|StorageOptimization)/i.test(relPath)) continue;
    const content = fs.readFileSync(fullPath, 'utf8');

    if (/\bbackgroundLayer\b|\btimerActions\b|\b\.audioScope\b/.test(content)) {
        cleanerViolations.push(`${relPath}: обращается к устаревшим/несуществующим полям схемы (backgroundLayer/timerActions/audioScope).`);
    }
    if (/\bdb\.templates\b/.test(content) && !/\btemplateSlides\b/.test(content)) {
        cleanerViolations.push(`${relPath}: сканирует db.templates, но игнорирует tmpl.templateSlides — риск удаления рабочих фонов шаблонов.`);
    }
    if (!/\bdb\.audioScopes\b/.test(content) && /MediaCleaner/i.test(relPath)) {
        cleanerViolations.push(`${relPath}: не читает реляционную таблицу db.audioScopes — риск удаления рабочих аудиотреков.`);
    }
}
if (cleanerViolations.length === 0) {
    pass('Сервисы очистки и оптимизации медиа соответствуют актуальной схеме БД');
} else {
    for (const msg of cleanerViolations) fail(msg);
}

console.log('\n====================================================================');
if (errorsCount > 0) {
    console.error(`\x1b[31m✖ Presentation & AudioScope Gate FAILED (${errorsCount} violation(s))\x1b[0m`);
    process.exit(1);
} else {
    console.log('\x1b[32m✔ Presentation & AudioScope Gate PASSED (0 violations)\x1b[0m');
    process.exit(0);
}
