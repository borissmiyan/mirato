// @vitest-environment node
import { describe, it, expect, beforeEach } from 'vitest';
import { RemoteAuthManager } from './RemoteAuthManager';

describe('RemoteAuthManager (Wi-Fi Remote Control PIN & brute-force protection)', () => {
    let auth: RemoteAuthManager;

    beforeEach(() => {
        auth = new RemoteAuthManager();
    });

    it('generates a 4-digit numeric PIN between 1000 and 9999', () => {
        for (let i = 0; i < 20; i++) {
            const pin = auth.generateNewPin();
            expect(pin).toMatch(/^\d{4}$/);
            const num = Number(pin);
            expect(num).toBeGreaterThanOrEqual(1000);
            expect(num).toBeLessThanOrEqual(9999);
            expect(auth.currentPin).toBe(pin);
        }
    });

    it('accepts the valid PIN and resets prior failed attempts for that IP', () => {
        const pin = auth.generateNewPin();
        expect(auth.validateAttempt('192.168.1.10', '9999').success).toBe(false);
        expect(auth.validateAttempt('192.168.1.10', '8888').success).toBe(false);

        const ok = auth.validateAttempt('192.168.1.10', pin);
        expect(ok.success).toBe(true);
    });

    it('locks out an IP after 5 consecutive failed attempts while allowing other IPs', () => {
        const pin = auth.generateNewPin();
        const wrongPin = pin === '1234' ? '4321' : '1234';

        for (let i = 0; i < 4; i++) {
            const res = auth.validateAttempt('10.0.0.5', wrongPin);
            expect(res.success).toBe(false);
            expect(res.error).toBe('Invalid PIN');
        }

        // 5th failure triggers lockout
        const fifth = auth.validateAttempt('10.0.0.5', wrongPin);
        expect(fifth.success).toBe(false);
        expect(fifth.error).toContain('2 минуты');

        // Even the correct PIN is rejected while locked out
        const duringLock = auth.validateAttempt('10.0.0.5', pin);
        expect(duringLock.success).toBe(false);
        expect(duringLock.error).toContain('Блокировка');

        // A different client IP can still authenticate normally
        expect(auth.validateAttempt('10.0.0.99', pin).success).toBe(true);

        // clear() lifts all locks
        auth.clear();
        expect(auth.validateAttempt('10.0.0.5', pin).success).toBe(true);
    });
});
