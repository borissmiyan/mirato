import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useHistoryStore } from '@/core/store/historyStore';
import { audioService } from './AudioService';
import type { IAudioScope, ISlide } from '@/core/types';

describe('Presenter Runtime Contracts (Batch 1B)', () => {
    beforeEach(() => {
        useHistoryStore.getState().clear();
        vi.restoreAllMocks();
    });

    it('B-01: historyStore undo(v1) -> redo(v0) restores v1 instead of losing it', () => {
        const v0 = [{ id: 's1', type: 'normal', order: 0, content: { canvasItems: [] } }] as unknown as ISlide[];
        const v1 = [{ id: 's1', type: 'normal', order: 0, content: { canvasItems: [{ id: 'item-1' }] } }] as unknown as ISlide[];

        useHistoryStore.getState().pushSnapshot({ presentationId: 'pres-1', slides: v0 });

        // User edits v0 -> v1, then presses Undo passing current v1
        const restoredAfterUndo = useHistoryStore.getState().undo(v1);
        expect(restoredAfterUndo?.slides).toEqual(v0);

        // User presses Redo passing current v0 -> must get v1 back!
        const restoredAfterRedo = useHistoryStore.getState().redo(v0);
        expect(restoredAfterRedo?.slides).toEqual(v1);
    });

    it('C-02: AudioService.setDucking(false) keeps muted track muted (respects globalMuted & isMuted)', () => {
        const exponentialRamp = vi.fn();
        const setValueAtTime = vi.fn();
        const cancelScheduledValues = vi.fn();
        const fakeGain = {
            gain: {
                value: 0.0001,
                cancelScheduledValues,
                setValueAtTime,
                exponentialRampToValueAtTime: exponentialRamp,
            },
        } as unknown as GainNode;

        const fakeCtx = { currentTime: 10 } as unknown as AudioContext;
        (audioService as unknown as { audioContext: AudioContext }).audioContext = fakeCtx;
        audioService.globalMuted = true;
        audioService.globalVolume = 0.8;

        const scope: IAudioScope = {
            id: 'scope-muted',
            presentationId: 'pres-1',
            fileId: 'f1',
            fileName: 'bg.mp3',
            startSlideId: 's1',
            endSlideId: 's1',
            volume: 1,
            loop: false,
            isMuted: false,
        } as IAudioScope;

        audioService.activeTracks.clear();
        audioService.activeTracks.set(scope.id, {
            scope,
            gain: fakeGain,
            source: {} as AudioBufferSourceNode,
            startTime: 0,
            startOffset: 0,
            isPaused: false,
        });

        audioService.setDucking(false);

        expect(exponentialRamp).toHaveBeenCalled();
        const targetVal = exponentialRamp.mock.calls[0][0] as number;
        expect(targetVal).toBeLessThanOrEqual(0.001);

        audioService.activeTracks.clear();
        audioService.globalMuted = false;
    });
});
