// @vitest-environment node
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('Electron Packaging & Release Manifest Integrity', () => {
    const rootDir = process.cwd();

    it('package.json defines valid electron-builder config for macOS and Windows with required entrypoints', () => {
        const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf-8')) as {
            main?: string;
            version?: string;
            build?: {
                appId?: string;
                productName?: string;
                files?: string[];
                mac?: Record<string, unknown>;
                win?: Record<string, unknown>;
            };
        };

        expect(pkg.main).toBe('dist-electron/main.js');
        expect(pkg.version).toMatch(/^\d+\.\d+\.\d+/);
        expect(pkg.build?.appId).toBeTruthy();
        expect(pkg.build?.productName).toBe('Mirato');
        expect(pkg.build?.mac).toBeDefined();
        expect(pkg.build?.win).toBeDefined();
    });

    it('all multi-window HTML entrypoints exist at project root for Vite & Electron builds', () => {
        for (const htmlFile of ['index.html', 'projector.html', 'stage.html', 'remote.html']) {
            const p = path.join(rootDir, htmlFile);
            expect(fs.existsSync(p)).toBe(true);
            const content = fs.readFileSync(p, 'utf-8');
            expect(content).toContain('<script type="module"');
        }
    });
});
