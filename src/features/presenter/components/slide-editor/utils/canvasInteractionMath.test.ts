import { describe, it, expect } from 'vitest';
import type { ICanvasItem, IVectorNode } from '@/core/types';
import {
    resolveVisualDimensions,
    cloneItemsForAltDrag,
    calculateCornerDeformation,
} from './canvasInteractionMath';
import { createDefaultPathItem, normalizePathItemBounds } from './createPathItem';

function makeRect(id: string, zIndex = 1): ICanvasItem {
    return {
        id,
        type: 'shape',
        x: 50,
        y: 50,
        width: 20,
        height: 15,
        rotation: 0,
        zIndex,
        locked: false,
        visible: true,
        fills: [],
        strokes: [],
    };
}

describe('canvasInteractionMath & createPathItem', () => {
    it('resolveVisualDimensions returns model dimensions for shapes and non-DOM text', () => {
        const rect = makeRect('r-1');
        expect(resolveVisualDimensions(rect)).toEqual({ width: 20, height: 15 });
    });

    it('cloneItemsForAltDrag deep-clones targets with unique IDs and incremented zIndex without mutating originals', () => {
        const orig = makeRect('orig-1', 2);
        const other = makeRect('other-1', 3);

        const { clones, nextItems } = cloneItemsForAltDrag(['orig-1'], [orig, other]);

        expect(clones).toHaveLength(1);
        expect(clones[0].id).not.toBe('orig-1');
        expect(clones[0].zIndex).toBe(3);
        expect(nextItems).toHaveLength(3);

        clones[0].x = 99;
        expect(orig.x).toBe(50);
    });

    it('calculateCornerDeformation un-rotates screen deltas into local coordinates for 0deg and 90deg', () => {
        const nodes: IVectorNode[] = [
            { id: 'n0', x: 0, y: 0, isCorner: true },
            { id: 'n1', x: 100, y: 0, isCorner: true },
            { id: 'n2', x: 100, y: 100, isCorner: true },
            { id: 'n3', x: 0, y: 100, isCorner: true },
        ];

        const moved0 = calculateCornerDeformation(nodes, 'top-left', 20, 10, 200, 100, 0);
        expect(moved0?.[0]).toMatchObject({ x: 10, y: 10 });
        expect(moved0?.[1]).toMatchObject({ x: 100, y: 0 });

        // At 90 deg rotation, screen +X maps to local -Y, screen +Y maps to local +X
        const moved90 = calculateCornerDeformation(nodes, 'bottom-right', 0, 20, 200, 100, 90);
        expect(moved90?.[2]).toMatchObject({ x: 110, y: 100 });

        expect(calculateCornerDeformation(nodes, 'invalid-corner', 10, 10, 100, 100, 0)).toBeNull();
    });

    it('createDefaultPathItem clamps coordinates and normalizePathItemBounds tightens full-slide vector paths', () => {
        const created = createDefaultPathItem(2, 99);
        expect(created.type).toBe('path');
        expect(created.x).toBe(5);
        expect(created.y).toBe(75);
        expect(created.path?.nodes).toHaveLength(2);

        const fullSlidePath: ICanvasItem = {
            ...created,
            x: 50,
            y: 50,
            width: 100,
            height: 100,
            path: {
                isClosed: false,
                nodes: [
                    { id: 'a', x: 20, y: 30, isCorner: true },
                    { id: 'b', x: 60, y: 50, isCorner: true },
                ],
            },
        };

        const normalized = normalizePathItemBounds(fullSlidePath);
        expect(normalized.width).toBe(40);
        expect(normalized.height).toBe(20);
        expect(normalized.x).toBe(40);
        expect(normalized.y).toBe(40);
        expect(normalized.path?.nodes[0]).toMatchObject({ x: 0, y: 0 });
        expect(normalized.path?.nodes[1]).toMatchObject({ x: 100, y: 100 });
    });
});
