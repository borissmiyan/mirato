import { describe, it, expect, vi, beforeEach } from 'vitest';
import { isBuiltInHymnPresentation } from './hymnReadOnlyGuard';
import { db } from '@/core/db';

const presMap = new Map<string, Record<string, unknown>>();
const hymnalMap = new Map<string, Record<string, unknown>>();

vi.mock('@/core/db', () => ({
    db: {
        presentationFiles: {
            get: vi.fn(async (id: string) => presMap.get(id)),
        },
        hymnals: {
            get: vi.fn(async (id: string) => hymnalMap.get(id)),
        },
    },
}));

describe('hymnReadOnlyGuard (built-in library vs user service editability)', () => {
    beforeEach(() => {
        presMap.clear();
        hymnalMap.clear();
        vi.clearAllMocks();
    });

    it('returns true for a built-in library hymn presentation', async () => {
        hymnalMap.set('h-builtin', { id: 'h-builtin', isBuiltIn: true });
        presMap.set('p-hymn', { id: 'p-hymn', hymnalId: 'h-builtin' });

        expect(await isBuiltInHymnPresentation('p-hymn')).toBe(true);
        expect(db.presentationFiles.get).toHaveBeenCalledWith('p-hymn');
    });

    it('returns false when the hymn presentation belongs to a user service (serviceId set)', async () => {
        hymnalMap.set('h-builtin', { id: 'h-builtin', isBuiltIn: true });
        presMap.set('p-service-hymn', {
            id: 'p-service-hymn',
            hymnalId: 'h-builtin',
            serviceId: 'srv-sunday',
            metadata: { isHymnLibraryItem: true },
        });

        expect(await isBuiltInHymnPresentation('p-service-hymn')).toBe(false);
    });

    it('returns false for custom user-imported hymnals (isBuiltIn: false) and normal presentations', async () => {
        hymnalMap.set('h-custom', { id: 'h-custom', isBuiltIn: false });
        presMap.set('p-custom', { id: 'p-custom', hymnalId: 'h-custom' });
        presMap.set('p-normal', { id: 'p-normal', name: 'Sermon' });

        expect(await isBuiltInHymnPresentation('p-custom')).toBe(false);
        expect(await isBuiltInHymnPresentation('p-normal')).toBe(false);
        expect(await isBuiltInHymnPresentation(null)).toBe(false);
    });
});
