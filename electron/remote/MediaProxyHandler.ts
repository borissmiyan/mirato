import express from 'express';
import os from 'os';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { BrowserWindow } from 'electron';

interface PendingMediaEntry {
    res: express.Response;
    timeout: NodeJS.Timeout;
}

export class MediaProxyHandler {
    private pendingMediaRequests: Map<string, PendingMediaEntry> = new Map();

    constructor(
        private getMainWindow: () => BrowserWindow | null,
        private broadcast: (message: object) => void,
        private getClientsCount: () => number
    ) {}

    private cleanupPending(requestId: string): PendingMediaEntry | undefined {
        const entry = this.pendingMediaRequests.get(requestId);
        if (!entry) return undefined;
        clearTimeout(entry.timeout);
        this.pendingMediaRequests.delete(requestId);
        return entry;
    }

    public handleRoute(req: express.Request, res: express.Response): void {
        const rawId = req.params.id;
        const mediaId = path.basename(Array.isArray(rawId) ? rawId[0] : (rawId || ''));
        if (!mediaId || !/^[a-zA-Z0-9_\-.]+$/.test(mediaId)) {
            res.status(400).send('Invalid media ID');
            return;
        }
        const cacheFile = path.join(os.tmpdir(), 'deck-ce-media', mediaId);
        if (fs.existsSync(cacheFile)) {
            res.sendFile(cacheFile);
            return;
        }

        const requestId = crypto.randomUUID();
        const timeout = setTimeout(() => {
            const entry = this.cleanupPending(requestId);
            if (entry && !entry.res.headersSent && !entry.res.writableEnded) {
                entry.res.status(408).send('Media request timeout');
            }
        }, 60000);

        this.pendingMediaRequests.set(requestId, { res, timeout });
        req.on?.('close', () => {
            this.cleanupPending(requestId);
        });

        const mainWindow = this.getMainWindow();
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('remote:request-media', { id: mediaId, requestId });
        }
        this.broadcast({ type: 'REQUEST_MEDIA', id: mediaId, requestId });

        if ((!mainWindow || mainWindow.isDestroyed()) && this.getClientsCount() === 0) {
            this.cleanupPending(requestId);
            res.status(404).send('No media sources available');
            return;
        }
    }

    public handleResponse(
        requestId: string,
        buffer: Buffer | null,
        mimeType?: string,
        error?: string,
        fromWs = false
    ): void {
        const entry = this.pendingMediaRequests.get(requestId);
        if (!entry) return;
        const { res } = entry;

        if (buffer && buffer.length > 0) {
            const cacheDir = path.join(os.tmpdir(), 'deck-ce-media');
            const rawMediaId = res.req?.params?.id;
            const rawStr = Array.isArray(rawMediaId) ? rawMediaId[0] : (rawMediaId || '');
            const mediaId = path.basename(rawStr);
            if (mediaId && /^[a-zA-Z0-9_\-.]+$/.test(mediaId)) {
                void fs.promises
                    .mkdir(cacheDir, { recursive: true })
                    .then(() => fs.promises.writeFile(path.join(cacheDir, mediaId), buffer))
                    .catch(() => { /* best-effort disk cache */ });
            }
            if (mimeType) res.setHeader('Content-Type', mimeType);
            res.setHeader('Cache-Control', 'public, max-age=3600');
            res.setHeader('Accept-Ranges', 'bytes');
            const range = res.req.headers.range;
            if (range) {
                const total = buffer.length;
                const [sStr, eStr] = range.replace(/bytes=/, '').split('-');
                const s = parseInt(sStr, 10);
                const e = eStr ? parseInt(eStr, 10) : total - 1;
                if (Number.isNaN(s) || Number.isNaN(e) || s < 0 || s > e || e >= total) {
                    res.status(416).send('Range Not Satisfiable');
                    this.cleanupPending(requestId);
                    return;
                }
                res.status(206).set({ 'Content-Range': `bytes ${s}-${e}/${total}`, 'Content-Length': e - s + 1 });
                res.send(buffer.slice(s, e + 1));
            } else {
                res.setHeader('Content-Length', buffer.length);
                res.send(buffer);
            }
            this.cleanupPending(requestId);
            return;
        }

        if (error && !fromWs && this.getClientsCount() > 0) return;
        res.status(404).send(error || 'Not found');
        this.cleanupPending(requestId);
    }

    public clear(): void {
        for (const [requestId, entry] of this.pendingMediaRequests.entries()) {
            clearTimeout(entry.timeout);
            if (!entry.res.headersSent && !entry.res.writableEnded) {
                try {
                    entry.res.status(503).end();
                } catch { /* ignore */ }
            }
            this.pendingMediaRequests.delete(requestId);
        }
    }
}
