import { MutableRefObject } from 'react';
import { rewriteMediaUrls } from '../utils/mediaUrlRewriter';
import { RemoteSlideState, RemoteSocketOptions } from '../types';

export const MAX_RECONNECT_ATTEMPTS = 5;

export interface PendingBibleRequest {
    resolve: (results: unknown[]) => void;
    timer: ReturnType<typeof setTimeout>;
}

export const getWsUrl = (customHost?: string, customPort?: number): string => {
    if (customHost) {
        return `ws://${customHost}:${customPort || 3211}`;
    }
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const searchParams = new URLSearchParams(window.location.search);
    const overridePort = searchParams.get('wsPort');

    let port = '3211';
    if (overridePort) {
        port = overridePort;
    } else if (window.location.port && window.location.port !== '3210' && window.location.port !== '5173') {
        port = window.location.port;
    }
    return `${protocol}//${window.location.hostname || '127.0.0.1'}:${port}`;
};

export function flushPendingBibleRequests(
    pendingRequestsRef: MutableRefObject<Record<string, PendingBibleRequest>>
): void {
    const entries = Object.values(pendingRequestsRef.current);
    pendingRequestsRef.current = {};
    for (const entry of entries) {
        clearTimeout(entry.timer);
        entry.resolve([]);
    }
}

export function enqueueBibleQuery(
    wsRef: MutableRefObject<WebSocket | null>,
    pendingRequestsRef: MutableRefObject<Record<string, PendingBibleRequest>>,
    sendCommand: (command: string, payload?: unknown) => void,
    type: string,
    payload: Record<string, unknown>
): Promise<unknown[]> {
    if (wsRef.current?.readyState !== WebSocket.OPEN) return Promise.resolve([]);
    return new Promise((resolve) => {
        const requestId = Math.random().toString(36).substring(7);
        const timer = setTimeout(() => {
            if (pendingRequestsRef.current[requestId]) {
                delete pendingRequestsRef.current[requestId];
                resolve([]);
            }
        }, 8000);
        pendingRequestsRef.current[requestId] = { resolve, timer };
        sendCommand('BIBLE_QUERY', { type, ...payload, requestId });
    });
}

interface CreateRemoteWebSocketParams {
    pin: string;
    optionsRef: MutableRefObject<RemoteSocketOptions | undefined>;
    reconnectCountRef: MutableRefObject<number>;
    reconnectTimerRef: MutableRefObject<ReturnType<typeof setTimeout> | null>;
    targetPinRef: MutableRefObject<string>;
    isManualDisconnectRef: MutableRefObject<boolean>;
    pendingSignalsRef: MutableRefObject<unknown[]>;
    pendingRequestsRef: MutableRefObject<Record<string, PendingBibleRequest>>;
    setConnected: (connected: boolean) => void;
    setAuthError: (msg: string) => void;
    setSlideState: (state: RemoteSlideState | null) => void;
    startHeartbeat: () => void;
    cleanupHeartbeat: () => void;
    onReconnect: (pin: string) => void;
}

export function createRemoteWebSocket({
    pin,
    optionsRef,
    reconnectCountRef,
    reconnectTimerRef,
    targetPinRef,
    isManualDisconnectRef,
    pendingSignalsRef,
    pendingRequestsRef,
    setConnected,
    setAuthError,
    setSlideState,
    startHeartbeat,
    cleanupHeartbeat,
    onReconnect,
}: CreateRemoteWebSocketParams): WebSocket {
    const ws = new WebSocket(getWsUrl(optionsRef.current?.host, optionsRef.current?.port));

    ws.onopen = () => {
        const token = localStorage.getItem('remote_token');
        ws.send(JSON.stringify({
            type: 'AUTH',
            pin,
            token,
            role: optionsRef.current?.role || 'remote',
            speakerName: optionsRef.current?.speakerName,
        }));
    };

    ws.onmessage = (event) => {
        try {
            const data = JSON.parse(event.data);
            if (data.type === 'PONG') return;
            if (data.type === 'RELAY_SIGNAL') {
                optionsRef.current?.onSignal?.(data.signal);
                return;
            }
            if (data.type === 'PRIVACY_UPDATE') {
                optionsRef.current?.onPrivacyChange?.(data.active);
                return;
            }
            if (data.type === 'AUTH_SUCCESS') {
                setConnected(true);
                reconnectCountRef.current = 0;
                if (optionsRef.current?.role === 'remote') {
                    localStorage.setItem('remote_token', data.token);
                    localStorage.setItem('remote_pin', pin);
                }
                ws.send(JSON.stringify({ type: 'COMMAND', command: 'GET_STATE' }));
                while (pendingSignalsRef.current.length > 0) {
                    ws.send(JSON.stringify({ type: 'RELAY_SIGNAL', signal: pendingSignalsRef.current.shift() }));
                }
                startHeartbeat();
            } else if (data.type === 'AUTH_ERROR') {
                setAuthError(data.message);
                setConnected(false);
                isManualDisconnectRef.current = true;
                if (optionsRef.current?.role === 'remote') {
                    localStorage.removeItem('remote_pin');
                    localStorage.removeItem('remote_token');
                }
                cleanupHeartbeat();
            } else if (data.type === 'STATE_UPDATE') {
                setSlideState((rewriteMediaUrls(data.payload) ?? null) as RemoteSlideState | null);
            } else if (data.type === 'BIBLE_RESULTS') {
                const entry = pendingRequestsRef.current[data.requestId];
                if (entry) {
                    clearTimeout(entry.timer);
                    delete pendingRequestsRef.current[data.requestId];
                    entry.resolve(data.results);
                }
            }
        } catch (err) {
            console.error('WS Message Parse Error:', err);
        }
    };

    ws.onerror = () => {
        if (optionsRef.current?.role === 'transmitter') {
            setAuthError('Не удалось подключиться к проектору. Проверьте сеть или статус приёмника.');
            isManualDisconnectRef.current = true;
        }
    };

    ws.onclose = () => {
        setConnected(false);
        cleanupHeartbeat();
        flushPendingBibleRequests(pendingRequestsRef);

        const isTransmitter = optionsRef.current?.role === 'transmitter';
        if (!isManualDisconnectRef.current && targetPinRef.current && reconnectCountRef.current < MAX_RECONNECT_ATTEMPTS && !isTransmitter) {
            const delay = Math.min(10000, 1000 * Math.pow(2, reconnectCountRef.current));
            reconnectCountRef.current += 1;
            reconnectTimerRef.current = setTimeout(() => onReconnect(targetPinRef.current), delay);
        }
    };

    return ws;
}
