import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { wakeLockService } from './wakeLockService';
import { ipcService } from './ipcService';

describe('wakeLockService — Web NotAllowedError handling', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        vi.spyOn(ipcService, 'isElectron').mockReturnValue(false);
    });

    afterEach(async () => {
        await wakeLockService.setWakeLock(false);
        vi.unstubAllGlobals();
    });

    it('logs warning instead of console.error when browser denies wake lock permission (NotAllowedError)', async () => {
        const notAllowedError = new DOMException('Wake Lock permission request denied', 'NotAllowedError');
        const requestMock = vi.fn().mockRejectedValue(notAllowedError);
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

        vi.stubGlobal('navigator', {
            wakeLock: {
                request: requestMock,
            },
        });

        await wakeLockService.setWakeLock(true);

        expect(requestMock).toHaveBeenCalledWith('screen');
        expect(errorSpy).not.toHaveBeenCalled();
        expect(warnSpy).toHaveBeenCalled();
    });

    it('still logs console.error for unexpected non-permission wake lock failures', async () => {
        const unexpectedError = new Error('Unexpected hardware failure');
        const requestMock = vi.fn().mockRejectedValue(unexpectedError);
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

        vi.stubGlobal('navigator', {
            wakeLock: {
                request: requestMock,
            },
        });

        await wakeLockService.setWakeLock(true);

        expect(errorSpy).toHaveBeenCalledWith('[WakeLockService] Failed to set Web wake lock:', unexpectedError);
    });
});
