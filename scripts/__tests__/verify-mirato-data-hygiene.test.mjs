import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runMiratoDataHygieneGate } from '../verify-mirato-data-hygiene.mjs';

const tmpDirs = [];

function makeFixture(files) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-mirato-data-'));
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

describe('verify-mirato-data-hygiene', () => {
    it('flags missing backup table, unscoped live query, whole-store subscription, and persisted blob URL', () => {
        const root = makeFixture({
            'src/core/db/index.ts': `
                export class DB extends Dexie {
                    constructor() {
                        super('test');
                        this.version(1).stores({
                            serviceFiles: 'id',
                            newUserTable: 'id',
                        });
                    }
                }
            `,
            'src/core/services/autoBackupService.ts': `
                export class AutoBackupService {
                    public static async createSnapshot() {
                        const s = await db.serviceFiles.toArray();
                        return s;
                    }
                    public static async restoreFromSnapshotJson() {
                        await db.serviceFiles.bulkPut([]);
                    }
                }
            `,
            'src/features/BadComponent.tsx': `
                export function BadComponent() {
                    const store = usePresentationStore();
                    const all = useLiveQuery(() => db.presentationFiles.toArray(), []);
                    const save = () => db.mediaPool.add({ id: '1', path: URL.createObjectURL(blob) });
                    return null;
                }
            `,
        });

        const { violations } = runMiratoDataHygieneGate(root);
        const rules = new Set(violations.map((v) => v.rule));
        expect(rules.has('BACKUP_MISSING_DEXIE_TABLE')).toBe(true);
        expect(rules.has('DEXIE_FULL_TABLE_LIVE_QUERY')).toBe(true);
        expect(rules.has('ZUSTAND_WHOLE_STORE_SUBSCRIPTION')).toBe(true);
        expect(rules.has('PERSISTED_BLOB_URL_WRITE')).toBe(true);
    });

    it('passes when tables are backed up, queries are indexed, and selectors are used', () => {
        const root = makeFixture({
            'src/core/db/index.ts': `
                export class DB extends Dexie {
                    constructor() {
                        super('test');
                        this.version(1).stores({
                            serviceFiles: 'id',
                            verses: '++id',
                        });
                    }
                }
            `,
            'src/core/services/autoBackupService.ts': `
                export class AutoBackupService {
                    public static async createSnapshot() {
                        const s = await db.serviceFiles.toArray();
                        return s;
                    }
                    public static async restoreFromSnapshotJson() {
                        await db.serviceFiles.bulkPut([]);
                    }
                }
            `,
            'src/features/GoodComponent.tsx': `
                export function GoodComponent() {
                    const activeId = usePresentationStore((s) => s.activePresentationId);
                    const scoped = useLiveQuery(() => db.presentationFiles.where('serviceId').equals('s1').toArray(), []);
                    return activeId ? scoped : null;
                }
            `,
        });

        const { violations } = runMiratoDataHygieneGate(root);
        expect(violations).toEqual([]);
    });
});
