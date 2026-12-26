import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runTsLocalesGate } from '../verify-ts-locales.mjs';

const tmpDirs = [];

function makeFixture(files) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-ts-locales-'));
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

describe('verify-ts-locales', () => {
    it('flags missing keys, placeholder mismatches, and empty values while handling i18next plurals', () => {
        const root = makeFixture({
            'src/core/locales/en/common.ts': `export default {
                "hello": "Hello {{name}}",
                "only_en": "Only EN",
                "empty_test": "Filled",
                "items_one": "{{count}} item",
                "items_other": "{{count}} items",
            };`,
            'src/core/locales/ru/common.ts': `export default {
                "hello": "Привет {{user}}",
                "empty_test": "",
                "items_one": "{{count}} элемент",
                "items_few": "{{count}} элемента",
                "items_many": "{{count}} элементов",
                "items_other": "{{count}} элементов",
            };`,
        });

        const { violations } = runTsLocalesGate(root);
        const summary = violations.map((v) => `${v.rule}:${v.key}`);
        expect(summary).toContain('I18N_MISSING_KEY:common.only_en');
        expect(summary).toContain('I18N_PLACEHOLDER_MISMATCH:common.hello');
        expect(summary).toContain('I18N_EMPTY_VALUE:common.empty_test');
        expect(summary.some((s) => s.includes('items'))).toBe(false);
    });

    it('passes when all namespaces, keys, and placeholders match', () => {
        const root = makeFixture({
            'src/core/locales/en.ts': `import common from './en/common'; export default { ...common };`,
            'src/core/locales/en/common.ts': `export default { "ok": "OK {{n}}" };`,
            'src/core/locales/ru/common.ts': `export default { "ok": "Ок {{n}}" };`,
            'src/app/Good.tsx': `const { t } = useTranslation(); const label = t('ok', { n: 1 });`,
        });

        const { violations } = runTsLocalesGate(root);
        expect(violations).toEqual([]);
    });

    it('flags static t() calls in src/ that reference non-existent locale keys', () => {
        const root = makeFixture({
            'src/core/locales/en.ts': `import common from './en/common'; import hymns from './en/hymns'; export default { ...common, hymns };`,
            'src/core/locales/en/common.ts': `export default { "save": "Save" };`,
            'src/core/locales/ru/common.ts': `export default { "save": "Сохранить" };`,
            'src/core/locales/en/hymns.ts': `export default { "live_btn": "Live" };`,
            'src/core/locales/ru/hymns.ts': `export default { "live_btn": "В эфир" };`,
            'src/app/Bad.tsx': `
                const { t } = useTranslation();
                const a = t('save');
                const b = t('hymns.live_btn');
                const c = t('ghost_key_that_does_not_exist');
            `,
        });

        const { violations } = runTsLocalesGate(root);
        expect(violations.map((v) => `${v.rule}:${v.key}`)).toEqual([
            'I18N_UNDEFINED_T_KEY:ghost_key_that_does_not_exist',
        ]);
    });
});
