import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runLanServerHygieneGate } from '../verify-lan-server-hygiene.mjs';

const tmpDirs = [];

function makeFixture(files) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-lan-'));
    tmpDirs.push(dir);
    for (const [rel, content] of Object.entries(files)) {
        const full = path.join(dir, rel);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, content, 'utf8');
    }
    return dir;
}

afterEach(() => {
    while (tmpDirs.length > 0) {
        fs.rmSync(tmpDirs.pop(), { recursive: true, force: true });
    }
});

describe('verify-lan-server-hygiene (Layer A)', () => {
    it('flags Math.random PIN, wildcard CORS, non-constant-time token compare, and missing WS maxPayload', () => {
        const root = makeFixture({
            'electron/remote/RemoteAuthManager.ts': `
                export function generatePin() {
                    return String(Math.floor(1000 + Math.random() * 9000));
                }
                export function verifyToken(token: string, expected: string) {
                    return token === expected;
                }
            `,
            'electron/remote-server.ts': `
                import { WebSocketServer } from 'ws';
                res.setHeader('Access-Control-Allow-Origin', '*');
                const wss = new WebSocketServer({ server, maxPayload: 100 * 1024 * 1024 });
            `,
        });

        const { violations } = runLanServerHygieneGate(root);
        const rules = new Set(violations.map((v) => v.rule));
        expect(rules.has('WEAK_RANDOM_AUTH_SECRET')).toBe(true);
        expect(rules.has('LAN_WILDCARD_CORS')).toBe(true);
        expect(rules.has('WS_EXCESSIVE_MAX_PAYLOAD')).toBe(true);
    });

    it('passes on hardened LAN auth and bounded WebSocketServer', () => {
        const root = makeFixture({
            'electron/remote/RemoteAuthManager.ts': `
                import crypto from 'node:crypto';
                export function generatePin() {
                    return String(crypto.randomInt(1000, 10000));
                }
                export function verifyToken(token: string, expected: string) {
                    const a = Buffer.from(token);
                    const b = Buffer.from(expected);
                    return a.length === b.length && crypto.timingSafeEqual(a, b);
                }
            `,
            'electron/remote-server.ts': `
                import { WebSocketServer } from 'ws';
                const wss = new WebSocketServer({ server, maxPayload: 1024 * 1024 });
            `,
        });

        const { violations } = runLanServerHygieneGate(root);
        expect(violations).toEqual([]);
    });
});
