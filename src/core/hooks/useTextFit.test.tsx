import React, { useRef } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act } from '@testing-library/react';
import { useTextFit } from './useTextFit';

type ResizeCb = (entries: Array<{ contentRect: { width: number; height: number } }>) => void;

describe('useTextFit — hidden prewarm projector & visibility recovery', () => {
    let resizeCallback: ResizeCb | null = null;
    const originalRO = globalThis.ResizeObserver;
    const originalRAF = globalThis.requestAnimationFrame;
    const originalCAF = globalThis.cancelAnimationFrame;

    beforeEach(() => {
        resizeCallback = null;
        globalThis.ResizeObserver = class MockResizeObserver {
            constructor(cb: ResizeCb) {
                resizeCallback = cb;
            }
            observe() {}
            unobserve() {}
            disconnect() {}
        } as unknown as typeof ResizeObserver;
        globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
            cb(0);
            return 1;
        }) as typeof requestAnimationFrame;
        globalThis.cancelAnimationFrame = vi.fn();
    });

    afterEach(() => {
        globalThis.ResizeObserver = originalRO;
        globalThis.requestAnimationFrame = originalRAF;
        globalThis.cancelAnimationFrame = originalCAF;
    });

    function Harness({ text, enabled = true }: { text: string; enabled?: boolean }) {
        const containerRef = useRef<HTMLDivElement>(null);
        const { fontSize, isReady, contentRef } = useTextFit({
            text,
            containerRef,
            minFontSize: 12,
            maxFontSize: 120,
            enabled,
        });
        return (
            <div ref={containerRef} data-testid="fit-container">
                <div ref={contentRef} data-testid="fit-content" data-ready={String(isReady)} data-size={String(fontSize)}>
                    {text}
                </div>
            </div>
        );
    }

    it('recovers immediately from 0x0 hidden projector mount when ResizeObserver reports real dimensions', () => {
        const { getByTestId } = render(<Harness text="В начале сотворил Бог небо и землю" />);
        const container = getByTestId('fit-container');
        const content = getByTestId('fit-content');

        // Initially jsdom clientWidth/clientHeight = 0 -> isReady must be false
        expect(content.getAttribute('data-ready')).toBe('false');

        // Simulate projectorWindow.show() giving the container real 1920x1080 dimensions
        Object.defineProperty(container, 'clientWidth', { configurable: true, value: 1920 });
        Object.defineProperty(container, 'clientHeight', { configurable: true, value: 1080 });
        Object.defineProperty(content, 'clientWidth', { configurable: true, value: 1600 });
        Object.defineProperty(content, 'scrollWidth', { configurable: true, value: 1600 });
        Object.defineProperty(content, 'scrollHeight', { configurable: true, value: 400 });

        act(() => {
            resizeCallback?.([{ contentRect: { width: 1920, height: 1080 } }]);
        });

        expect(content.getAttribute('data-ready')).toBe('true');
        expect(Number(content.getAttribute('data-size'))).toBeGreaterThan(12);
    });

    it('recovers on document visibilitychange when hidden window becomes visible', () => {
        const { getByTestId } = render(<Harness text="И сказал Бог: да будет свет" />);
        const container = getByTestId('fit-container');
        const content = getByTestId('fit-content');

        expect(content.getAttribute('data-ready')).toBe('false');

        Object.defineProperty(container, 'clientWidth', { configurable: true, value: 1280 });
        Object.defineProperty(container, 'clientHeight', { configurable: true, value: 720 });
        Object.defineProperty(content, 'clientWidth', { configurable: true, value: 900 });
        Object.defineProperty(content, 'scrollWidth', { configurable: true, value: 900 });
        Object.defineProperty(content, 'scrollHeight', { configurable: true, value: 200 });
        Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });

        act(() => {
            document.dispatchEvent(new Event('visibilitychange'));
        });

        expect(content.getAttribute('data-ready')).toBe('true');
    });

    it('does not trigger layout measurements when enabled is false', () => {
        const { getByTestId } = render(<Harness text="Static" enabled={false} />);
        const content = getByTestId('fit-content');
        expect(content.getAttribute('data-ready')).toBe('false');
        expect(resizeCallback).toBeNull();
    });
});
