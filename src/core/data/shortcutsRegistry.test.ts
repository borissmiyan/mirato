import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { SHORTCUT_SECTIONS, SHORTCUTS_REGISTRY, resolveShortcutKeys } from './shortcutsRegistry';

const ROOT = path.resolve(__dirname, '../../..');

describe('shortcutsRegistry — Single Source of Truth & Drift Gate', () => {
    it('has unique IDs, valid sections, and non-empty keys for every entry', () => {
        const validSections = new Set(SHORTCUT_SECTIONS.map((s) => s.id));
        const ids = new Set<string>();

        for (const entry of SHORTCUTS_REGISTRY) {
            expect(entry.id.trim().length).toBeGreaterThan(0);
            expect(ids.has(entry.id)).toBe(false);
            ids.add(entry.id);
            expect(validSections.has(entry.section)).toBe(true);
            expect(entry.keys.length).toBeGreaterThan(0);
        }
    });

    it('resolves MOD token correctly for macOS and Windows/Linux', () => {
        expect(resolveShortcutKeys(['MOD', 'Shift', 'Z'], true)).toEqual(['⌘', 'Shift', 'Z']);
        expect(resolveShortcutKeys(['MOD', 'Shift', 'Z'], false)).toEqual(['Ctrl', 'Shift', 'Z']);
    });

    it('covers every KeyboardEvent.code handled in useGlobalShortcuts and presentationHotkeysExecutor', () => {
        const handlerFiles = [
            'src/app/hooks/useGlobalShortcuts.ts',
            'src/app/hooks/presentationHotkeysExecutor.ts',
            'src/features/presenter/components/timeline/hooks/useTimelineShortcuts.ts',
            'src/features/presenter/components/slide-editor/hooks/useCanvasShortcuts.ts',
        ];

        const handledCodes = new Set<string>();
        const codeRegex = /e\.code\s*===\s*'([A-Za-z0-9]+)'/g;

        for (const rel of handlerFiles) {
            const content = fs.readFileSync(path.join(ROOT, rel), 'utf-8');
            let match: RegExpExecArray | null;
            while ((match = codeRegex.exec(content)) !== null) {
                if (match[1] !== 'Space') {
                    handledCodes.add(match[1]);
                }
            }
        }

        const documentedCodes = new Set<string>();
        for (const entry of SHORTCUTS_REGISTRY) {
            for (const code of entry.codes ?? []) {
                documentedCodes.add(code);
            }
        }

        const missing = Array.from(handledCodes).filter((code) => !documentedCodes.has(code));
        expect(missing).toEqual([]);
    });
});
