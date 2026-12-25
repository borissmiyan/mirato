import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { IAudioScope, IMediaItem, IPresentationFile } from '@/core/types';

// Stateful in-memory Dexie store simulating Machine A -> clear -> Machine B
const state = {
    presentations: new Map<string, IPresentationFile>(),
    audioScopes: new Map<string, IAudioScope>(),
    mediaPool: new Map<string, IMediaItem>(),
    backgrounds: new Map<string, { id: string; name: string; data: Blob; mimeType: string }>(),
    logos: new Map<string, { id: string; name: string; data: Blob }>(),
    serviceFiles: new Map<string, { id: string; name: string; presentationIds: string[]; masterPresentationId: string }>(),
};

function clearMachineDb() {
    state.presentations.clear();
    state.audioScopes.clear();
    state.mediaPool.clear();
    state.backgrounds.clear();
    state.logos.clear();
    state.serviceFiles.clear();
}

vi.mock('@/core/db', () => ({
    db: {
        presentationFiles: {
            get: vi.fn(async (id: string) => state.presentations.get(id)),
            add: vi.fn(async (pres: IPresentationFile) => {
                state.presentations.set(pres.id, pres);
                return pres.id;
            }),
            update: vi.fn(async (id: string, changes: Partial<IPresentationFile>) => {
                const existing = state.presentations.get(id);
                if (existing) state.presentations.set(id, { ...existing, ...changes });
            }),
            delete: vi.fn(async (id: string) => {
                state.presentations.delete(id);
            }),
            where: vi.fn((field: string) => ({
                equals: vi.fn((val: string) => ({
                    first: vi.fn(async () =>
                        Array.from(state.presentations.values()).find(
                            p => (p as unknown as Record<string, unknown>)[field] === val
                        )
                    ),
                    toArray: vi.fn(async () =>
                        Array.from(state.presentations.values()).filter(
                            p => (p as unknown as Record<string, unknown>)[field] === val
                        )
                    ),
                })),
            })),
            toArray: vi.fn(async () => Array.from(state.presentations.values())),
        },
        audioScopes: {
            get: vi.fn(async (id: string) => state.audioScopes.get(id)),
            add: vi.fn(async (scope: IAudioScope) => {
                state.audioScopes.set(scope.id, scope);
                return scope.id;
            }),
            bulkPut: vi.fn(async (scopes: IAudioScope[]) => {
                for (const s of scopes) state.audioScopes.set(s.id, s);
            }),
            delete: vi.fn(async (id: string) => {
                state.audioScopes.delete(id);
            }),
            where: vi.fn((field: string) => ({
                equals: vi.fn((val: string) => ({
                    toArray: vi.fn(async () =>
                        Array.from(state.audioScopes.values()).filter(
                            s => (s as unknown as Record<string, unknown>)[field] === val
                        )
                    ),
                    delete: vi.fn(async () => {
                        for (const [k, s] of state.audioScopes.entries()) {
                            if ((s as unknown as Record<string, unknown>)[field] === val) {
                                state.audioScopes.delete(k);
                            }
                        }
                    }),
                })),
            })),
        },
        mediaPool: {
            get: vi.fn(async (id: string) => state.mediaPool.get(id)),
            add: vi.fn(async (item: IMediaItem) => {
                state.mediaPool.set(item.id, item);
                return item.id;
            }),
            each: vi.fn(async (cb: (item: IMediaItem) => void) => {
                for (const item of state.mediaPool.values()) cb(item);
            }),
        },
        backgrounds: {
            get: vi.fn(async (id: string) => state.backgrounds.get(id)),
            add: vi.fn(async (bg: { id: string; name: string; data: Blob; mimeType: string }) => {
                state.backgrounds.set(bg.id, bg);
                return bg.id;
            }),
        },
        logos: {
            get: vi.fn(async (id: string) => state.logos.get(id)),
        },
        serviceFiles: {
            get: vi.fn(async (id: string) => state.serviceFiles.get(id)),
            update: vi.fn(async (id: string, changes: Record<string, unknown>) => {
                const existing = state.serviceFiles.get(id);
                if (existing) state.serviceFiles.set(id, { ...existing, ...changes });
            }),
        },
        transaction: vi.fn(async (_mode: string, _tables: unknown[], fn: () => Promise<void>) => {
            await fn();
        }),
    },
}));

vi.mock('./ThumbnailService', () => ({
    ThumbnailService: {
        generate: vi.fn(async () => null),
    },
}));

vi.mock('./ektpThumbnailHelpers', () => ({
    packSlideThumbnails: vi.fn(async () => {}),
    unpackSlideThumbnails: vi.fn(async () => {}),
}));

vi.mock('@/core/services/fontInstallerService', () => ({
    fontInstallerService: {
        registerFontFace: vi.fn(async () => {}),
        installFontToSystem: vi.fn(async () => {}),
    },
}));

vi.mock('@/core/utils/nameUtils', () => ({
    getUniquePresentationName: vi.fn(async (name: string) => name),
}));

import { EktpService } from './ektpService';
import {
    cloneAudioScopesForPresentation,
    clonePresentationWithAudio,
    deleteAudioScopesForPresentation,
} from './presentationCloneService';
import { migratePresentationAudioScopes } from '../store/slices/navigationMigration';

async function packSamplePresentationOnMachineA(): Promise<Blob> {
    clearMachineDb();

    const audioBlob = new Blob([new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00, 0x01, 0x02, 0x03])], {
        type: 'audio/mpeg',
    });

    state.mediaPool.set('local-audio-1', {
        id: 'local-audio-1',
        name: 'Amazing Grace.mp3',
        path: 'Worship/audio',
        type: 'audio',
        data: audioBlob,
        createdAt: Date.now(),
    });

    state.presentations.set('pres-machine-a', {
        id: 'pres-machine-a',
        name: 'Sunday Worship',
        isMaster: false,
        slides: [
            {
                id: 'slide-a1',
                type: 'normal',
                order: 0,
                blockId: 'default',
                templateId: 'default',
                content: { variables: {}, canvasItems: [] },
            },
            {
                id: 'slide-a2',
                type: 'normal',
                order: 1,
                blockId: 'default',
                templateId: 'default',
                content: { variables: {}, canvasItems: [] },
            },
        ],
        createdAt: new Date('2026-01-01T00:00:00Z'),
        updatedAt: new Date('2026-01-01T00:00:00Z'),
    });

    state.audioScopes.set('scope-machine-a', {
        id: 'scope-machine-a',
        presentationId: 'pres-machine-a',
        startSlideId: 'slide-a1',
        endSlideId: 'slide-a2',
        fileId: 'local-audio-1',
        fileName: 'Amazing Grace.mp3',
        volume: 0.85,
        loop: true,
    });

    const { blob } = await EktpService.pack('pres-machine-a');
    return blob;
}

describe('Cross-Machine .mrtp Audio Round-Trip Invariants', () => {
    beforeEach(() => {
        clearMachineDb();
    });

    it('preserves visible audioScopes & audio blob after unpack + service import clone + migration on Machine B', async () => {
        const mrtpBlob = await packSamplePresentationOnMachineA();

        // Simulate Machine B with completely empty database
        clearMachineDb();

        const unpackedId = await EktpService.unpack(mrtpBlob);
        const importedId = `imported-${crypto.randomUUID()}`;
        const cloned = await clonePresentationWithAudio(unpackedId, {
            id: importedId,
            serviceId: 'srv-machine-b',
        });
        expect(cloned).not.toBeNull();

        // Clean up temporary unpacked orphan just like importPresentationPackage does
        await deleteAudioScopesForPresentation(unpackedId);
        state.presentations.delete(unpackedId);

        // Simulate opening presentation (which runs migratePresentationAudioScopes)
        const openedPres = state.presentations.get(importedId)!;
        await migratePresentationAudioScopes(importedId, openedPres);

        const visibleScopes = Array.from(state.audioScopes.values()).filter(
            s => s.presentationId === importedId
        );
        expect(visibleScopes).toHaveLength(1);
        expect(visibleScopes[0].fileName).toBe('Amazing Grace.mp3');
        expect(openedPres.slides.some(s => s.id === visibleScopes[0].startSlideId)).toBe(true);
        expect(openedPres.slides.some(s => s.id === visibleScopes[0].endSlideId)).toBe(true);
        expect(state.mediaPool.get(visibleScopes[0].fileId)?.data).toBeInstanceOf(Blob);
    });

    it('preserves audioScopes when adding imported GraceLib .mrtp to service timeline (regenerated slide IDs)', async () => {
        const mrtpBlob = await packSamplePresentationOnMachineA();
        clearMachineDb();

        // Step 1: Import into GraceLib (serviceId: undefined)
        const libPresId = await EktpService.unpack(mrtpBlob);
        const libPres = state.presentations.get(libPresId)!;

        // Step 2: Simulate addPresentationToTimeline creating a snapshot with fresh slide IDs
        const snapshotId = crypto.randomUUID();
        const slideIdMap = new Map<string, string>();
        const snapshotSlides = libPres.slides.map((s, i) => {
            const newId = crypto.randomUUID();
            slideIdMap.set(s.id, newId);
            return { ...s, id: newId, order: i };
        });
        state.presentations.set(snapshotId, {
            ...libPres,
            id: snapshotId,
            serviceId: 'srv-machine-b',
            slides: snapshotSlides,
            audioScopes: undefined,
        });

        await cloneAudioScopesForPresentation(libPresId, snapshotId, {
            slideIdMap,
            sourceSlides: libPres.slides,
        });

        const snapshotScopes = Array.from(state.audioScopes.values()).filter(
            s => s.presentationId === snapshotId
        );
        expect(snapshotScopes).toHaveLength(1);
        expect(snapshotScopes[0].startSlideId).toBe(snapshotSlides[0].id);
        expect(snapshotScopes[0].endSlideId).toBe(snapshotSlides[1].id);
        expect(state.mediaPool.get(snapshotScopes[0].fileId)?.data).toBeInstanceOf(Blob);
    });

    it('does not drop legacy scopes during navigationMigration when scope.id already belongs to another presentation', async () => {
        // Reproduce the exact original bug scenario: two presentations sharing an embedded scope.id
        state.audioScopes.set('shared-scope-id', {
            id: 'shared-scope-id',
            presentationId: 'pres-original',
            startSlideId: 's1',
            endSlideId: 's2',
            fileId: 'hash-1',
            volume: 1,
            loop: false,
        });

        const clonedPres: IPresentationFile = {
            id: 'pres-clone',
            name: 'Cloned',
            isMaster: false,
            slides: [],
            audioScopes: [
                {
                    id: 'shared-scope-id',
                    presentationId: 'pres-original',
                    startSlideId: 's1',
                    endSlideId: 's2',
                    fileId: 'hash-1',
                    volume: 1,
                    loop: false,
                },
            ],
            createdAt: new Date(),
            updatedAt: new Date(),
        };
        state.presentations.set('pres-clone', clonedPres);

        await migratePresentationAudioScopes('pres-clone', clonedPres);

        const cloneScopes = Array.from(state.audioScopes.values()).filter(
            s => s.presentationId === 'pres-clone'
        );
        expect(cloneScopes).toHaveLength(1);
        expect(cloneScopes[0].id).not.toBe('shared-scope-id');
    });
});
