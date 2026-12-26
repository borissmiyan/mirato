import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runMultiWindowAndReactStateGate } from '../verify-multiwindow-and-react-state.mjs';

const tmpDirs = [];

function makeFixture(files) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-multiwin-'));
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

describe('verify-multiwindow-and-react-state (Layer A)', () => {
    it('flags secondary window persist mutation, side effect in setState updater, missing ErrorBoundary, and async nav without race guard', () => {
        const root = makeFixture({
            'src/store/useSettingsStore.ts': `
                import { create } from 'zustand';
                import { persist } from 'zustand/middleware';
                export const useSettingsStore = create(persist((set) => ({ setTheme: (t: string) => set({ t }) }), { name: 'settings' }));
            `,
            'src/views/ProjectorView.tsx': `
                import { useSettingsStore } from '../store/useSettingsStore';
                export function ProjectorView() {
                    useSettingsStore.getState().setTheme('dark');
                    return null;
                }
            `,
            'src/components/Picker.tsx': `
                export function Picker(setState: any) {
                    setState((prev: number) => {
                        localStorage.setItem('k', String(prev));
                        return prev + 1;
                    });
                }
            `,
            'src/remote/main.tsx': `
                import { createRoot } from 'react-dom/client';
                createRoot(document.getElementById('root')!).render(<App />);
            `,
            'src/store/navSlice.ts': `
                export const createNavSlice = () => ({
                    navigateNext: async () => { await Promise.resolve(); },
                });
            `,
        });

        const { violations } = runMultiWindowAndReactStateGate(root);
        const rules = new Set(violations.map((v) => v.rule));
        expect(rules.has('SECONDARY_WINDOW_PERSIST_MUTATION')).toBe(true);
        expect(rules.has('SIDE_EFFECT_IN_STATE_UPDATER')).toBe(true);
        expect(rules.has('REMOTE_MISSING_ERROR_BOUNDARY')).toBe(true);
        expect(rules.has('ASYNC_NAV_NO_RACE_GUARD')).toBe(true);
    });

    it('passes when secondary windows do not mutate persisted stores, updaters are pure, and nav uses sequence guard', () => {
        const root = makeFixture({
            'src/store/useSettingsStore.ts': `
                import { create } from 'zustand';
                import { persist } from 'zustand/middleware';
                export const useSettingsStore = create(persist((set) => ({ setTheme: (t: string) => set({ t }) }), { name: 'settings' }));
            `,
            'src/views/ProjectorView.tsx': `
                export function ProjectorView() { return null; }
            `,
            'src/remote/main.tsx': `
                import { createRoot } from 'react-dom/client';
                createRoot(document.getElementById('root')!).render(<ErrorBoundary><App /></ErrorBoundary>);
            `,
            'src/store/navSlice.ts': `
                let navSeq = 0;
                export const createNavSlice = () => ({
                    navigateNext: async () => {
                        const req = ++navSeq;
                        await Promise.resolve();
                        if (req !== navSeq) return;
                    },
                });
            `,
        });

        const { violations } = runMultiWindowAndReactStateGate(root);
        expect(violations).toEqual([]);
    });
});
