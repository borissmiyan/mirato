#!/usr/bin/env node
// scripts/verify-ipc-contracts.mjs
// 🛡️ [Electron IPC Channel Contract Gate — Mirato Harness]
// Verifies static contract parity between:
//   1. `electron/preload.ts` (`ALLOWED_CHANNELS` & direct `ipcRenderer.*` wrappers)
//   2. `electron/**` (`ipcMain.handle`, `ipcMain.on`)
//   3. `src/**` (`IpcService.invoke/send/on`, `ipcRenderer.invoke/send/on`)
//
// Catches dead/typo'd IPC channels and runtime `Blocked unauthorized IPC ... channel` crashes.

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

function extractSetLiterals(source, propName) {
    const out = new Map();
    const re = new RegExp(`\\b${propName}\\s*:\\s*new\\s+Set\\s*\\(\\s*\\[([\\s\\S]*?)\\]\\s*\\)`, 'm');
    const m = re.exec(source);
    if (!m) return out;
    const block = m[1];
    const blockStart = m.index + m[0].indexOf('[');
    const strRe = /['"`]([a-zA-Z0-9_.:-]+)['"`]/g;
    let sm;
    while ((sm = strRe.exec(block)) !== null) {
        out.set(sm[1], lineOf(source, blockStart + sm.index));
    }
    return out;
}

function extractChannelCalls(source, regex) {
    const calls = [];
    regex.lastIndex = 0;
    let m;
    while ((m = regex.exec(source)) !== null) {
        calls.push({ channel: m[1], line: lineOf(source, m.index) });
    }
    return calls;
}

function hasIgnoreComment(rawSource, line) {
    const lines = rawSource.split('\n');
    const cur = lines[line - 1] || '';
    const prev = lines[line - 2] || '';
    return /@ipc-contract-ignore/.test(cur) || /@ipc-contract-ignore/.test(prev);
}

export function runIpcContractsGate(targetRoot = rootDir) {
    const violations = [];
    const preloadRel = 'electron/preload.ts';
    const preloadPath = path.join(targetRoot, preloadRel);
    if (!fs.existsSync(preloadPath)) {
        return { violations, stats: { skipped: true } };
    }

    const preloadRaw = fs.readFileSync(preloadPath, 'utf8');
    const preloadClean = stripCommentsPreserveLines(preloadRaw);

    const allowedInvoke = extractSetLiterals(preloadClean, 'invoke');
    const allowedSend = extractSetLiterals(preloadClean, 'send');
    const allowedOn = extractSetLiterals(preloadClean, 'on');

    const preloadDirectInvoke = extractChannelCalls(preloadClean, /\bipcRenderer\.invoke\s*\(\s*['"]([a-zA-Z0-9_.:-]+)['"]/g);
    const preloadDirectSend = extractChannelCalls(preloadClean, /\bipcRenderer\.send\s*\(\s*['"]([a-zA-Z0-9_.:-]+)['"]/g);

    // 1. Collect all ipcMain.handle / ipcMain.on in electron/**
    const electronFiles = walkFiles(path.join(targetRoot, 'electron'), ['.ts', '.js', '.mjs', '.cjs']);
    const handledInvoke = new Set();
    const handledSend = new Set();

    for (const fp of electronFiles) {
        const rel = path.relative(targetRoot, fp).replace(/\\/g, '/');
        if (rel === preloadRel) continue;
        const clean = stripCommentsPreserveLines(fs.readFileSync(fp, 'utf8'));
        for (const c of extractChannelCalls(clean, /\bipcMain\.handle(?:Once)?\s*\(\s*['"]([a-zA-Z0-9_.:-]+)['"]/g)) {
            handledInvoke.add(c.channel);
        }
        for (const c of extractChannelCalls(clean, /\bipcMain\.(?:on|once)\s*\(\s*['"]([a-zA-Z0-9_.:-]+)['"]/g)) {
            handledSend.add(c.channel);
        }

        // Check that every *.webContents.send(...) is guarded by isDestroyed() in the preceding 6 lines
        const raw = fs.readFileSync(fp, 'utf8');
        const rawLines = raw.split('\n');
        const wcSendRe = /([a-zA-Z0-9_$()?.]+)\.webContents\.send\s*\(\s*['"]([a-zA-Z0-9_.:-]+)['"]/g;
        let wm;
        while ((wm = wcSendRe.exec(clean)) !== null) {
            const line = lineOf(clean, wm.index);
            if (hasIgnoreComment(raw, line)) continue;
            const windowCtx = rawLines.slice(Math.max(0, line - 12), line).join('\n');
            if (!/isDestroyed\s*\(\s*\)/.test(windowCtx)) {
                violations.push({
                    rule: 'ELECTRON_UNSAFE_WEBCONTENTS_SEND',
                    file: rel,
                    line,
                    channel: wm[2],
                    message: `Вызов ${wm[1]}.webContents.send('${wm[2]}') без проверки !isDestroyed() в ближайших строках — риск краша 'Object has been destroyed' при закрытом окне.`,
                });
            }
        }
    }

    // 2. Verify ALLOWED_CHANNELS.invoke & preload direct invokes have ipcMain.handle
    for (const [channel, line] of allowedInvoke.entries()) {
        if (!handledInvoke.has(channel) && !hasIgnoreComment(preloadRaw, line)) {
            violations.push({
                rule: 'IPC_UNHANDLED_INVOKE',
                file: preloadRel,
                line,
                channel,
                message: `Канал '${channel}' разрешён в ALLOWED_CHANNELS.invoke, но в electron/ нет ipcMain.handle('${channel}').`,
            });
        }
    }

    for (const call of preloadDirectInvoke) {
        if (!handledInvoke.has(call.channel) && !hasIgnoreComment(preloadRaw, call.line)) {
            violations.push({
                rule: 'IPC_UNHANDLED_INVOKE',
                file: preloadRel,
                line: call.line,
                channel: call.channel,
                message: `Preload вызывает ipcRenderer.invoke('${call.channel}'), но в electron/ нет ipcMain.handle('${call.channel}').`,
            });
        }
    }

    // 3. Verify ALLOWED_CHANNELS.send & preload direct sends have ipcMain.on
    for (const [channel, line] of allowedSend.entries()) {
        if (!handledSend.has(channel) && !hasIgnoreComment(preloadRaw, line)) {
            violations.push({
                rule: 'IPC_UNHANDLED_SEND',
                file: preloadRel,
                line,
                channel,
                message: `Канал '${channel}' разрешён в ALLOWED_CHANNELS.send, но в electron/ нет ipcMain.on('${channel}').`,
            });
        }
    }

    for (const call of preloadDirectSend) {
        if (!handledSend.has(call.channel) && !hasIgnoreComment(preloadRaw, call.line)) {
            violations.push({
                rule: 'IPC_UNHANDLED_SEND',
                file: preloadRel,
                line: call.line,
                channel: call.channel,
                message: `Preload вызывает ipcRenderer.send('${call.channel}'), но в electron/ нет ipcMain.on('${call.channel}').`,
            });
        }
    }

    // 4. Verify renderer src/** calls match ALLOWED_CHANNELS and main handlers
    const srcFiles = walkFiles(path.join(targetRoot, 'src'), ['.ts', '.tsx']);
    const invokeRe = /\b(?:IpcService|ipcRenderer)\.invoke\s*(?:<[^>]*>)?\s*\(\s*['"]([a-zA-Z0-9_.:-]+)['"]/g;
    const sendRe = /\b(?:IpcService|ipcRenderer)\.send\s*\(\s*['"]([a-zA-Z0-9_.:-]+)['"]/g;
    const onRe = /\b(?:IpcService|ipcRenderer)\.on\s*\(\s*['"]([a-zA-Z0-9_.:-]+)['"]/g;

    for (const fp of srcFiles) {
        const rel = path.relative(targetRoot, fp).replace(/\\/g, '/');
        const raw = fs.readFileSync(fp, 'utf8');
        const clean = stripCommentsPreserveLines(raw);

        for (const call of extractChannelCalls(clean, invokeRe)) {
            if (hasIgnoreComment(raw, call.line)) continue;
            if (allowedInvoke.size > 0 && !allowedInvoke.has(call.channel)) {
                violations.push({
                    rule: 'IPC_UNALLOWED_INVOKE',
                    file: rel,
                    line: call.line,
                    channel: call.channel,
                    message: `Вызов invoke('${call.channel}') отсутствует в ALLOWED_CHANNELS.invoke (electron/preload.ts) — будет заблокирован в runtime.`,
                });
            } else if (!handledInvoke.has(call.channel)) {
                violations.push({
                    rule: 'IPC_UNHANDLED_INVOKE',
                    file: rel,
                    line: call.line,
                    channel: call.channel,
                    message: `Вызов invoke('${call.channel}') не имеет обработчика ipcMain.handle('${call.channel}') в electron/.`,
                });
            }
        }

        for (const call of extractChannelCalls(clean, sendRe)) {
            if (hasIgnoreComment(raw, call.line)) continue;
            if (allowedSend.size > 0 && !allowedSend.has(call.channel)) {
                violations.push({
                    rule: 'IPC_UNALLOWED_SEND',
                    file: rel,
                    line: call.line,
                    channel: call.channel,
                    message: `Вызов send('${call.channel}') отсутствует в ALLOWED_CHANNELS.send (electron/preload.ts) — будет заблокирован в runtime.`,
                });
            } else if (!handledSend.has(call.channel)) {
                violations.push({
                    rule: 'IPC_UNHANDLED_SEND',
                    file: rel,
                    line: call.line,
                    channel: call.channel,
                    message: `Вызов send('${call.channel}') не имеет обработчика ipcMain.on('${call.channel}') в electron/.`,
                });
            }
        }

        for (const call of extractChannelCalls(clean, onRe)) {
            if (hasIgnoreComment(raw, call.line)) continue;
            if (allowedOn.size > 0 && !allowedOn.has(call.channel)) {
                violations.push({
                    rule: 'IPC_UNALLOWED_ON',
                    file: rel,
                    line: call.line,
                    channel: call.channel,
                    message: `Подписка on('${call.channel}') отсутствует в ALLOWED_CHANNELS.on (electron/preload.ts) — будет заблокирована в runtime.`,
                });
            }
        }
    }

    return {
        violations,
        stats: {
            skipped: false,
            allowedInvoke: allowedInvoke.size,
            allowedSend: allowedSend.size,
            allowedOn: allowedOn.size,
            handledInvoke: handledInvoke.size,
            handledSend: handledSend.size,
            srcFiles: srcFiles.length,
        },
    };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
    const { violations, stats } = runIpcContractsGate(rootDir);
    if (stats.skipped) {
        console.log('ℹ️ [IPC Contracts Gate] electron/preload.ts не найден — пропуск.');
        process.exit(0);
    }
    if (violations.length > 0) {
        console.error('\n' + '='.repeat(74));
        console.error(`🛑 [IPC CONTRACTS GATE] НАРУШЕНИЙ КОНТРАКТА IPC: ${violations.length}`);
        console.error('='.repeat(74));
        for (const v of violations) {
            console.error(`  ❌ [${v.rule}] ${v.file}:${v.line} (${v.channel})`);
            console.error(`     ${v.message}`);
        }
        console.error('='.repeat(74) + '\n');
        process.exit(1);
    }
    console.log(
        `🛡️ [IPC Contracts Gate] Контракт подтверждён: invoke=${stats.allowedInvoke}/${stats.handledInvoke}, send=${stats.allowedSend}/${stats.handledSend}, on=${stats.allowedOn} (${stats.srcFiles} src файлов).`
    );
}
