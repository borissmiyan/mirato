import React from 'react';

export const LEADING_OVERSCAN_PX = 1500;
export const TRAILING_OVERSCAN_PX = 500;
export const SYMMETRIC_OVERSCAN_PX = 1000;
export const FAST_SCROLL_DELTA_PX = 240;
export const SCROLL_SETTLE_MS = 100;

export type ScrollDirection = -1 | 0 | 1;

export interface ViewportWindowState {
    left: number;
    width: number;
    direction: ScrollDirection;
    isFastScrolling: boolean;
}

export interface ViewportBounds {
    minX: number;
    maxX: number;
}

/**
 * Computes asymmetric overscan bounds favoring the active scroll direction
 * so fast trackpad flings stay ahead of the virtualization boundary.
 */
export function computeDirectionalBounds(
    left: number,
    width: number,
    direction: ScrollDirection
): ViewportBounds {
    if (direction > 0) {
        return {
            minX: left - TRAILING_OVERSCAN_PX,
            maxX: left + width + LEADING_OVERSCAN_PX,
        };
    }
    if (direction < 0) {
        return {
            minX: left - LEADING_OVERSCAN_PX,
            maxX: left + width + TRAILING_OVERSCAN_PX,
        };
    }
    return {
        minX: left - SYMMETRIC_OVERSCAN_PX,
        maxX: left + width + SYMMETRIC_OVERSCAN_PX,
    };
}

interface ScrollElementProvider {
    getScrollElement?: () => HTMLElement | null;
}

/**
 * Tracks the horizontal scroll window of the timeline track with directional overscan
 * and fast-scroll detection so newly mounted tiles can defer heavy live DOM rendering
 * until scrolling settles.
 */
export function useTimelineViewportWindow(
    trackRef: React.RefObject<ScrollElementProvider | null>,
    itemCount: number
): ViewportWindowState {
    const [state, setState] = React.useState<ViewportWindowState>({
        left: 0,
        width: 1600,
        direction: 0,
        isFastScrolling: false,
    });

    React.useEffect(() => {
        const scrollEl = trackRef.current?.getScrollElement?.();
        if (!scrollEl) return;

        let rafId = 0;
        let settleTimer: ReturnType<typeof setTimeout> | null = null;
        let lastScrollLeft = scrollEl.scrollLeft;

        const clearSettleTimer = () => {
            if (settleTimer !== null) {
                clearTimeout(settleTimer);
                settleTimer = null;
            }
        };

        const updateWindow = () => {
            rafId = 0;
            const nextLeft = scrollEl.scrollLeft;
            const nextWidth = scrollEl.clientWidth || 1600;
            const delta = nextLeft - lastScrollLeft;
            lastScrollLeft = nextLeft;

            const nextDirection: ScrollDirection = delta > 2 ? 1 : delta < -2 ? -1 : 0;
            const fastNow = Math.abs(delta) >= FAST_SCROLL_DELTA_PX;

            if (fastNow) {
                clearSettleTimer();
                settleTimer = setTimeout(() => {
                    settleTimer = null;
                    setState((prev) => (prev.isFastScrolling ? { ...prev, isFastScrolling: false } : prev));
                }, SCROLL_SETTLE_MS);
            }

            setState((prev) => {
                const direction = nextDirection !== 0 ? nextDirection : prev.direction;
                const isFastScrolling = fastNow ? true : prev.isFastScrolling;
                if (
                    prev.left === nextLeft &&
                    prev.width === nextWidth &&
                    prev.direction === direction &&
                    prev.isFastScrolling === isFastScrolling
                ) {
                    return prev;
                }
                return { left: nextLeft, width: nextWidth, direction, isFastScrolling };
            });
        };

        const scheduleUpdate = () => {
            if (!rafId) {
                rafId = window.requestAnimationFrame(updateWindow);
            }
        };

        updateWindow();
        scrollEl.addEventListener('scroll', scheduleUpdate, { passive: true });
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleUpdate) : null;
        ro?.observe(scrollEl);

        return () => {
            if (rafId) window.cancelAnimationFrame(rafId);
            clearSettleTimer();
            scrollEl.removeEventListener('scroll', scheduleUpdate);
            ro?.disconnect();
        };
    }, [trackRef, itemCount]);

    return state;
}
