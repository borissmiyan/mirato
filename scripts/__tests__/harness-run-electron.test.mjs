import { describe, expect, it } from 'vitest';
import { selectGatesForChangedFiles } from '../harness-run.mjs';

describe('harness-run --changed Electron & Desktop routing', () => {
    it('routes electron/ edits to all Electron security, LAN, offline, multiwindow, and licensing gates', () => {
        const gates = selectGatesForChangedFiles(['electron/main.ts']);
        expect(gates).toContain('verify-electron-security');
        expect(gates).toContain('verify-lan-server-hygiene');
        expect(gates).toContain('verify-offline-and-packaging');
        expect(gates).toContain('verify-multiwindow-and-react-state');
        expect(gates).toContain('verify-desktop-licensing');
    });

    it('routes vite.config.ts to verify-offline-and-packaging', () => {
        const gates = selectGatesForChangedFiles(['vite.config.ts']);
        expect(gates).toEqual(['verify-offline-and-packaging']);
    });

    it('routes root HTML entry points to verify-electron-security', () => {
        const gates = selectGatesForChangedFiles(['projector.html']);
        expect(gates).toEqual(['verify-electron-security']);
    });
});
