// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventEmitter } from 'node:events';

class FakeSocket extends EventEmitter {
    public send = vi.fn();
    public bind = vi.fn((_port: number, _addr: string, cb?: () => void) => cb?.());
    public setBroadcast = vi.fn();
    public close = vi.fn();
}

let lastSocket: FakeSocket | null = null;

vi.mock('dgram', () => ({
    default: {
        createSocket: vi.fn(() => {
            lastSocket = new FakeSocket();
            return lastSocket;
        }),
    },
}));

import { UdpDiscoveryService } from './UdpDiscoveryService';

describe('UdpDiscoveryService (LAN AirDeck UDP discovery)', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        lastSocket = null;
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('replies to AIRDECK_DISCOVER probes, broadcasts beacons on 3s interval, and cleans up on stop()', () => {
        const svc = new UdpDiscoveryService(() => ({ ip: '192.168.1.42', port: 45123 }));
        svc.start();

        expect(lastSocket).not.toBeNull();
        expect(lastSocket!.bind).toHaveBeenCalledWith(3212, '0.0.0.0', expect.any(Function));
        expect(lastSocket!.setBroadcast).toHaveBeenCalledWith(true);

        // Probe message from mobile remote app
        lastSocket!.emit('message', Buffer.from('AIRDECK_DISCOVER'), { address: '192.168.1.99', port: 50000 });
        expect(lastSocket!.send).toHaveBeenCalledWith(
            JSON.stringify({ service: 'deck-ce-airdeck', ip: '192.168.1.42', port: 45123 }),
            50000,
            '192.168.1.99',
        );

        // Unrelated UDP datagram is ignored
        lastSocket!.send.mockClear();
        lastSocket!.emit('message', Buffer.from('NOISE'), { address: '192.168.1.10', port: 1234 });
        expect(lastSocket!.send).not.toHaveBeenCalled();

        // Periodic 3s broadcast beacon
        vi.advanceTimersByTime(3000);
        expect(lastSocket!.send).toHaveBeenCalledWith(
            JSON.stringify({ service: 'deck-ce-airdeck', ip: '192.168.1.42', port: 45123 }),
            3212,
            '255.255.255.255',
        );

        svc.stop();
        expect(lastSocket!.close).toHaveBeenCalledTimes(1);
    });
});
