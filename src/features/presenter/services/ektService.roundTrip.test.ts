import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EktService } from './ektService';
import { IPresentationFile, IServiceFile } from '@/core/types';

const servicesMap = new Map<string, IServiceFile>();
const presMap = new Map<string, IPresentationFile>();

vi.mock('@/core/db', () => ({
    db: {
        serviceFiles: {
            get: vi.fn(async (id: string) => servicesMap.get(id)),
            add: vi.fn(async (s: IServiceFile) => { servicesMap.set(s.id, s); return s.id; }),
            put: vi.fn(async (s: IServiceFile) => { servicesMap.set(s.id, s); return s.id; }),
            where: vi.fn().mockReturnValue({
                equals: vi.fn().mockReturnValue({
                    first: vi.fn(async () => undefined),
                }),
            }),
            toArray: vi.fn(async () => Array.from(servicesMap.values())),
        },
        presentationFiles: {
            get: vi.fn(async (id: string) => presMap.get(id)),
            add: vi.fn(async (p: IPresentationFile) => { presMap.set(p.id, p); return p.id; }),
            put: vi.fn(async (p: IPresentationFile) => { presMap.set(p.id, p); return p.id; }),
            update: vi.fn(async () => 1),
            bulkPut: vi.fn(async (items: IPresentationFile[]) => { items.forEach(p => presMap.set(p.id, p)); }),
            where: vi.fn().mockReturnValue({
                equals: vi.fn().mockReturnValue({
                    first: vi.fn(async () => undefined),
                    toArray: vi.fn(async () => []),
                }),
            }),
            toArray: vi.fn(async () => Array.from(presMap.values())),
        },
        backgrounds: {
            get: vi.fn(async () => undefined),
            add: vi.fn(async () => 'bg'),
            put: vi.fn(async () => 'bg'),
        },
        mediaPool: {
            get: vi.fn(async () => undefined),
            add: vi.fn(async () => 'm'),
            put: vi.fn(async () => 'm'),
            each: vi.fn(async () => {}),
            toArray: vi.fn(async () => []),
        },
        mediaBins: {
            toArray: vi.fn(async () => []),
        },
        presentationBins: {
            toArray: vi.fn(async () => []),
        },
        templates: {
            toArray: vi.fn(async () => []),
        },
        audioScopes: {
            get: vi.fn(async () => undefined),
            add: vi.fn(async () => 'a'),
            put: vi.fn(async () => 'a'),
            bulkPut: vi.fn(async () => {}),
            where: vi.fn().mockReturnValue({
                equals: vi.fn().mockReturnValue({
                    toArray: vi.fn(async () => []),
                }),
            }),
        },
        transaction: vi.fn(async (_mode: unknown, _tables: unknown, fn: () => Promise<unknown>) => fn()),
    },
}));

vi.mock('@/core/services/fontInstallerService', () => ({
    fontInstallerService: {
        registerFontFace: vi.fn(async () => {}),
        installFontToSystem: vi.fn(async () => {}),
    },
}));

describe('EktService binary .mrt service archive round-trip', () => {
    beforeEach(() => {
        servicesMap.clear();
        presMap.clear();
        vi.clearAllMocks();
    });

    it('packs a full service into a binary .mrt ZIP archive and unpacks it via prepareImport', async () => {
        const masterPres: IPresentationFile = {
            id: 'srv-master-p1',
            name: 'Morning Worship',
            serviceId: 'srv-rt-1',
            slides: [
                {
                    id: 'srv-s1',
                    type: 'normal',
                    order: 0,
                    blockId: 'default',
                    templateId: 'default',
                    content: { variables: { title: 'Благословение' }, canvasItems: [] },
                },
            ],
            createdAt: new Date(0),
            updatedAt: new Date(0),
        };
        const srv: IServiceFile = {
            id: 'srv-rt-1',
            name: 'Воскресенье RoundTrip',
            masterPresentationId: masterPres.id,
            presentationIds: [masterPres.id],
            createdAt: new Date(0),
            updatedAt: new Date(0),
            lastOpened: new Date(0),
        };
        presMap.set(masterPres.id, masterPres);
        servicesMap.set(srv.id, srv);

        const blob = await EktService.pack(srv.id);
        expect(blob.size).toBeGreaterThan(50);

        const pending = await EktService.prepareImport(blob);
        expect(pending.serviceName).toBe('Воскресенье RoundTrip');
        expect(pending.newPresentationIds).toHaveLength(1);

        const committedId = await EktService.commitImport(pending, 'create_new');
        expect(committedId).toBe(pending.newServiceId);
        expect(servicesMap.get(committedId)?.name).toBe('Воскресенье RoundTrip');
    });
});
