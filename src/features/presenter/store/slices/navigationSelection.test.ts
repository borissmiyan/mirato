import { describe, it, expect, vi } from 'vitest';
import type { ISlide } from '@/core/types';
import type { PresentationState } from '../types';
import { handleToggleSlideSelection } from './navigationSelection';

function slide(id: string): ISlide {
    return { id, type: 'normal', blockId: 'b', templateId: 't', order: 0, content: { variables: {} } };
}

describe('navigationSelection (single, multi, range, deselect)', () => {
    const slides = [slide('s0'), slide('s1'), slide('s2'), slide('s3')];

    it('handles single selection and multi-select toggle', () => {
        let state = { selectedSlideIds: [] as string[], previewSlideId: null as string | null } as PresentationState;
        const set = vi.fn((partial: Partial<PresentationState> | ((s: PresentationState) => Partial<PresentationState>)) => {
            const next = typeof partial === 'function' ? partial(state) : partial;
            state = { ...state, ...next };
        });
        const get = () => state;

        handleToggleSlideSelection(get, set, 's1');
        expect(state.selectedSlideIds).toEqual(['s1']);
        expect(state.previewSlideId).toBe('s1');

        handleToggleSlideSelection(get, set, 's3', true);
        expect(state.selectedSlideIds).toEqual(['s1', 's3']);
        expect(state.previewSlideId).toBe('s3');

        // Toggle off s3 -> preview falls back to remaining s1
        handleToggleSlideSelection(get, set, 's3', true);
        expect(state.selectedSlideIds).toEqual(['s1']);
        expect(state.previewSlideId).toBe('s1');
    });

    it('handles range selection (forward & backward) and full/partial deselect', () => {
        let state = { selectedSlideIds: ['s1'], previewSlideId: 's1' } as PresentationState;
        const set = vi.fn((partial: Partial<PresentationState> | ((s: PresentationState) => Partial<PresentationState>)) => {
            const next = typeof partial === 'function' ? partial(state) : partial;
            state = { ...state, ...next };
        });
        const get = () => state;

        handleToggleSlideSelection(get, set, 's3', false, true, false, slides);
        expect(state.selectedSlideIds).toEqual(['s1', 's2', 's3']);
        expect(state.previewSlideId).toBe('s3');

        handleToggleSlideSelection(get, set, 's3', false, false, true);
        expect(state.selectedSlideIds).toEqual(['s1', 's2']);
        expect(state.previewSlideId).toBe('s2');

        handleToggleSlideSelection(get, set, '', false, false, true);
        expect(state.selectedSlideIds).toEqual([]);
        expect(state.previewSlideId).toBeNull();
    });
});
