// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import http from 'node:http';
import WebSocket from 'ws';
import { RemoteAuthManager } from './RemoteAuthManager';
import type { MediaProxyHandler } from './MediaProxyHandler';

const getAllWindowsMock = vi.fn(() => [] as Array<{ isDestroyed: () => boolean; webContents: { send: ReturnType<typeof vi.fn> } }>);

vi.mock('electron', () => ({
    BrowserWindow: {
        getAllWindows: () => getAllWindowsMock(),
    },
}));

import { WebSocketRelayHandler } from './WebSocketRelayHandler';

function nextJsonMessage(ws: WebSocket): Promise<Record<string, unknown>> {
    return new Promise((resolve, reject) => {
        const onMsg = (raw: WebSocket.RawData) => {
            ws.off('error', onErr);
            resolve(JSON.parse(raw.toString()) as Record<string, unknown>);
        };
        const onErr = (err: Error) => {
            ws.off('message', onMsg);
            reject(err);
        };
        ws.once('message', onMsg);
        ws.once('error', onErr);
    });
}

describe('WebSocketRelayHandler (real WS server & client relay)', () => {
    let server: http.Server;
    let port: number;
    let authManager: RemoteAuthManager;
    let mediaProxyMock: { handleResponse: ReturnType<typeof vi.fn> };
    let mainWinSend: ReturnType<typeof vi.fn>;
    let relay: WebSocketRelayHandler;
    const openSockets: WebSocket[] = [];

    beforeEach(async () => {
        server = http.createServer();
        await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
        const addr = server.address();
        port = typeof addr === 'object' && addr ? addr.port : 0;

        authManager = new RemoteAuthManager();
        authManager.currentPin = '4829';
        mediaProxyMock = { handleResponse: vi.fn() };
        mainWinSend = vi.fn();
        const fakeMainWin = {
            isDestroyed: () => false,
            webContents: { send: mainWinSend },
        };
        getAllWindowsMock.mockReturnValue([fakeMainWin]);

        relay = new WebSocketRelayHandler(
            authManager,
            mediaProxyMock as unknown as MediaProxyHandler,
            () => fakeMainWin as never,
            () => ({ activeSlideId: 's-1', mode: 'presentation' }),
        );
        relay.setup(server);
    });

    afterEach(async () => {
        for (const ws of openSockets) {
            if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
                ws.terminate();
            }
        }
        openSockets.length = 0;
        relay.stop();
        await new Promise<void>((resolve) => server.close(() => resolve()));
    });

    async function connectClient(): Promise<WebSocket> {
        const ws = new WebSocket(`ws://127.0.0.1:${port}`);
        openSockets.push(ws);
        await new Promise<void>((resolve, reject) => {
            ws.once('open', () => resolve());
            ws.once('error', reject);
        });
        return ws;
    }

    it('responds to PING with PONG and rejects unauthenticated commands', async () => {
        const ws = await connectClient();

        const pongPromise = nextJsonMessage(ws);
        ws.send(JSON.stringify({ type: 'PING' }));
        const pong = await pongPromise;
        expect(pong.type).toBe('PONG');

        const errPromise = nextJsonMessage(ws);
        ws.send(JSON.stringify({ type: 'COMMAND', command: 'NEXT_SLIDE' }));
        const err = await errPromise;
        expect(err.type).toBe('AUTH_ERROR');
        expect(relay.clientCount).toBe(0);
    });

    it('closes socket on wrong PIN and authenticates with valid PIN + pushes initial STATE_UPDATE', async () => {
        const badWs = await connectClient();
        const badMsgPromise = nextJsonMessage(badWs);
        const closedPromise = new Promise<void>((resolve) => badWs.once('close', () => resolve()));
        badWs.send(JSON.stringify({ type: 'AUTH', pin: '0000' }));
        const badMsg = await badMsgPromise;
        expect(badMsg.type).toBe('AUTH_ERROR');
        await closedPromise;

        const ws = await connectClient();
        const messages: Record<string, unknown>[] = [];
        const twoMsgs = new Promise<void>((resolve) => {
            ws.on('message', (raw) => {
                messages.push(JSON.parse(raw.toString()) as Record<string, unknown>);
                if (messages.length >= 2) resolve();
            });
        });

        ws.send(JSON.stringify({ type: 'AUTH', pin: authManager.currentPin, role: 'transmitter', speakerName: 'Пастор' }));
        await twoMsgs;

        expect(messages[0].type).toBe('AUTH_SUCCESS');
        expect(messages[1]).toEqual({ type: 'STATE_UPDATE', payload: { activeSlideId: 's-1', mode: 'presentation' } });
        expect(relay.clientCount).toBe(1);
        expect(mainWinSend).toHaveBeenCalledWith(
            'remote:speaker-connected',
            expect.objectContaining({ name: 'Пастор' }),
        );
    });

    it('forwards SET_PRIVACY, PROJECTOR_COMMAND, COMMAND, and binary MEDIA_META chunks', async () => {
        const ws = await connectClient();
        const initDone = new Promise<void>((resolve) => {
            let count = 0;
            const onMsg = () => {
                count += 1;
                if (count >= 2) {
                    ws.off('message', onMsg);
                    resolve();
                }
            };
            ws.on('message', onMsg);
        });
        ws.send(JSON.stringify({ type: 'AUTH', pin: authManager.currentPin }));
        await initDone;

        const privacyPromise = nextJsonMessage(ws);
        ws.send(JSON.stringify({ type: 'SET_PRIVACY', active: true }));
        const privacyMsg = await privacyPromise;
        expect(privacyMsg).toEqual({ type: 'PRIVACY_UPDATE', active: true });
        expect(mainWinSend).toHaveBeenCalledWith('remote:set-privacy', true);

        ws.send(JSON.stringify({ type: 'PROJECTOR_COMMAND', command: 'black-screen', payload: true }));
        ws.send(JSON.stringify({ type: 'MEDIA_META', requestId: 'req-99', mimeType: 'image/webp' }));
        ws.send(Buffer.from([0xaa, 0xbb, 0xcc]));

        await new Promise((r) => setTimeout(r, 40));

        expect(mainWinSend).toHaveBeenCalledWith('remote:projector-command', 'black-screen', true);
        expect(mediaProxyMock.handleResponse).toHaveBeenCalledWith(
            'req-99',
            expect.any(Buffer),
            'image/webp',
            undefined,
            true,
        );
    });
});
