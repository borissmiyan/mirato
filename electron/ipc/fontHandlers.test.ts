// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ipcHandlers = new Map<string, (...args: unknown[]) => unknown>();
const startWakeMock = vi.fn(() => 77);
const stopWakeMock = vi.fn();
let fakeHome = '';

vi.mock('electron', () => ({
    ipcMain: {
        handle: (ch: string, fn: (...args: unknown[]) => unknown) => ipcHandlers.set(ch, fn),
    },
    powerSaveBlocker: {
        start: () => startWakeMock(),
        stop: (id: number) => stopWakeMock(id),
    },
}));

vi.mock('os', async (importOriginal) => {
    const actual = await importOriginal<typeof import('os')>();
    return {
        ...actual,
        default: { ...actual, homedir: () => fakeHome },
        homedir: () => fakeHome,
    };
});

import { registerFontHandlers } from './fontHandlers';

describe('fontHandlers (system font install & display wake lock)', () => {
    beforeEach(() => {
        fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'mirato-fonts-'));
        ipcHandlers.clear();
        vi.clearAllMocks();
        registerFontHandlers();
    });

    afterEach(() => {
        fs.rmSync(fakeHome, { recursive: true, force: true });
    });

    it('installs font bytes to user font directory and sanitizes path traversal filenames', async () => {
        const res = (await ipcHandlers.get('font:install-system')!(
            {},
            { fileName: '../../EvilFont.ttf', data: [0, 1, 0, 0], fontName: 'EvilFont' },
        )) as { success: boolean; path?: string };

        expect(res.success).toBe(true);
        expect(res.path).toBeDefined();
        expect(path.basename(res.path!)).toBe('EvilFont.ttf');
        expect(fs.existsSync(res.path!)).toBe(true);
    });

    it('power:set-wake-lock starts and stops powerSaveBlocker idempotently', () => {
        const handler = ipcHandlers.get('power:set-wake-lock')!;

        handler({}, true);
        handler({}, true); // second enable should not double-start
        expect(startWakeMock).toHaveBeenCalledTimes(1);

        handler({}, false);
        handler({}, false); // second disable should not double-stop
        expect(stopWakeMock).toHaveBeenCalledTimes(1);
        expect(stopWakeMock).toHaveBeenCalledWith(77);
    });
});
