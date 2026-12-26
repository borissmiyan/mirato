import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runDesktopLicensingGate } from '../verify-desktop-licensing.mjs';

const tmpDirs = [];

function makeFixture(files) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-licensing-'));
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

describe('verify-desktop-licensing (Layer A)', () => {
    it('flags service_role key in bundle, unsigned localStorage license flag, and online-only license check', () => {
        const root = makeFixture({
            'src/supabaseClient.ts': `
                export const key = import.meta.env.VITE_SUPABASE_SERVICE_ROLE;
            `,
            'electron/auth.ts': `
                const role = 'service_role';
                store.set('isPro', true);
            `,
            'src/services/licenseService.ts': `
                export async function checkLicense() {
                    const res = await fetch('https://api.example.com/license');
                    return res.ok;
                }
            `,
        });

        const { violations } = runDesktopLicensingGate(root);
        const rules = new Set(violations.map((v) => v.rule));
        expect(rules.has('DESKTOP_SERVICE_ROLE_IN_BUNDLE')).toBe(true);
        expect(rules.has('DESKTOP_UNSIGNED_LICENSE_FLAG')).toBe(true);
        expect(rules.has('DESKTOP_LICENSE_NO_OFFLINE_GRACE')).toBe(true);
    });

    it('passes on signed offline-grace license service and ignores unrelated isProjector flags or comments', () => {
        const root = makeFixture({
            'src/views/Projector.ts': `
                // Never use SUPABASE_SERVICE_ROLE_KEY in client code
                localStorage.setItem('isProjector', 'true');
            `,
            'src/services/licenseService.ts': `
                export async function checkLicense(token: string) {
                    const verified = await crypto.subtle.verify('Ed25519', pubKey, sig, data);
                    if (!verified) return false;
                    try {
                        const res = await fetch('https://api.example.com/license');
                        return res.ok;
                    } catch {
                        // Offline grace period fallback using cached signed token
                        return Date.now() < cached.expiresAt;
                    }
                }
            `,
        });

        const { violations } = runDesktopLicensingGate(root);
        expect(violations).toEqual([]);
    });
});
