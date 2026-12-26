// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type express from 'express';
import type { BrowserWindow } from 'electron';
import { MediaProxyHandler } from './MediaProxyHandler';

interface MockResponse {
    req: { params: { id?: string }; headers: { range?: string } };
    statusCode: number;
    headers: Record<string, string | number>;
    body: unknown;
    sentFile: string | null;
    status: (code: number) => MockResponse;
    set: (h: Record<string, string | number>) => MockResponse;
    setHeader: (k: string, v: string | number) => void;
    send: (body: unknown) => MockResponse;
    sendFile: (p: string) => void;
}

function createMockRes(id: string, range?: string): MockResponse {
    const res: MockResponse = {
        req: { params: { id }, headers: range ? { range } : {} },
        statusCode: 200,
        headers: {},
        body: null,
        sentFile: null,
        status(code) {
            this.statusCode = code;
            return this;
        },
        set(h) {
            Object.assign(this.headers, h);
            return this;
        },
        setHeader(k, v) {
            this.headers[k] = v;
        },
        send(body) {
            this.body = body;
            return this;
        },
        sendFile(p) {
            this.sentFile = p;
        },
    };
    return res;
}

describe('MediaProxyHandler (Electron remote media proxy)', () => {
    const cacheDir = path.join(os.tmpdir(), 'deck-ce-media');
    const createdIds: string[] = [];

    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
        for (const id of createdIds) {
            const p = path.join(cacheDir, id);
            if (fs.existsSync(p)) fs.rmSync(p, { force: true });
        }
        createdIds.length = 0;
    });

    it('rejects empty or unsafe media IDs with HTTP 400', () => {
        const handler = new MediaProxyHandler(() => null, vi.fn(), () => 0);

        for (const badId of ['', 'bad$id.png', 'space file.mp4']) {
            const res = createMockRes(badId);
            handler.handleRoute({ params: { id: badId }, headers: {} } as unknown as express.Request, res as unknown as express.Response);
            expect(res.statusCode).toBe(400);
        }
    });

    it('returns HTTP 404 immediately when neither mainWindow nor WS clients exist', () => {
        const mediaId = `missing_${Date.now()}.png`;
        const broadcast = vi.fn();
        const handler = new MediaProxyHandler(() => null, broadcast, () => 0);
        const res = createMockRes(mediaId);

        handler.handleRoute({ params: { id: mediaId }, headers: {} } as unknown as express.Request, res as unknown as express.Response);

        expect(res.statusCode).toBe(404);
        expect(broadcast).toHaveBeenCalledWith(expect.objectContaining({ type: 'REQUEST_MEDIA', id: mediaId }));
    });

    it('streams full media buffer, caches it to disk, and serves cached file on second request', async () => {
        const mediaId = `cached_img_${Date.now()}.png`;
        createdIds.push(mediaId);
        let capturedRequestId = '';
        const sendMock = vi.fn((_ch: string, payload: { requestId: string }) => {
            capturedRequestId = payload.requestId;
        });
        const fakeWin = {
            isDestroyed: () => false,
            webContents: { send: sendMock },
        } as unknown as BrowserWindow;

        const handler = new MediaProxyHandler(() => fakeWin, vi.fn(), () => 1);
        const res1 = createMockRes(mediaId);
        handler.handleRoute({ params: { id: mediaId }, headers: {} } as unknown as express.Request, res1 as unknown as express.Response);

        expect(capturedRequestId).toBeTruthy();
        const payloadBuf = Buffer.from([1, 2, 3, 4, 5, 6, 7, 8]);
        handler.handleResponse(capturedRequestId, payloadBuf, 'image/png');

        expect(res1.statusCode).toBe(200);
        expect(res1.headers['Content-Type']).toBe('image/png');
        expect(res1.headers['Content-Length']).toBe(8);
        expect(Buffer.isBuffer(res1.body) && (res1.body as Buffer).equals(payloadBuf)).toBe(true);

        // Wait for asynchronous disk cache write to complete before hitting cache
        vi.useRealTimers();
        const expectedCacheFile = path.join(cacheDir, mediaId);
        for (let i = 0; i < 40 && !fs.existsSync(expectedCacheFile); i++) {
            await new Promise((r) => setTimeout(r, 10));
        }

        // Second request hits disk cache directly
        const res2 = createMockRes(mediaId);
        handler.handleRoute({ params: { id: mediaId }, headers: {} } as unknown as express.Request, res2 as unknown as express.Response);
        expect(res2.sentFile).toBe(expectedCacheFile);
    });

    it('supports HTTP 206 Partial Content byte-range responses for video/audio scrubbing', () => {
        const mediaId = `range_vid_${Date.now()}.mp4`;
        createdIds.push(mediaId);
        let capturedRequestId = '';
        const broadcast = vi.fn((msg: { requestId?: string }) => {
            if (msg.requestId) capturedRequestId = msg.requestId;
        });
        const handler = new MediaProxyHandler(() => null, broadcast, () => 1);
        const res = createMockRes(mediaId, 'bytes=2-5');

        handler.handleRoute(
            { params: { id: mediaId }, headers: { range: 'bytes=2-5' } } as unknown as express.Request,
            res as unknown as express.Response,
        );

        const buf = Buffer.from('0123456789', 'utf-8');
        handler.handleResponse(capturedRequestId, buf, 'video/mp4', undefined, true);

        expect(res.statusCode).toBe(206);
        expect(res.headers['Content-Range']).toBe('bytes 2-5/10');
        expect(res.headers['Content-Length']).toBe(4);
        expect((res.body as Buffer).toString('utf-8')).toBe('2345');
    });

    it('returns HTTP 408 on timeout when no source answers within 60s', () => {
        const mediaId = `timeout_${Date.now()}.mp4`;
        const handler = new MediaProxyHandler(() => null, vi.fn(), () => 1);
        const res = createMockRes(mediaId);

        handler.handleRoute({ params: { id: mediaId }, headers: {} } as unknown as express.Request, res as unknown as express.Response);
        vi.advanceTimersByTime(60001);

        expect(res.statusCode).toBe(408);
    });
});
