import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runPresenterContractsGate } from '../verify-presenter-contracts.mjs';

const tmpDirs = [];

function makeFixture(files) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-presenter-'));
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

describe('verify-presenter-contracts (Layer B)', () => {
    it('flags broken undo/redo, hidden projector LAN broadcast, and split-slide overwrite by order', () => {
        const root = makeFixture({
            'src/core/store/historyStore.ts': `
                export const store = {
                    undo: () => {
                        const snapshotToRestore = past.pop();
                        set({ future: [snapshotToRestore, ...future] });
                    },
                };
            `,
            'electron/remote-server.ts': `
                for (const win of BrowserWindow.getAllWindows()) {
                    win.webContents.send('projector-command', cmd);
                }
            `,
            'src/features/presenter/services/ektpService.ts': `
                const fileName = \`slide-\${slide.order}.json\`;
            `,
        });

        const { violations } = runPresenterContractsGate(root);
        const rules = new Set(violations.map((v) => v.rule));
        expect(rules.has('HISTORY_REDO_SAVES_OLD_STATE')).toBe(true);
        expect(rules.has('LAN_HIDDEN_PROJECTOR_BROADCAST')).toBe(true);
        expect(rules.has('EKTP_SPLIT_OVERWRITE_BY_ORDER')).toBe(true);
    });

    it('passes when projector-command checks isVisible() and split slides use unique slide.id', () => {
        const root = makeFixture({
            'electron/remote-server.ts': `
                for (const win of BrowserWindow.getAllWindows()) {
                    if (win.isVisible()) {
                        win.webContents.send('projector-command', cmd);
                    }
                }
            `,
            'src/features/presenter/services/ektpService.ts': `
                const fileName = \`slide-\${slide.id}.json\`;
            `,
        });

        const { violations } = runPresenterContractsGate(root);
        expect(violations).toEqual([]);
    });
});
