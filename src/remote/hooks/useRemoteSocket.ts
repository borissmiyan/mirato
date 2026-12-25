import { useState, useEffect, useRef, useCallback } from 'react';
import { RemoteSlideState, RemoteSocketOptions } from '../types';
import { useRemoteLifecycleSync } from './useRemoteLifecycleSync';
import {
    createRemoteWebSocket,
    enqueueBibleQuery,
    flushPendingBibleRequests,
    PendingBibleRequest,
} from './remoteSocketHelpers';

export type { RemoteSocketOptions };

export const useRemoteSocket = (options?: RemoteSocketOptions) => {
    const [connected, setConnected] = useState(false);
    const [authError, setAuthError] = useState('');
    const [slideState, setSlideState] = useState<RemoteSlideState | null>(null);

    const optionsRef = useRef(options);
    useEffect(() => {
        optionsRef.current = options;
    }, [options]);

    const wsRef = useRef<WebSocket | null>(null);
    const pendingRequestsRef = useRef<Record<string, PendingBibleRequest>>({});
    const heartbeatTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const pendingSignalsRef = useRef<unknown[]>([]);
    const targetPinRef = useRef<string>('');
    const reconnectCountRef = useRef(0);
    const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const isManualDisconnectRef = useRef(false);

    const cleanupHeartbeat = useCallback(() => {
        if (heartbeatTimerRef.current) {
            clearInterval(heartbeatTimerRef.current);
            heartbeatTimerRef.current = null;
        }
    }, []);

    const startHeartbeat = useCallback(() => {
        cleanupHeartbeat();
        heartbeatTimerRef.current = setInterval(() => {
            if (wsRef.current?.readyState === WebSocket.OPEN) {
                wsRef.current.send(JSON.stringify({ type: 'PING' }));
            }
        }, 15000);
    }, [cleanupHeartbeat]);

    const cleanupReconnect = useCallback(() => {
        if (reconnectTimerRef.current) {
            clearTimeout(reconnectTimerRef.current);
            reconnectTimerRef.current = null;
        }
    }, []);

    const connect = useCallback((pin: string) => {
        cleanupReconnect();
        cleanupHeartbeat();
        flushPendingBibleRequests(pendingRequestsRef);
        isManualDisconnectRef.current = false;
        targetPinRef.current = pin;

        if (wsRef.current) {
            wsRef.current.onclose = null;
            wsRef.current.close();
        }

        setAuthError('');
        wsRef.current = createRemoteWebSocket({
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
            onReconnect: connect,
        });
    }, [cleanupReconnect, cleanupHeartbeat, startHeartbeat]);

    const sendCommand = useCallback((command: string, payload?: unknown) => {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({ type: 'COMMAND', command, payload }));
        }
    }, []);

    const handleBibleQuery = useCallback(
        (type: string, payload: Record<string, unknown>): Promise<unknown[]> =>
            enqueueBibleQuery(wsRef, pendingRequestsRef, sendCommand, type, payload),
        [sendCommand]
    );

    const disconnect = useCallback(() => {
        isManualDisconnectRef.current = true;
        targetPinRef.current = '';
        reconnectCountRef.current = 0;
        cleanupReconnect();
        cleanupHeartbeat();
        flushPendingBibleRequests(pendingRequestsRef);
        if (wsRef.current) {
            wsRef.current.onclose = null;
            wsRef.current.close();
            wsRef.current = null;
        }
        pendingSignalsRef.current = [];
        setConnected(false);
    }, [cleanupReconnect, cleanupHeartbeat]);

    useRemoteLifecycleSync({
        slideState,
        optionsRef,
        isManualDisconnectRef,
        targetPinRef,
        wsRef,
        reconnectCountRef,
        connect,
    });

    useEffect(() => {
        return () => {
            isManualDisconnectRef.current = true;
            cleanupReconnect();
            cleanupHeartbeat();
            flushPendingBibleRequests(pendingRequestsRef);
            if (wsRef.current) {
                wsRef.current.onclose = null;
                wsRef.current.close();
            }
        };
    }, [cleanupReconnect, cleanupHeartbeat]);

    const sendSignal = useCallback((signal: unknown) => {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({ type: 'RELAY_SIGNAL', signal }));
        } else {
            pendingSignalsRef.current.push(signal);
        }
    }, []);

    const setPrivacy = useCallback((active: boolean) => {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({ type: 'SET_PRIVACY', active }));
        }
    }, []);

    return {
        connected,
        authError,
        slideState,
        setSlideState,
        connect,
        disconnect,
        sendCommand,
        handleBibleQuery,
        sendSignal,
        setPrivacy,
    };
};
