import crypto from 'crypto';

export interface AuthResult {
    success: boolean;
    error?: string;
}

const MAX_FAILURE_RECORDS = 200;

export class RemoteAuthManager {
    public currentPin = '0000';
    private authFailures: Map<string, { attempts: number; lockUntil: number }> = new Map();
    private activeTokens: Set<string> = new Set();

    public generateNewPin(): string {
        this.currentPin = crypto.randomInt(1000, 10000).toString();
        this.activeTokens.clear();
        return this.currentPin;
    }

    public issueToken(): string {
        const token = crypto.randomUUID();
        this.activeTokens.add(token);
        return token;
    }

    public isValidToken(token: string | undefined | null): boolean {
        if (!token) return false;
        return this.activeTokens.has(token);
    }

    public revokeAllTokens(): void {
        this.activeTokens.clear();
    }

    public validateAttempt(clientIp: string, pin: string): AuthResult {
        const now = Date.now();
        const record = this.authFailures.get(clientIp);

        if (record && record.lockUntil > now) {
            const waitSec = Math.ceil((record.lockUntil - now) / 1000);
            return {
                success: false,
                error: `Слишком много попыток. Блокировка на ${waitSec} сек.`
            };
        }

        if (pin === this.currentPin) {
            this.authFailures.delete(clientIp);
            return { success: true };
        }

        if (this.authFailures.size >= MAX_FAILURE_RECORDS) {
            for (const [ip, rec] of this.authFailures.entries()) {
                if (rec.lockUntil > 0 && rec.lockUntil <= now) {
                    this.authFailures.delete(ip);
                }
            }
            if (this.authFailures.size >= MAX_FAILURE_RECORDS) {
                const oldestKey = this.authFailures.keys().next().value;
                if (oldestKey) this.authFailures.delete(oldestKey);
            }
        }

        const attempts = (record ? record.attempts : 0) + 1;
        const lockUntil = attempts >= 5 ? now + 2 * 60 * 1000 : 0;
        this.authFailures.set(clientIp, { attempts, lockUntil });
        const error = attempts >= 5
            ? 'Слишком много неверных попыток. Повторите через 2 минуты.'
            : 'Invalid PIN';

        return { success: false, error };
    }

    public clear(): void {
        this.authFailures.clear();
        this.activeTokens.clear();
    }
}
