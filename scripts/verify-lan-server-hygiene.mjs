#!/usr/bin/env node
// scripts/verify-lan-server-hygiene.mjs
// 🛡️ [LAN HTTP/WebSocket Server Hygiene Gate — Universal AI Yak Harness]
// Detects pre-auth WS bypasses, excessive maxPayload (OOM DoS), wildcard CORS
// on local servers, non-cryptographic PIN/token generation, untracked timeouts,
// and synchronous fs writes inside LAN server handlers.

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

function runLanServerHygieneGate(targetRoot = rootDir) {
    const electronDir = path.join(targetRoot, 'electron');
    if (!fs.existsSync(electronDir)) {
        console.log('✅ [LAN Server Hygiene Gate] Директория electron/ отсутствует, проверка пропущена.');
        return { violations: [] };
    }

    const files = walkFiles(electronDir, ['.ts', '.js', '.mjs']).filter((f) => {
        const rel = path.relative(targetRoot, f).replace(/\\/g, '/');
        return rel.includes('remote') || rel.includes('server') || rel.includes('relay') || rel.includes('proxy');
    });

    const violations = [];
    const addViolation = (rule, severity, file, line, message) => {
        violations.push({ rule, severity, file, line, message });
    };

    for (const fullPath of files) {
        const relPath = path.relative(targetRoot, fullPath).replace(/\\/g, '/');
        const content = fs.readFileSync(fullPath, 'utf8');

        // 1. WS_EXCESSIVE_MAX_PAYLOAD (> 10MB on WebSocketServer)
        const maxPayloadRe = /maxPayload\s*:\s*([0-9\s*]+)/g;
        for (const m of content.matchAll(maxPayloadRe)) {
            const expr = m[1].trim();
            let bytes = 0;
            try {
                if (/^[0-9\s*]+$/.test(expr)) {
                    bytes = expr.split('*').reduce((acc, part) => acc * Number(part.trim()), 1);
                }
            } catch {
                bytes = 0;
            }
            if (bytes > 10 * 1024 * 1024 && !content.includes('@harness-ignore: ws-max-payload')) {
                addViolation(
                    'WS_EXCESSIVE_MAX_PAYLOAD',
                    'BLOCKER',
                    relPath,
                    lineOf(content, m.index),
                    `WebSocketServer maxPayload = ${Math.round(bytes / (1024 * 1024))} MB (> 10 MB) — риск OOM DoS до аутентификации.`
                );
            }
        }

        // 2. WS_PRE_AUTH_MESSAGE_HANDLING
        const msgIdx = content.indexOf("ws.on('message'");
        const authCheckIdx = content.indexOf('if (!isAuthenticated)');
        if (msgIdx !== -1 && authCheckIdx !== -1 && authCheckIdx > msgIdx) {
            const preAuthBlock = content.slice(msgIdx, authCheckIdx);
            const preAuthBinary = /\bif\s*\(\s*isBinary\s*\)/.exec(preAuthBlock);
            if (preAuthBinary && !preAuthBlock.includes('@harness-ignore: ws-pre-auth-binary')) {
                addViolation(
                    'WS_PRE_AUTH_MESSAGE_HANDLING',
                    'BLOCKER',
                    relPath,
                    lineOf(content, msgIdx + preAuthBinary.index),
                    'Обработка бинарных WebSocket-сообщений (isBinary) выполняется ДО проверки if (!isAuthenticated).'
                );
            }
            const preAuthMediaMeta = /['"`]MEDIA_META['"`]/.exec(preAuthBlock);
            if (preAuthMediaMeta && !preAuthBlock.includes('@harness-ignore: ws-pre-auth-meta')) {
                addViolation(
                    'WS_PRE_AUTH_MESSAGE_HANDLING',
                    'BLOCKER',
                    relPath,
                    lineOf(content, msgIdx + preAuthMediaMeta.index),
                    'Обработка MEDIA_META выполняется ДО проверки if (!isAuthenticated).'
                );
            }
        }

        // 3. LAN_WILDCARD_CORS
        const corsRe = /['"`]Access-Control-Allow-Origin['"`]\s*,\s*['"`]\*['"`]/g;
        for (const m of content.matchAll(corsRe)) {
            if (!content.includes('@harness-ignore: lan-wildcard-cors')) {
                addViolation(
                    'LAN_WILDCARD_CORS',
                    'HIGH',
                    relPath,
                    lineOf(content, m.index),
                    'Access-Control-Allow-Origin: * на локальном сервере открывает доступ сторонним сайтам.'
                );
            }
        }

        // 4. WEAK_RANDOM_AUTH_SECRET
        const weakPinRe = /Math\.random\s*\(\s*\)/g;
        if (/auth|pin|token/i.test(relPath)) {
            for (const m of content.matchAll(weakPinRe)) {
                if (!content.includes('@harness-ignore: weak-random-pin')) {
                    addViolation(
                        'WEAK_RANDOM_AUTH_SECRET',
                        'MEDIUM',
                        relPath,
                        lineOf(content, m.index),
                        'Генерация PIN/токена через Math.random() вместо crypto.randomInt() / crypto.randomBytes().'
                    );
                }
            }
        }

        // 5. UNTRACKED_PROXY_TIMEOUT
        if (/proxy/i.test(relPath)) {
            const timeoutRe = /\bsetTimeout\s*\(/g;
            if (timeoutRe.test(content) && !content.includes('clearTimeout') && !content.includes('@harness-ignore: proxy-timeout')) {
                timeoutRe.lastIndex = 0;
                const m = timeoutRe.exec(content);
                addViolation(
                    'UNTRACKED_PROXY_TIMEOUT',
                    'MEDIUM',
                    relPath,
                    lineOf(content, m.index),
                    'setTimeout в MediaProxyHandler не сохраняется и не очищается через clearTimeout.'
                );
            }
        }

        // 6. SYNC_FS_IN_SERVER
        const syncWriteRe = /\bfs\.(?:writeFileSync|readFileSync)\s*\(/g;
        for (const m of content.matchAll(syncWriteRe)) {
            if (!content.includes('@harness-ignore: sync-fs-server')) {
                addViolation(
                    'SYNC_FS_IN_SERVER',
                    'MEDIUM',
                    relPath,
                    lineOf(content, m.index),
                    `Синхронный ${m[0].replace('(', '')}() в сетевом сервере блокирует event loop.`
                );
            }
        }

        // 7. LAN_UNAUTH_MEDIA_ENDPOINT
        const mediaRouteMatch = /\.get\s*\(\s*['"`]\/media\/:id['"`]/.exec(content);
        if (mediaRouteMatch) {
            const routeBlock = content.slice(mediaRouteMatch.index, mediaRouteMatch.index + 500);
            const hasAuthCheck = /token|authorization|isAuthenticated|verifyToken|validateToken/i.test(routeBlock);
            if (!hasAuthCheck && !content.includes('@harness-ignore: lan-unauth-media')) {
                addViolation(
                    'LAN_UNAUTH_MEDIA_ENDPOINT',
                    'BLOCKER',
                    relPath,
                    lineOf(content, mediaRouteMatch.index),
                    'HTTP-эндпоинт GET /media/:id работает без проверки токена сессии.'
                );
            }
        }
    }

    console.log(`🛡️ [LAN Server Hygiene Gate] Проверено ${files.length} файлов: найдено ${violations.length} нарушений.`);
    for (const v of violations) {
        console.error(`  ✖ [${v.severity}] [${v.rule}] ${v.file}:${v.line} — ${v.message}`);
    }

    return { violations };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
    const { violations } = runLanServerHygieneGate(rootDir);
    if (violations.length > 0) process.exit(1);
}

export { runLanServerHygieneGate };
