#!/usr/bin/env node
// scripts/verify-desktop-licensing.mjs
// 🛡️ [Desktop Licensing & Supabase Service-Role Isolation Gate — Universal AI Yak Harness (Layer A)]
// Prevents:
// 1. DESKTOP_SERVICE_ROLE_IN_BUNDLE: leaking Supabase service_role secrets into src/ or electron/.
// 2. DESKTOP_UNSIGNED_LICENSE_FLAG: naive localStorage / electron-store boolean license flags without cryptographic verification.
// 3. DESKTOP_LICENSE_NO_OFFLINE_GRACE: online-only license checks that hard-lock paid desktop apps when offline.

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

function stripCommentsPreserveLines(source) {
    return source
        .replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, ' '))
        .replace(/\/\/[^\n]*/g, (match) => ' '.repeat(match.length));
}

function lineOf(content, index) {
    return content.slice(0, index).split('\n').length;
}

function runDesktopLicensingGate(targetRoot = rootDir) {
    const srcFiles = walkFiles(path.join(targetRoot, 'src'), ['.ts', '.tsx', '.js', '.jsx', '.mjs']);
    const electronFiles = walkFiles(path.join(targetRoot, 'electron'), ['.ts', '.js', '.mjs', '.cjs']);
    const allFiles = [...srcFiles, ...electronFiles];
    const violations = [];

    const addViolation = (rule, severity, file, line, message) => {
        violations.push({ rule, severity, file, line, message });
    };

    const serviceRoleRe = /\b(?:SUPABASE_SERVICE_ROLE_KEY|VITE_SUPABASE_SERVICE_ROLE)\b|['"`]service_role['"`]/g;
    const unsignedFlagRe = /\.(?:setItem|set)\s*\(\s*['"`](?:isPro|isLicensed|licenseActive|subscriptionActive|proLicense)['"`]\s*,/g;
    const cryptoVerifyRe = /crypto\.verify|verifySignature|jwtVerify|Ed25519|RS256|subtle\.verify/i;
    const licenseFileRe = /(?:^|\/)[^/]*licens[^/]*\.(?:ts|tsx|js|mjs|cjs)$/i;
    const networkCheckRe = /\bfetch\s*\(|\bsupabase\./;
    const offlineGraceRe = /\b(?:grace|offline|expiresAt|cached|lastVerified|gracePeriod)\b/i;

    for (const fullPath of allFiles) {
        const relPath = path.relative(targetRoot, fullPath).replace(/\\/g, '/');
        const rawContent = fs.readFileSync(fullPath, 'utf8');
        const stripped = stripCommentsPreserveLines(rawContent);

        // 1. DESKTOP_SERVICE_ROLE_IN_BUNDLE
        if (!rawContent.includes('@harness-ignore: service-role-bundle')) {
            for (const m of stripped.matchAll(serviceRoleRe)) {
                addViolation(
                    'DESKTOP_SERVICE_ROLE_IN_BUNDLE',
                    'BLOCKER',
                    relPath,
                    lineOf(stripped, m.index),
                    `Секрет Supabase service_role (${m[0]}) запрещён в клиентском/Electron-бандле — используйте только Edge Functions.`
                );
            }
        }

        // 2. DESKTOP_UNSIGNED_LICENSE_FLAG
        if (!rawContent.includes('@harness-ignore: unsigned-license-flag') && !cryptoVerifyRe.test(stripped)) {
            for (const m of stripped.matchAll(unsignedFlagRe)) {
                addViolation(
                    'DESKTOP_UNSIGNED_LICENSE_FLAG',
                    'HIGH',
                    relPath,
                    lineOf(stripped, m.index),
                    'Сохранение флага лицензии в localStorage/electron-store без криптографической верификации подписи (Ed25519/RS256/JWT).'
                );
            }
        }

        // 3. DESKTOP_LICENSE_NO_OFFLINE_GRACE
        if (
            licenseFileRe.test(relPath) &&
            networkCheckRe.test(stripped) &&
            !offlineGraceRe.test(stripped) &&
            !rawContent.includes('@harness-ignore: license-offline-grace')
        ) {
            const m = networkCheckRe.exec(stripped);
            addViolation(
                'DESKTOP_LICENSE_NO_OFFLINE_GRACE',
                'HIGH',
                relPath,
                lineOf(stripped, m.index),
                'Модуль лицензирования выполняет сетевую проверку без offline grace period / кэшированного подписанного токена.'
            );
        }
    }

    console.log(`🛡️ [Desktop Licensing Gate] Проверено ${allFiles.length} файлов: найдено ${violations.length} нарушений.`);
    for (const v of violations) {
        console.error(`  ✖ [${v.severity}] [${v.rule}] ${v.file}:${v.line} — ${v.message}`);
    }

    return { violations };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
    const { violations } = runDesktopLicensingGate(rootDir);
    if (violations.length > 0) process.exit(1);
}

export { runDesktopLicensingGate };
