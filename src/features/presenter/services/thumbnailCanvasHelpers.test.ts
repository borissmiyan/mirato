import { describe, it, expect, vi } from 'vitest';
import { renderThumbnailCanvasItem } from './thumbnailCanvasHelpers';
import type { ICanvasItem } from '@/core/types';

function makeMockCtx() {
    const fillTextCalls: Array<{ text: string; x: number; y: number }> = [];
    const ctx = {
        save: vi.fn(),
        restore: vi.fn(),
        translate: vi.fn(),
        rotate: vi.fn(),
        fillRect: vi.fn(),
        drawImage: vi.fn(),
        beginPath: vi.fn(),
        ellipse: vi.fn(),
        fill: vi.fn(),
        measureText: vi.fn((text: string) => ({ width: text.length * 6 })),
        fillText: vi.fn((text: string, x: number, y: number) => {
            fillTextCalls.push({ text, x, y });
        }),
        globalAlpha: 1,
        fillStyle: '#ffffff',
        font: '',
        textAlign: 'center',
        textBaseline: 'top',
    } as unknown as CanvasRenderingContext2D;
    return { ctx, fillTextCalls };
}

describe('renderThumbnailCanvasItem', () => {
    it('centers text around pivotX=50, pivotY=50 instead of shifting to bottom-right', async () => {
        const { ctx, fillTextCalls } = makeMockCtx();
        const item: ICanvasItem = {
            id: 't1',
            type: 'text',
            x: 50,
            y: 50,
            width: 80,
            height: 40,
            rotation: 0,
            fills: [],
            strokes: [],
            zIndex: 1,
            locked: false,
            visible: true,
            text: {
                content: 'О Господь',
                fontFamily: 'Georgia',
                fontWeight: 600,
                fontSize: 64,
                color: '#ffffff',
                resizingMode: 'fixed',
                textCase: 'uppercase',
                alignHorizontal: 'center',
                alignVertical: 'middle',
            },
        };

        const res = await renderThumbnailCanvasItem(ctx, item, 256, 144, async () => null);
        expect(res.rendered).toBe(true);
        expect(fillTextCalls).toHaveLength(1);
        expect(fillTextCalls[0].text).toBe('О ГОСПОДЬ');
        // Centered at x = 50% of 256 = 128 (NOT shifted to 128 + width/2)
        expect(fillTextCalls[0].x).toBeCloseTo(128, 1);
        // Vertically centered around y = 50% of 144 = 72
        expect(fillTextCalls[0].y).toBeLessThan(72);
    });

    it('renders all wrapped lines for auto-height text even when item.height is smaller than total height', async () => {
        const { ctx, fillTextCalls } = makeMockCtx();
        const item: ICanvasItem = {
            id: 't2',
            type: 'text',
            x: 35,
            y: 20,
            width: 50, // 128px on 256px canvas
            height: 6, // tiny box height — auto-height must NOT truncate second line
            rotation: 0,
            fills: [],
            strokes: [],
            zIndex: 1,
            locked: false,
            visible: true,
            text: {
                content: 'Изучение Священного Писания',
                fontFamily: 'Georgia',
                fontWeight: 600,
                fontSize: 72,
                color: '#ffffff',
                resizingMode: 'auto-height',
                textCase: 'uppercase',
                alignHorizontal: 'left',
                alignVertical: 'top',
            },
        };

        const res = await renderThumbnailCanvasItem(ctx, item, 256, 144, async () => null);
        expect(res.rendered).toBe(true);
        expect(fillTextCalls.length).toBeGreaterThanOrEqual(2);
        expect(fillTextCalls.map((c) => c.text).join(' ')).toBe('ИЗУЧЕНИЕ СВЯЩЕННОГО ПИСАНИЯ');
    });
});
