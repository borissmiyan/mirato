import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useRemoteSocket } from './useRemoteSocket';

class MockWebSocket {
    static OPEN = 1;
    static CLOSED = 3;
    static instances: MockWebSocket[] = [];

    readyState = MockWebSocket.OPEN;
    onopen: (() => void) | null = null;
    onmessage: ((event: { data: string }) => void) | null = null;
    onerror: (() => void) | null = null;
    onclose: (() => void) | null = null;
    sent: string[] = [];

    constructor() {
        MockWebSocket.instances.push(this);
    }

    send(data: string) {
        this.sent.push(data);
    }

    close() {
        this.readyState = MockWebSocket.CLOSED;
    }
}

describe('useRemoteSocket — handleBibleQuery resilience', () => {
    const originalWebSocket = globalThis.WebSocket;

    beforeEach(() => {
        vi.useFakeTimers();
        MockWebSocket.instances = [];
        globalThis.WebSocket = MockWebSocket as unknown as typeof WebSocket;
    });

    afterEach(() => {
        vi.useRealTimers();
        globalThis.WebSocket = originalWebSocket;
    });

    it('resolves immediately with empty array when socket is not connected', async () => {
        const { result } = renderHook(() => useRemoteSocket());

        const res = await result.current.handleBibleQuery('SMART_SEARCH', { text: 'Ин 3:16' });
        expect(res).toEqual([]);
    });

    it('resolves pending queries with empty array when WebSocket closes unexpectedly', async () => {
        const { result } = renderHook(() => useRemoteSocket());

        act(() => {
            result.current.connect('1234');
        });

        const ws = MockWebSocket.instances[0];
        let queryPromise!: Promise<unknown[]>;
        act(() => {
            queryPromise = result.current.handleBibleQuery('SMART_SEARCH', { text: 'Ин 3:16' });
        });

        act(() => {
            ws.readyState = MockWebSocket.CLOSED;
            ws.onclose?.();
        });

        await expect(queryPromise).resolves.toEqual([]);
    });

    it('resolves pending queries with empty array after timeout if server never replies', async () => {
        const { result } = renderHook(() => useRemoteSocket());

        act(() => {
            result.current.connect('1234');
        });

        let queryPromise!: Promise<unknown[]>;
        act(() => {
            queryPromise = result.current.handleBibleQuery('SMART_SEARCH', { text: 'Ин 3:16' });
        });

        await act(async () => {
            vi.advanceTimersByTime(10000);
        });

        await expect(queryPromise).resolves.toEqual([]);
    });
});
