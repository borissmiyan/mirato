#!/usr/bin/env node
// scripts/verify-mirato-data-hygiene.mjs
// 🛡️ [Mirato Data, Backup & Performance Invariants Gate]
// 1. BACKUP_MISSING_DEXIE_TABLE: every user-data table in `src/core/db/index.ts`
//    must be backed up and restored in `src/core/services/autoBackupService.ts`.
// 2. DEXIE_FULL_TABLE_LIVE_QUERY: forbids unscoped `db.presentationFiles.toArray()`
//    or `db.verses.toArray()` inside `useLiveQuery(...)` (prevents 5,293-hymn / 31k-verse freezes).
// 3. ZUSTAND_WHOLE_STORE_SUBSCRIPTION: forbids `usePresentationStore()` or
//    `usePresenterStore()` without a selector in React components/hooks.
// 4. PERSISTED_BLOB_URL_WRITE: forbids writing `URL.createObjectURL(...)` directly
//    into persistent Dexie tables (`mediaPool`, `presentationFiles`, `serviceFiles`, `logos`, `templates`).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseDexieSchema } from './harness/dexie-schema.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

// Tables that are either rebuilt from bundled/imported Bible & Hymnal files or transient logs.
const NON_BACKUP_TABLES = new Set([
    'verses',
    'books',
    'translations',
    'blocks',
    'backgrounds',
    'error_logs',
    'hymnals',
]);

function walkFiles(dir, exts, out = []) {
    if (!fs.existsSync(dir)) return out;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'dist-electron' || entry.name === '__tests__') continue;
            walkFiles(full, exts, out);
        } else if (
            exts.some((ext) => entry.name.endsWith(ext)) &&
            !entry.name.includes('.test.') &&
            !entry.name.includes('.spec.') &&
            !entry.name.endsWith('.d.ts')
        ) {
            out.push(full);
        }
    }
    return out;
}

function lineOf(content, index) {
    return content.slice(0, index).split('\n').length;
}

function hasIgnoreComment(raw, line) {
    const lines = raw.split('\n');
    const cur = lines[line - 1] || '';
    const prev = lines[line - 2] || '';
    return /@data-hygiene-ignore/.test(cur) || /@data-hygiene-ignore/.test(prev);
}

function extractBalancedCall(source, openParenIdx) {
    let depth = 0;
    let quote = null;
    for (let i = openParenIdx; i < source.length; i++) {
        const ch = source[i];
        if (quote) {
            if (ch === '\\') {
                i++;
                continue;
            }
            if (ch === quote) quote = null;
            continue;
        }
        if (ch === "'" || ch === '"' || ch === '`') {
            quote = ch;
            continue;
        }
        if (ch === '(') depth++;
        else if (ch === ')') {
            depth--;
            if (depth === 0) return source.slice(openParenIdx, i + 1);
        }
    }
    return source.slice(openParenIdx, Math.min(source.length, openParenIdx + 1200));
}

function extractMethodBody(source, methodName) {
    const re = new RegExp(`^\\s*(?:(?:public|private|protected)\\s+)?(?:static\\s+)?(?:async\\s+)?${methodName}\\s*\\(`, 'm');
    const m = re.exec(source);
    if (!m) return null;
    const braceIdx = source.indexOf('{', m.index + m[0].length);
    if (braceIdx === -1) return null;
    let depth = 0;
    let quote = null;
    for (let i = braceIdx; i < source.length; i++) {
        const ch = source[i];
        if (quote) {
            if (ch === '\\') {
                i++;
                continue;
            }
            if (ch === quote) quote = null;
            continue;
        }
        if (ch === "'" || ch === '"' || ch === '`') {
            quote = ch;
            continue;
        }
        if (ch === '{') depth++;
        else if (ch === '}') {
            depth--;
            if (depth === 0) return source.slice(braceIdx, i + 1);
        }
    }
    return null;
}

export function runMiratoDataHygieneGate(targetRoot = rootDir) {
    const violations = [];

    // 1. BACKUP_MISSING_DEXIE_TABLE
    const dbRel = 'src/core/db/index.ts';
    const backupRel = 'src/core/services/autoBackupService.ts';
    const dbPath = path.join(targetRoot, dbRel);
    const backupPath = path.join(targetRoot, backupRel);

    if (fs.existsSync(dbPath) && fs.existsSync(backupPath)) {
        const dbSource = fs.readFileSync(dbPath, 'utf8');
        const backupSource = fs.readFileSync(backupPath, 'utf8');
        const parsed = parseDexieSchema(dbSource);
        const createBody = extractMethodBody(backupSource, 'createSnapshot') || '';
        const restoreBody = extractMethodBody(backupSource, 'restoreFromSnapshotJson') || '';

        for (const table of Object.keys(parsed.tables)) {
            if (NON_BACKUP_TABLES.has(table)) continue;
            const tableRe = new RegExp(`\\b${table}\\b`);
            if (!tableRe.test(createBody)) {
                violations.push({
                    rule: 'BACKUP_MISSING_DEXIE_TABLE',
                    file: backupRel,
                    line: 1,
                    message: `Таблица Dexie '${table}' из ${dbRel} не сохраняется в AutoBackupService.createSnapshot(). Добавьте её в бэкап или в NON_BACKUP_TABLES.`,
                });
            }
            if (!tableRe.test(restoreBody)) {
                violations.push({
                    rule: 'BACKUP_MISSING_DEXIE_TABLE',
                    file: backupRel,
                    line: 1,
                    message: `Таблица Dexie '${table}' из ${dbRel} не восстанавливается в AutoBackupService.restoreFromSnapshotJson().`,
                });
            }
        }
    }

    // 2-4. Scan src/** files
    const srcFiles = walkFiles(path.join(targetRoot, 'src'), ['.ts', '.tsx']);
    const liveQueryRe = /\buseLiveQuery\s*\(/g;
    const wholeStoreRe = /\b(usePresentationStore|usePresenterStore)\s*\(\s*\)/g;
    const blobWriteRe = /\bdb\.(presentationFiles|mediaPool|serviceFiles|logos|templates)\.(add|put|update|bulkAdd|bulkPut)\s*\(/g;

    for (const fp of srcFiles) {
        const rel = path.relative(targetRoot, fp).replace(/\\/g, '/');
        const raw = fs.readFileSync(fp, 'utf8');

        // 2. DEXIE_FULL_TABLE_LIVE_QUERY
        liveQueryRe.lastIndex = 0;
        let m;
        while ((m = liveQueryRe.exec(raw)) !== null) {
            const line = lineOf(raw, m.index);
            if (hasIgnoreComment(raw, line)) continue;
            const openParen = m.index + m[0].length - 1;
            const callBody = extractBalancedCall(raw, openParen);
            if (/\bdb\.(presentationFiles|verses)\.toArray\s*\(\s*\)/.test(callBody)) {
                violations.push({
                    rule: 'DEXIE_FULL_TABLE_LIVE_QUERY',
                    file: rel,
                    line,
                    message: 'Неограниченный full-table скан db.presentationFiles.toArray() / db.verses.toArray() внутри useLiveQuery(). Используйте индексный запрос (.where/.bulkGet).',
                });
            }
        }

        // 3. ZUSTAND_WHOLE_STORE_SUBSCRIPTION (in React components & hooks)
        if (rel.endsWith('.tsx') || /\/use[A-Z][^/]*\.ts$/.test(rel)) {
            wholeStoreRe.lastIndex = 0;
            while ((m = wholeStoreRe.exec(raw)) !== null) {
                const line = lineOf(raw, m.index);
                if (hasIgnoreComment(raw, line)) continue;
                violations.push({
                    rule: 'ZUSTAND_WHOLE_STORE_SUBSCRIPTION',
                    file: rel,
                    line,
                    message: `Подписка на весь стор ${m[1]}() без селектора вызывает каскадные ре-рендеры. Используйте ${m[1]}(s => s.field).`,
                });
            }
        }

        // 4. PERSISTED_BLOB_URL_WRITE
        blobWriteRe.lastIndex = 0;
        while ((m = blobWriteRe.exec(raw)) !== null) {
            const line = lineOf(raw, m.index);
            if (hasIgnoreComment(raw, line)) continue;
            const openParen = m.index + m[0].length - 1;
            const callBody = extractBalancedCall(raw, openParen);
            if (/\bURL\.createObjectURL\s*\(/.test(callBody)) {
                violations.push({
                    rule: 'PERSISTED_BLOB_URL_WRITE',
                    file: rel,
                    line,
                    message: `Временный URL.createObjectURL() записывается напрямую в персистентную таблицу db.${m[1]}.${m[2]}(). Сохраняйте файл на диск перед записью в БД.`,
                });
            }
        }
    }

    return { violations, stats: { scannedFiles: srcFiles.length } };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
    const { violations, stats } = runMiratoDataHygieneGate(rootDir);
    if (violations.length > 0) {
        console.error('\n' + '='.repeat(74));
        console.error(`🛑 [MIRATO DATA HYGIENE GATE] НАРУШЕНИЙ: ${violations.length}`);
        console.error('='.repeat(74));
        for (const v of violations) {
            console.error(`  ❌ [${v.rule}] ${v.file}:${v.line}`);
            console.error(`     ${v.message}`);
        }
        console.error('='.repeat(74) + '\n');
        process.exit(1);
    }
    console.log(
        `🛡️ [Mirato Data Hygiene Gate] Проверено ${stats.scannedFiles} файлов: бэкап Dexie, useLiveQuery, Zustand-селекторы и Blob URL чисты.`
    );
}
