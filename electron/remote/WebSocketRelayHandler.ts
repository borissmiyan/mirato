import { WebSocketServer, WebSocket, RawData } from 'ws';
import * as http from 'http';
import { BrowserWindow } from 'electron';
import { RemoteAuthManager } from './RemoteAuthManager';
import { MediaProxyHandler } from './MediaProxyHandler';

const MAX_WS_PAYLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export class WebSocketRelayHandler {
    private wss: WebSocketServer | null = null;
    private clients: Set<WebSocket> = new Set();

    constructor(
        private authManager: RemoteAuthManager,
        private mediaProxy: MediaProxyHandler,
        private getMainWindow: () => BrowserWindow | null,
        private getLastState: () => unknown
    ) {}

    public get clientCount(): number {
        return this.clients.size;
    }

    private sendProjectorCommandToVisibleWindows(command: unknown, payload?: unknown): void {
        BrowserWindow.getAllWindows().forEach(win => {
            if (!win || win.isDestroyed()) return;
            if (typeof win.isVisible !== 'function' || win.isVisible()) {
                win.webContents.send('projector-command', command, payload);
            }
        });
    }

    public setup(server: http.Server): void {
        this.wss = new WebSocketServer({ server, maxPayload: MAX_WS_PAYLOAD_BYTES });

        this.wss.on('connection', (ws: WebSocket, req: http.IncomingMessage) => {
            let isAuthenticated = false;
            let currentMediaMeta: { requestId: string; mimeType: string } | null = null;

            ws.on('message', (message: RawData, isBinary: boolean) => {
                try {
                    if (!isAuthenticated) {
                        if (isBinary) {
                            ws.send(JSON.stringify({ type: 'AUTH_ERROR', message: 'Not authenticated' }));
                            return;
                        }
                        const data = JSON.parse(message.toString());
                        if (data.type === 'PING') {
                            ws.send(JSON.stringify({ type: 'PONG', timestamp: Date.now() }));
                            return;
                        }
                        if (data.type === 'AUTH') {
                            const clientIp = req.socket.remoteAddress || 'unknown';
                            const authRes = this.authManager.validateAttempt(clientIp, data.pin);
                            if (authRes.success) {
                                isAuthenticated = true;
                                this.clients.add(ws);
                                const token = this.authManager.issueToken();
                                ws.send(JSON.stringify({ type: 'AUTH_SUCCESS', token, role: data.role || 'remote' }));
                                const mainWindow = this.getMainWindow();
                                if (data.role === 'transmitter' && mainWindow && !mainWindow.isDestroyed()) {
                                    mainWindow.webContents.send('remote:speaker-connected', {
                                        name: data.speakerName || 'Спикер',
                                        ip: req.socket.remoteAddress,
                                        connectedAt: Date.now()
                                    });
                                }
                                const lastState = this.getLastState();
                                if (lastState) {
                                    ws.send(JSON.stringify({ type: 'STATE_UPDATE', payload: lastState }));
                                }
                            } else {
                                ws.send(JSON.stringify({ type: 'AUTH_ERROR', message: authRes.error }));
                                ws.close();
                            }
                            return;
                        }
                        ws.send(JSON.stringify({ type: 'AUTH_ERROR', message: 'Not authenticated' }));
                        return;
                    }

                    // Authenticated messages only below this point
                    if (isBinary) {
                        const buf = Buffer.isBuffer(message) ? message : Buffer.from(message as ArrayBuffer);
                        if (currentMediaMeta) {
                            this.mediaProxy.handleResponse(currentMediaMeta.requestId, buf, currentMediaMeta.mimeType, undefined, true);
                            currentMediaMeta = null;
                        }
                        return;
                    }

                    const data = JSON.parse(message.toString());
                    if (data.type === 'PING') {
                        ws.send(JSON.stringify({ type: 'PONG', timestamp: Date.now() }));
                        return;
                    }
                    if (data.type === 'MEDIA_META') {
                        currentMediaMeta = { requestId: data.requestId, mimeType: data.mimeType };
                        return;
                    }
                    this.handleAuthenticatedMessage(ws, data);
                } catch (err) {
                    console.error('[RemoteServer] WS Message Error:', err);
                }
            });

            ws.on('close', () => {
                this.clients.delete(ws);
                if (this.clients.size === 0) {
                    BrowserWindow.getAllWindows().forEach(win => {
                        if (win && !win.isDestroyed()) {
                            win.webContents.send('remote:client-disconnected');
                        }
                    });
                    this.sendProjectorCommandToVisibleWindows('stop-relay');
                }
            });
        });
    }

    private handleAuthenticatedMessage(ws: WebSocket, data: Record<string, unknown>): void {
        const mainWindow = this.getMainWindow();
        if (data.type === 'RELAY_SIGNAL') {
            BrowserWindow.getAllWindows().forEach(win => {
                if (win && !win.isDestroyed()) {
                    win.webContents.send('remote:relay-signal', data.signal);
                }
            });
            this.sendProjectorCommandToVisibleWindows('relay-signal', data.signal);
            this.broadcastExcept(ws, { type: 'RELAY_SIGNAL', signal: data.signal });
        } else if (data.type === 'SET_PRIVACY') {
            const isPrivacy = Boolean(data.active);
            BrowserWindow.getAllWindows().forEach(win => {
                if (win && !win.isDestroyed()) {
                    win.webContents.send('remote:set-privacy', isPrivacy);
                }
            });
            this.sendProjectorCommandToVisibleWindows('set-privacy', isPrivacy);
            this.broadcast({ type: 'PRIVACY_UPDATE', active: isPrivacy });
        } else if (data.type === 'PROJECTOR_COMMAND') {
            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('remote:projector-command', data.command, data.payload);
            }
            this.sendProjectorCommandToVisibleWindows(data.command, data.payload);
        } else if (data.type === 'MEDIA_DATA') {
            const buf = data.data ? Buffer.from(data.data as string, 'base64') : null;
            this.mediaProxy.handleResponse(data.requestId as string, buf, data.mimeType as string, data.error as string, true);
        } else if (data.type === 'COMMAND') {
            const lastState = this.getLastState();
            if (data.command === 'GET_STATE' && lastState) {
                ws.send(JSON.stringify({ type: 'STATE_UPDATE', payload: lastState }));
            }
            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('remote:command-received', data.command, data.payload);
            }
        }
    }

    public broadcast(message: object): void {
        const msgStr = JSON.stringify(message);
        this.clients.forEach(c => { if (c.readyState === WebSocket.OPEN) c.send(msgStr); });
    }

    public broadcastExcept(excludeWs: WebSocket, message: object): void {
        const msgStr = JSON.stringify(message);
        this.clients.forEach(c => { if (c !== excludeWs && c.readyState === WebSocket.OPEN) c.send(msgStr); });
    }

    public disconnectClients(): void {
        this.clients.forEach(c => { try { if (c.readyState === WebSocket.OPEN) c.close(1000, 'Network or PIN refreshed'); } catch { } });
        this.clients.clear();
    }

    public stop(): void {
        if (this.wss) {
            this.wss.clients.forEach(c => c.close());
            this.wss.close();
            this.wss = null;
        }
        this.clients.clear();
    }
}
