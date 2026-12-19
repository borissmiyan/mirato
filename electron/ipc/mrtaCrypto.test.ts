// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { isMrtaContainer, decryptMrtaToZip } from './mrtaCrypto';

function encryptTestMrta(plaintext: Buffer, options: { version?: number; tamperTag?: boolean } = {}): Buffer {
    const key = crypto.createHash('sha256').update('mirato-hymnal-audio-pack-v1::mirato-audio-salt-2026').digest();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const tag = cipher.getAuthTag();
    if (options.tamperTag) {
        tag[0] ^= 0xff;
    }
    const header = Buffer.concat([Buffer.from('MRTA'), Buffer.from([options.version ?? 0x01]), iv]);
    return Buffer.concat([header, encrypted, tag]);
}

describe('mrtaCrypto (AES-256-GCM .mrta container security & streaming)', () => {
    let tmpDir: string;

    beforeEach(async () => {
        tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mirato-crypto-test-'));
    });

    afterEach(async () => {
        await fs.promises.rm(tmpDir, { recursive: true, force: true });
    });

    it('detects MRTA magic header accurately and rejects plain ZIP files', async () => {
        const mrtaPath = path.join(tmpDir, 'valid.mrta');
        const zipPath = path.join(tmpDir, 'plain.zip');
        await fs.promises.writeFile(mrtaPath, encryptTestMrta(Buffer.from('PK\x03\x04hello')));
        await fs.promises.writeFile(zipPath, Buffer.from('PK\x03\x04plain-zip'));

        expect(await isMrtaContainer(mrtaPath)).toBe(true);
        expect(await isMrtaContainer(zipPath)).toBe(false);
    });

    it('decrypts a valid AES-256-GCM .mrta container byte-for-byte', async () => {
        const payload = Buffer.from('PK\x03\x04Mirato-Hymnal-Pack-Payload-2026'.repeat(256));
        const mrtaPath = path.join(tmpDir, 'pack.mrta');
        const outZipPath = path.join(tmpDir, 'pack.zip');
        await fs.promises.writeFile(mrtaPath, encryptTestMrta(payload));

        await decryptMrtaToZip(mrtaPath, outZipPath);

        const decrypted = await fs.promises.readFile(outZipPath);
        expect(decrypted.equals(payload)).toBe(true);
    });

    it('rejects tampered authTag (GCM integrity protection)', async () => {
        const mrtaPath = path.join(tmpDir, 'tampered.mrta');
        const outZipPath = path.join(tmpDir, 'tampered.zip');
        await fs.promises.writeFile(mrtaPath, encryptTestMrta(Buffer.from('secret-data'), { tamperTag: true }));

        await expect(decryptMrtaToZip(mrtaPath, outZipPath)).rejects.toThrow();
    });

    it('rejects unsupported container version and truncated files', async () => {
        const badVerPath = path.join(tmpDir, 'v2.mrta');
        const tinyPath = path.join(tmpDir, 'tiny.mrta');
        await fs.promises.writeFile(badVerPath, encryptTestMrta(Buffer.from('hello'), { version: 0x02 }));
        await fs.promises.writeFile(tinyPath, Buffer.from('MRTA\x01short'));

        await expect(decryptMrtaToZip(badVerPath, path.join(tmpDir, 'o1.zip'))).rejects.toThrow(/Unsupported/i);
        await expect(decryptMrtaToZip(tinyPath, path.join(tmpDir, 'o2.zip'))).rejects.toThrow(/too small/i);
    });
});
