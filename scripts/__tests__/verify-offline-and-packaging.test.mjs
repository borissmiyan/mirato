import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runOfflineAndPackagingGate } from '../verify-offline-and-packaging.mjs';

const tmpDirs = [];

function makeFixture(files) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-offline-'));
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

describe('verify-offline-and-packaging (Layer A)', () => {
    it('flags runtime CDN URLs, hardcoded API keys, vite secret exposure, dev pkg in prod deps, unsigned macOS & missing updater', () => {
        const root = makeFixture({
            'src/media.ts': `
                export const wasmUrl = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm/ffmpeg-core.js';
                const UNSPLASH_ACCESS_KEY = 'abc12345678901234567890';
            `,
            'vite.config.ts': `
                export default { define: { 'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY) } };
            `,
            'package.json': JSON.stringify({
                dependencies: { vitest: '^4.0.0' },
                devDependencies: { electron: '^40.0.0' },
                build: { mac: { hardenedRuntime: false } },
            }),
        });

        const { violations } = runOfflineAndPackagingGate(root);
        const rules = new Set(violations.map((v) => v.rule));
        expect(rules.has('RUNTIME_EXTERNAL_CDN')).toBe(true);
        expect(rules.has('HARDCODED_PUBLIC_API_KEY')).toBe(true);
        expect(rules.has('VITE_ENV_SECRET_EXPOSURE')).toBe(true);
        expect(rules.has('DEV_PKG_IN_PROD_DEPS')).toBe(true);
        expect(rules.has('UNSIGNED_RELEASE_CONFIG')).toBe(true);
        expect(rules.has('MISSING_AUTO_UPDATER')).toBe(true);
    });

    it('flags missing electron-updater dep even if autoUpdater.ts exists, and flags missing build.publish', () => {
        const rootMissingDep = makeFixture({
            'electron/updater/autoUpdater.ts': `export const init = () => import('electron-updater');`,
            'package.json': JSON.stringify({
                dependencies: {},
                devDependencies: { electron: '^40.0.0' },
                build: { mac: { hardenedRuntime: true } },
            }),
        });
        expect(runOfflineAndPackagingGate(rootMissingDep).violations.map((v) => v.rule)).toContain('MISSING_AUTO_UPDATER');

        const rootMissingPublish = makeFixture({
            'electron/updater/autoUpdater.ts': `export const init = () => import('electron-updater');`,
            'package.json': JSON.stringify({
                dependencies: { 'electron-updater': '^6.6.2' },
                devDependencies: { electron: '^40.0.0' },
                build: { mac: { hardenedRuntime: true }, publish: {} },
            }),
        });
        expect(runOfflineAndPackagingGate(rootMissingPublish).violations.map((v) => v.rule)).toContain('MISSING_UPDATER_PUBLISH_CONFIG');
    });

    it('passes on offline-bundled app with hardened macOS config, electron-updater dep, and build.publish', () => {
        const root = makeFixture({
            'src/media.ts': `
                import coreURL from '@ffmpeg/core?url';
                export const key = import.meta.env.VITE_UNSPLASH_ACCESS_KEY || '';
                export const wasm = coreURL;
            `,
            'electron/updater/autoUpdater.ts': `
                export async function initAutoUpdater() { return import('electron-updater'); }
            `,
            'package.json': JSON.stringify({
                dependencies: { '@ffmpeg/core': '^0.12.6', 'electron-updater': '^6.6.2' },
                devDependencies: { electron: '^40.0.0' },
                build: {
                    mac: { hardenedRuntime: true },
                    publish: [{ provider: 'github', owner: 'org', repo: 'app' }],
                },
            }),
        });

        const { violations } = runOfflineAndPackagingGate(root);
        expect(violations).toEqual([]);
    });
});
