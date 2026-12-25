import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { IAudioScope, IPresentationFile } from '@/core/types';

// In-memory Dexie mock for deterministic hermetic testing
const presentationsStore = new Map<string, IPresentationFile>();
const audioScopesStore = new Map<string, IAudioScope>();

vi.mock('@/core/db', () => ({
    db: {
        presentationFiles: {
            get: vi.fn(async (id: string) => presentationsStore.get(id)),
            add: vi.fn(async (pres: IPresentationFile) => {
                presentationsStore.set(pres.id, pres);
                return pres.id;
            }),
        },
        audioScopes: {
            get: vi.fn(async (id: string) => audioScopesStore.get(id)),
            add: vi.fn(async (scope: IAudioScope) => {
                audioScopesStore.set(scope.id, scope);
                return scope.id;
            }),
            bulkPut: vi.fn(async (scopes: IAudioScope[]) => {
                for (const s of scopes) audioScopesStore.set(s.id, s);
            }),
            delete: vi.fn(async (id: string) => {
                audioScopesStore.delete(id);
            }),
            where: vi.fn((field: string) => ({
                equals: vi.fn((val: string) => ({
                    toArray: vi.fn(async () =>
                        Array.from(audioScopesStore.values()).filter(
                            s => (s as unknown as Record<string, unknown>)[field] === val
                        )
                    ),
                    delete: vi.fn(async () => {
                        for (const [k, s] of audioScopesStore.entries()) {
                            if ((s as unknown as Record<string, unknown>)[field] === val) {
                                audioScopesStore.delete(k);
                            }
                        }
                    }),
                })),
            })),
        },
        transaction: vi.fn(async (_mode: string, _tables: unknown[], fn: () => Promise<void>) => {
            await fn();
        }),
    },
}));

import {
    cloneAudioScopesForPresentation,
    clonePresentationWithAudio,
    deleteAudioScopesForPresentation,
} from './presentationCloneService';

function makePresentation(id: string, slideIds: string[]): IPresentationFile {
    return {
        id,
        name: 'Worship Deck',
        isMaster: false,
        ektpHash: 'hash-abc',
        slides: slideIds.map((sid, order) => ({
            id: sid,
            type: 'normal' as const,
            order,
            blockId: 'default',
            templateId: 'default',
            content: { variables: {}, canvasItems: [] },
        })),
        createdAt: new Date('2026-01-01T00:00:00Z'),
        updatedAt: new Date('2026-01-01T00:00:00Z'),
    };
}

describe('presentationCloneService', () => {
    beforeEach(() => {
        presentationsStore.clear();
        audioScopesStore.clear();
    });

    it('clones presentation together with db.audioScopes preserving slide IDs', async () => {
        const pres = makePresentation('pres-1', ['s1', 's2', 's3']);
        presentationsStore.set(pres.id, pres);
        audioScopesStore.set('scope-1', {
            id: 'scope-1',
            presentationId: 'pres-1',
            startSlideId: 's1',
            endSlideId: 's2',
            fileId: 'audio-hash-1',
            fileName: 'song.mp3',
            volume: 0.9,
            loop: false,
        });

        const result = await clonePresentationWithAudio('pres-1', {
            name: 'Worship Deck (Copy)',
            serviceId: 'srv-1',
        });

        expect(result).not.toBeNull();
        expect(result!.id).not.toBe('pres-1');
        expect(result!.presentation.ektpHash).toBeUndefined();
        expect(result!.presentation.audioScopes).toBeUndefined();
        expect(result!.copiedScopesCount).toBe(1);

        const clonedScopes = Array.from(audioScopesStore.values()).filter(
            s => s.presentationId === result!.id
        );
        expect(clonedScopes).toHaveLength(1);
        expect(clonedScopes[0].id).not.toBe('scope-1');
        expect(clonedScopes[0].startSlideId).toBe('s1');
        expect(clonedScopes[0].endSlideId).toBe('s2');
        expect(clonedScopes[0].fileId).toBe('audio-hash-1');
    });

    it('remaps startSlideId and endSlideId when regenerateSlideIds is true', async () => {
        const pres = makePresentation('pres-1', ['s1', 's2', 's3']);
        presentationsStore.set(pres.id, pres);
        audioScopesStore.set('scope-1', {
            id: 'scope-1',
            presentationId: 'pres-1',
            startSlideId: 's1',
            endSlideId: 's3',
            fileId: 'audio-hash-1',
            volume: 1,
            loop: true,
        });

        const result = await clonePresentationWithAudio(
            'pres-1',
            { serviceId: 'srv-2' },
            { regenerateSlideIds: true }
        );

        expect(result).not.toBeNull();
        const newS1 = result!.slideIdMap.get('s1');
        const newS3 = result!.slideIdMap.get('s3');
        expect(newS1).toBeTruthy();
        expect(newS1).not.toBe('s1');

        const clonedScopes = Array.from(audioScopesStore.values()).filter(
            s => s.presentationId === result!.id
        );
        expect(clonedScopes).toHaveLength(1);
        expect(clonedScopes[0].startSlideId).toBe(newS1);
        expect(clonedScopes[0].endSlideId).toBe(newS3);
    });

    it('clamps overlapping audioScopes when cloning a partial subset of slides', async () => {
        const pres = makePresentation('pres-1', ['s1', 's2', 's3', 's4']);
        presentationsStore.set(pres.id, pres);
        audioScopesStore.set('scope-1', {
            id: 'scope-1',
            presentationId: 'pres-1',
            startSlideId: 's1',
            endSlideId: 's4',
            fileId: 'audio-hash-1',
            volume: 1,
            loop: false,
        });

        const result = await clonePresentationWithAudio(
            'pres-1',
            { serviceId: 'srv-2' },
            { regenerateSlideIds: true, slideFilterIds: ['s2', 's3'] }
        );

        expect(result).not.toBeNull();
        expect(result!.presentation.slides).toHaveLength(2);
        const clonedScopes = Array.from(audioScopesStore.values()).filter(
            s => s.presentationId === result!.id
        );
        expect(clonedScopes).toHaveLength(1);
        expect(clonedScopes[0].startSlideId).toBe(result!.slideIdMap.get('s2'));
        expect(clonedScopes[0].endSlideId).toBe(result!.slideIdMap.get('s3'));
    });

    it('deletes audioScopes cleanly for a presentation', async () => {
        audioScopesStore.set('scope-a', {
            id: 'scope-a',
            presentationId: 'temp-1',
            startSlideId: 's1',
            endSlideId: 's1',
            fileId: 'f1',
            volume: 1,
            loop: false,
        });
        audioScopesStore.set('scope-b', {
            id: 'scope-b',
            presentationId: 'keep-1',
            startSlideId: 's1',
            endSlideId: 's1',
            fileId: 'f2',
            volume: 1,
            loop: false,
        });

        await deleteAudioScopesForPresentation('temp-1');
        expect(audioScopesStore.has('scope-a')).toBe(false);
        expect(audioScopesStore.has('scope-b')).toBe(true);
    });

    it('returns empty array if source presentation has no audioScopes', async () => {
        presentationsStore.set('pres-empty', makePresentation('pres-empty', ['s1']));
        const copied = await cloneAudioScopesForPresentation('pres-empty', 'pres-target');
        expect(copied).toEqual([]);
    });
});
