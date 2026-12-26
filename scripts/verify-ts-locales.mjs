#!/usr/bin/env node
// scripts/verify-ts-locales.mjs
// 🛡️ [TypeScript Locale Parity, Interpolation & Usage Gate — Mirato Harness]
// Verifies all locales under `src/core/locales/{lang}/*.ts` AND all static `t('key')` calls in `src/`:
// 1. I18N_MISSING_NAMESPACE: every language has the same namespace files.
// 2. I18N_MISSING_KEY: every key (with i18next plural-suffix normalization) exists in every locale.
// 3. I18N_PLACEHOLDER_MISMATCH: `{{var}}` interpolation variables match across all locales.
// 4. I18N_EMPTY_VALUE: no locale has an empty string for a key that is non-empty elsewhere.
// 5. I18N_UNDEFINED_T_KEY: every static `t('key')` / `i18n.t('key')` call in `src/` resolves to a real key in the locales.

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { loadRepoProfile } from './harness/profile-loader.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const PLURAL_SUFFIX_RE = /_(zero|one|two|few|many|other)$/;
const PLACEHOLDER_RE = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;

function walkSrcFiles(dir, out = []) {
    if (!fs.existsSync(dir)) return out;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            if (
                entry.name === 'node_modules' ||
                entry.name === 'dist' ||
                entry.name === '__tests__' ||
                entry.name === 'locales'
            ) continue;
            walkSrcFiles(full, out);
        } else if (
            (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) &&
            !entry.name.includes('.test.') &&
            !entry.name.includes('.spec.') &&
            !entry.name.endsWith('.d.ts')
        ) {
            out.push(full);
        }
    }
    return out;
}

function stripCommentsPreserveLines(source) {
    let out = '';
    let i = 0;
    let quote = null;
    while (i < source.length) {
        const ch = source[i];
        const next = source[i + 1];
        if (quote) {
            out += ch;
            if (ch === '\\' && i + 1 < source.length) {
                out += source[i + 1];
                i += 2;
                continue;
            }
            if (ch === quote) quote = null;
            i++;
            continue;
        }
        if (ch === '/' && next === '/') {
            while (i < source.length && source[i] !== '\n') {
                out += ' ';
                i++;
            }
            continue;
        }
        if (ch === '/' && next === '*') {
            out += '  ';
            i += 2;
            while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) {
                out += source[i] === '\n' ? '\n' : ' ';
                i++;
            }
            if (i < source.length) {
                out += '  ';
                i += 2;
            }
            continue;
        }
        if (ch === "'" || ch === '"' || ch === '`') {
            quote = ch;
            out += ch;
            i++;
            continue;
        }
        out += ch;
        i++;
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
    return /@i18n-ignore/.test(cur) || /@i18n-ignore/.test(prev);
}

function parseTsLocaleModule(filePath) {
    const raw = fs.readFileSync(filePath, 'utf8');
    const expr = raw
        .replace(/^\s*import\s+[\s\S]*?;\s*$/gm, '')
        .replace(/export\s+default\s+/, 'module.exports = ')
        .replace(/\bas\s+const\b/g, '');
    const sandbox = { module: { exports: {} } };
    vm.runInNewContext(expr, sandbox, { timeout: 1000, filename: filePath });
    return sandbox.module.exports;
}

function flattenEntries(obj, prefix = '', out = new Map(), objectKeys = new Set()) {
    if (!obj || typeof obj !== 'object') return out;
    for (const [k, v] of Object.entries(obj)) {
        const full = prefix ? `${prefix}.${k}` : k;
        if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
            objectKeys.add(full);
            flattenEntries(v, full, out, objectKeys);
        } else if (Array.isArray(v)) {
            out.set(full, v.map((item) => (typeof item === 'string' ? item : JSON.stringify(item))).join('\n'));
        } else if (typeof v === 'string') {
            out.set(full, v);
        }
    }
    return out;
}

function extractPlaceholders(str) {
    const set = new Set();
    PLACEHOLDER_RE.lastIndex = 0;
    let m;
    while ((m = PLACEHOLDER_RE.exec(str)) !== null) {
        set.add(m[1]);
    }
    return Array.from(set).sort();
}

function normalizePluralKey(key) {
    return key.replace(PLURAL_SUFFIX_RE, '');
}

function detectNestedNamespaces(baseDir, refLang) {
    const indexFile = path.join(baseDir, `${refLang}.ts`);
    const nested = new Set();
    if (!fs.existsSync(indexFile)) return nested;
    const raw = fs.readFileSync(indexFile, 'utf8');
    const bodyMatch = /export\s+default\s*\{([\s\S]*?)\}/.exec(raw);
    if (!bodyMatch) return nested;
    for (const part of bodyMatch[1].split(',')) {
        const trimmed = part.trim();
        if (!trimmed || trimmed.startsWith('...')) continue;
        const name = trimmed.split(':')[0].trim();
        if (/^[a-zA-Z0-9_]+$/.test(name)) nested.add(name);
    }
    return nested;
}

export function runTsLocalesGate(targetRoot = rootDir, localesRel = 'src/core/locales') {
    const violations = [];
    const baseDir = path.join(targetRoot, localesRel);
    if (!fs.existsSync(baseDir)) {
        return { violations, stats: { skipped: true } };
    }

    const langs = fs
        .readdirSync(baseDir, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .map((e) => e.name)
        .sort();

    if (langs.length < 2) {
        return { violations, stats: { skipped: true } };
    }

    const data = new Map();
    const objectKeysByLang = new Map();
    const allNamespaces = new Set();

    for (const lang of langs) {
        const langDir = path.join(baseDir, lang);
        const nsMap = new Map();
        const nsObjKeys = new Map();
        for (const file of fs.readdirSync(langDir).sort()) {
            if (!file.endsWith('.ts') || file.endsWith('.d.ts')) continue;
            const ns = file.slice(0, -3);
            allNamespaces.add(ns);
            const fullPath = path.join(langDir, file);
            try {
                const parsed = parseTsLocaleModule(fullPath);
                const objKeys = new Set();
                nsMap.set(ns, flattenEntries(parsed, '', new Map(), objKeys));
                nsObjKeys.set(ns, objKeys);
            } catch (err) {
                violations.push({
                    rule: 'I18N_PARSE_ERROR',
                    file: `${localesRel}/${lang}/${file}`,
                    key: ns,
                    message: `Не удалось распарсить TS-локаль: ${err.message}`,
                });
            }
        }
        data.set(lang, nsMap);
        objectKeysByLang.set(lang, nsObjKeys);
    }

    let totalKeysChecked = 0;

    for (const ns of Array.from(allNamespaces).sort()) {
        const presentLangs = [];
        for (const lang of langs) {
            if (!data.get(lang).has(ns)) {
                violations.push({
                    rule: 'I18N_MISSING_NAMESPACE',
                    file: `${localesRel}/${lang}/${ns}.ts`,
                    key: ns,
                    message: `Отсутствует файл локали '${ns}.ts' для языка '${lang}'.`,
                });
            } else {
                presentLangs.push(lang);
            }
        }

        if (presentLangs.length < 2) continue;

        const exactKeyUnion = new Set();
        const pluralBaseUnion = new Set();
        const langPluralBases = new Map();

        for (const lang of presentLangs) {
            const entries = data.get(lang).get(ns);
            const bases = new Set();
            for (const key of entries.keys()) {
                if (PLURAL_SUFFIX_RE.test(key)) {
                    const base = normalizePluralKey(key);
                    pluralBaseUnion.add(base);
                    bases.add(base);
                } else {
                    exactKeyUnion.add(key);
                }
            }
            langPluralBases.set(lang, bases);
        }

        for (const key of Array.from(exactKeyUnion).sort()) {
            totalKeysChecked++;
            const refLang = presentLangs.includes('en') ? 'en' : presentLangs[0];
            const valuesByLang = new Map();

            for (const lang of presentLangs) {
                const entries = data.get(lang).get(ns);
                if (!entries.has(key)) {
                    if (langPluralBases.get(lang).has(key)) continue;
                    violations.push({
                        rule: 'I18N_MISSING_KEY',
                        file: `${localesRel}/${lang}/${ns}.ts`,
                        key: `${ns}.${key}`,
                        message: `Ключ '${key}' отсутствует в локали '${lang}' (${ns}.ts).`,
                    });
                } else {
                    valuesByLang.set(lang, entries.get(key));
                }
            }

            const hasAnyNonEmpty = Array.from(valuesByLang.values()).some((v) => v.trim().length > 0);
            if (hasAnyNonEmpty) {
                for (const [lang, val] of valuesByLang.entries()) {
                    if (val.trim().length === 0) {
                        violations.push({
                            rule: 'I18N_EMPTY_VALUE',
                            file: `${localesRel}/${lang}/${ns}.ts`,
                            key: `${ns}.${key}`,
                            message: `Ключ '${key}' имеет пустое значение в локали '${lang}'.`,
                        });
                    }
                }
            }

            const refVal = valuesByLang.get(refLang) ?? Array.from(valuesByLang.values())[0];
            if (typeof refVal === 'string') {
                const refPh = extractPlaceholders(refVal);
                for (const [lang, val] of valuesByLang.entries()) {
                    if (lang === refLang) continue;
                    const ph = extractPlaceholders(val);
                    if (refPh.join(',') !== ph.join(',')) {
                        violations.push({
                            rule: 'I18N_PLACEHOLDER_MISMATCH',
                            file: `${localesRel}/${lang}/${ns}.ts`,
                            key: `${ns}.${key}`,
                            message: `Несовпадение плейсхолдеров в '${key}': в '${refLang}' [${refPh.join(', ')}], в '${lang}' [${ph.join(', ')}].`,
                        });
                    }
                }
            }
        }

        for (const base of Array.from(pluralBaseUnion).sort()) {
            totalKeysChecked++;
            for (const lang of presentLangs) {
                const entries = data.get(lang).get(ns);
                if (!langPluralBases.get(lang).has(base) && !entries.has(base)) {
                    violations.push({
                        rule: 'I18N_MISSING_KEY',
                        file: `${localesRel}/${lang}/${ns}.ts`,
                        key: `${ns}.${base}`,
                        message: `Плюральная группа ключей '${base}_*' отсутствует в локали '${lang}' (${ns}.ts).`,
                    });
                }
            }
        }
    }

    // 5. Audit static `t('key')` / `i18n.t('key')` calls across `src/**`
    const refLang = langs.includes('en') ? 'en' : langs[0];
    const nestedNamespaces = detectNestedNamespaces(baseDir, refLang);
    const validResolvedKeys = new Set();

    const refNsMap = data.get(refLang);
    const refObjMap = objectKeysByLang.get(refLang);
    if (refNsMap) {
        for (const [ns, entries] of refNsMap.entries()) {
            const prefix = nestedNamespaces.has(ns) ? `${ns}.` : '';
            if (prefix) validResolvedKeys.add(ns);
            for (const key of entries.keys()) {
                validResolvedKeys.add(prefix + key);
                if (PLURAL_SUFFIX_RE.test(key)) {
                    validResolvedKeys.add(prefix + normalizePluralKey(key));
                }
            }
            for (const objKey of refObjMap.get(ns) || []) {
                validResolvedKeys.add(prefix + objKey);
            }
        }
    }

    const profile = loadRepoProfile(targetRoot);
    const baselineSet = new Set(Array.isArray(profile?.baseline?.tsLocales) ? profile.baseline.tsLocales : []);
    const baselined = [];
    const seenBaselineKeys = new Set();

    const srcDir = path.join(targetRoot, 'src');
    const srcFiles = walkSrcFiles(srcDir);
    const tCallRe = /(?<![a-zA-Z0-9_$.])(?:i18n\.)?t\s*\(\s*(['"])([a-zA-Z0-9_.-]+)\1/g;
    let totalTCallsChecked = 0;

    for (const fp of srcFiles) {
        const raw = fs.readFileSync(fp, 'utf8');
        // Only scan files that actually use i18n/useTranslation/t prop
        if (!/\buseTranslation\b|\bi18n\.t\b|\bTFunction\b|\bt\s*[:,=]/.test(raw)) continue;
        const clean = stripCommentsPreserveLines(raw);
        const rel = path.relative(targetRoot, fp).replace(/\\/g, '/');

        tCallRe.lastIndex = 0;
        let m;
        while ((m = tCallRe.exec(clean)) !== null) {
            const key = m[2];
            const line = lineOf(clean, m.index);
            if (hasIgnoreComment(raw, line)) continue;
            totalTCallsChecked++;
            if (!validResolvedKeys.has(key)) {
                const bKey = `I18N_UNDEFINED_T_KEY:${key}`;
                if (baselineSet.has(bKey)) {
                    seenBaselineKeys.add(bKey);
                    baselined.push({ rule: 'I18N_UNDEFINED_T_KEY', file: `${rel}:${line}`, key, bKey });
                    continue;
                }
                violations.push({
                    rule: 'I18N_UNDEFINED_T_KEY',
                    file: `${rel}:${line}`,
                    key,
                    bKey,
                    message: `Вызов t('${key}') ссылается на несуществующий ключ (отсутствует в локалях ${localesRel}).`,
                });
            }
        }
    }

    return {
        violations,
        baselined,
        stats: {
            skipped: false,
            langs,
            namespaces: allNamespaces.size,
            totalKeysChecked,
            totalTCallsChecked,
            baselinedCount: seenBaselineKeys.size,
        },
    };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
    const args = process.argv.slice(2);
    const { violations, baselined, stats } = runTsLocalesGate(rootDir);
    if (stats.skipped) {
        console.log('ℹ️ [TS Locales Gate] Локали не найдены — пропуск.');
        process.exit(0);
    }
    if (args.includes('--update-baseline')) {
        const profilePath = path.join(rootDir, '.harness', 'repo-profile.json');
        const profile = JSON.parse(fs.readFileSync(profilePath, 'utf8'));
        const allTKeys = new Set([
            ...baselined.map((v) => v.bKey),
            ...violations.filter((v) => v.rule === 'I18N_UNDEFINED_T_KEY').map((v) => v.bKey),
        ]);
        profile.baseline = profile.baseline || {};
        profile.baseline.tsLocales = Array.from(allTKeys).sort();
        fs.writeFileSync(profilePath, JSON.stringify(profile, null, 2) + '\n', 'utf8');
        console.log(`🔧 [TS Locales Gate] Обновлён baseline.tsLocales: ${profile.baseline.tsLocales.length} ключей.`);
        process.exit(0);
    }
    if (violations.length > 0) {
        console.error('\n' + '='.repeat(74));
        console.error(`🛑 [TS LOCALES GATE] НАРУШЕНИЙ ЛОКАЛИЗАЦИИ: ${violations.length}`);
        console.error('='.repeat(74));
        for (const v of violations.slice(0, 60)) {
            console.error(`  ❌ [${v.rule}] ${v.file} (${v.key})`);
            console.error(`     ${v.message}`);
        }
        if (violations.length > 60) {
            console.error(`  ... и ещё ${violations.length - 60} нарушений.`);
        }
        console.error('='.repeat(74) + '\n');
        process.exit(1);
    }
    console.log(
        `🛡️ [TS Locales Gate] Паритет и вызовы подтверждены: языки [${stats.langs.join(', ')}], ${stats.namespaces} namespaces, ${stats.totalKeysChecked} ключей, ${stats.totalTCallsChecked} вызовов t() (baseline legacy fallback: ${stats.baselinedCount}).`
    );
}
