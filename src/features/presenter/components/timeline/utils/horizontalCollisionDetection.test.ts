import { describe, it, expect, vi, afterEach } from 'vitest';
import type { DroppableContainer } from '@dnd-kit/core';
import { getHorizontalTransform, horizontalCollisionDetection } from './horizontalCollisionDetection';

function makeContainer(id: string, left: number, width = 100): DroppableContainer {
    return {
        id,
        key: id,
        disabled: false,
        node: { current: null },
        rect: { current: { left, right: left + width, top: 0, bottom: 80, width, height: 80 } },
        data: { current: {} },
    } as unknown as DroppableContainer;
}

describe('horizontalCollisionDetection & getHorizontalTransform', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('extracts tx from 2D matrix, 3D matrix3d, and none CSS transforms', () => {
        const el = document.createElement('div');
        const spy = vi.spyOn(window, 'getComputedStyle');

        spy.mockReturnValue({ transform: 'none' } as CSSStyleDeclaration);
        expect(getHorizontalTransform(el)).toBe(0);

        spy.mockReturnValue({ transform: 'matrix(1, 0, 0, 1, 42.5, 0)' } as CSSStyleDeclaration);
        expect(getHorizontalTransform(el)).toBeCloseTo(42.5);

        spy.mockReturnValue({ transform: 'matrix3d(1,0,0,0, 0,1,0,0, 0,0,1,0, -30,0,0,1)' } as CSSStyleDeclaration);
        expect(getHorizontalTransform(el)).toBeCloseTo(-30);
    });

    it('applies 24px directional hysteresis deadband to prevent timeline drag flip-flop oscillation', () => {
        const s1 = makeContainer('s1', 0, 100);   // centerX = 50
        const s2 = makeContainer('s2', 100, 100); // centerX = 150, midpoint = 100
        const bgZone = makeContainer('timeline-droppable', 0, 500);

        const baseArgs = {
            active: { id: 's1' } as never,
            collisionRect: { left: 0, right: 100, top: 0, bottom: 80, width: 100, height: 80 },
            droppableRects: new Map(),
            droppableContainers: [bgZone, s1, s2],
        };

        // Pointer at 110px: past midpoint (100) but inside 24px deadband (< 124) -> stays on s1
        const insideDeadband = horizontalCollisionDetection({
            ...baseArgs,
            pointerCoordinates: { x: 110, y: 40 },
        });
        expect(insideDeadband[0].id).toBe('s1');

        // Pointer at 130px: past midpoint + 24px (124) -> swaps cleanly to s2
        const pastHysteresis = horizontalCollisionDetection({
            ...baseArgs,
            pointerCoordinates: { x: 130, y: 40 },
        });
        expect(pastHysteresis[0].id).toBe('s2');
    });
});
