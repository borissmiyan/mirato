import { describe, it, expect, vi, afterEach } from 'vitest';
import { rampGain, cleanupMediaElement, fadeOutTrack } from './AudioFadeUtils';
import type { IActiveTrack } from './types';

describe('AudioFadeUtils', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it('rampGain clamps zero target/value to 0.0001 and schedules exponential ramp', () => {
        const gainNode = {
            gain: {
                value: 0,
                cancelScheduledValues: vi.fn(),
                setValueAtTime: vi.fn(),
                exponentialRampToValueAtTime: vi.fn(),
            },
        } as unknown as GainNode;

        rampGain(gainNode, 0, 10, 0);

        expect(gainNode.gain.cancelScheduledValues).toHaveBeenCalledWith(10);
        expect(gainNode.gain.setValueAtTime).toHaveBeenCalledWith(0.0001, 10);
        expect(gainNode.gain.exponentialRampToValueAtTime).toHaveBeenCalledWith(0.0001, 10.01);
    });

    it('cleanupMediaElement pauses, clears src, reloads, and removes DOM element', () => {
        const el = {
            pause: vi.fn(),
            src: 'blob:audio-1',
            load: vi.fn(),
            remove: vi.fn(),
        } as unknown as HTMLAudioElement;

        cleanupMediaElement(el);

        expect(el.pause).toHaveBeenCalled();
        expect(el.src).toBe('');
        expect(el.load).toHaveBeenCalled();
        expect(el.remove).toHaveBeenCalled();
    });

    it('fadeOutTrack ramps gain down and cleans up HTMLAudioElement after fadeOutDuration', () => {
        vi.useFakeTimers();
        if (typeof globalThis.AudioBufferSourceNode === 'undefined') {
            (globalThis as unknown as { AudioBufferSourceNode: unknown }).AudioBufferSourceNode = class FakeAudioBufferSourceNode {};
        }
        const mediaElement = {
            pause: vi.fn(),
            src: 'blob:track',
            load: vi.fn(),
            remove: vi.fn(),
        } as unknown as HTMLAudioElement;

        const track = {
            gain: {
                gain: {
                    value: 0.8,
                    cancelScheduledValues: vi.fn(),
                    setValueAtTime: vi.fn(),
                    exponentialRampToValueAtTime: vi.fn(),
                },
            },
            source: {},
            mediaElement,
            scope: { crossfadeSettings: { fadeOutDuration: 0.5 } },
        } as unknown as IActiveTrack;

        fadeOutTrack(track, 5, 1.0);
        expect(mediaElement.pause).not.toHaveBeenCalled();

        vi.advanceTimersByTime(500);
        expect(mediaElement.pause).toHaveBeenCalled();
        expect(mediaElement.remove).toHaveBeenCalled();
    });
});
