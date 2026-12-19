#!/usr/bin/env node
/**
 * Universal CLI packer for Mirato `.mrta` content packs (v2):
 *   - `--kind lyrics` : packs a hymnal directory (hymnal.json + cover + *.mrtp) + pack.json
 *   - `--kind audio`  : packs an audio directory (*.ogg/*.mp3) + pack.json
 *   - `--kind bundle` : packs both lyrics/ and audio/ into a single all-in-one `.mrta`
 *
 * Outputs AES-256-GCM encrypted `.mrta` matching `electron/ipc/mrtaCrypto.ts`,
 * plus prints sizeBytes, sha256, and a ready-to-paste `catalog.json` entry.
 *
 * Usage examples:
 *   node scripts/pack-hymnal-pack.mjs --kind lyrics --lyrics-dir "bundled-hymnals/ru/Гимны Надежды" --out /tmp/hoh-lyrics.mrta
 *   node scripts/pack-hymnal-pack.mjs --kind bundle --lyrics-dir "bundled-hymnals/ru/Гимны Надежды" --audio-dir "/path/to/ogg" --variant minus --out /tmp/hoh-bundle.mrta
 */
import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { execFileSync } from 'child_process';

const MRTA_MAGIC = Buffer.from('MRTA');
const KEY = crypto.createHash('sha256').update('mirato-hymnal-audio-pack-v1::mirato-audio-salt-2026').digest();

function parseArgs(argv) {
    const out = {};
    for (let i = 2; i < argv.length; i++) {
        const arg = argv[i];
        if (arg.startsWith('--')) {
            const key = arg.slice(2);
            const val = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
            out[key] = val;
        }
    }
    return out;
}

function encryptZipToMrta(zipPath, mrtaPath) {
    return new Promise((resolve, reject) => {
        const iv = crypto.randomBytes(12);
        const cipher = crypto.createCipheriv('aes-256-gcm', KEY, iv);
        const hash = crypto.createHash('sha256');
        const out = fs.createWriteStream(mrtaPath);

        const header = Buffer.concat([MRTA_MAGIC, Buffer.from([0x01]), iv]);
        out.write(header);
        hash.update(header);

        const inp = fs.createReadStream(zipPath, { highWaterMark: 1024 * 1024 });
        inp.on('error', reject);
        cipher.on('error', reject);
        out.on('error', reject);

        inp.on('data', (chunk) => {
            const enc = cipher.update(chunk);
            if (enc.length > 0) {
                hash.update(enc);
                if (!out.write(enc)) {
                    inp.pause();
                    out.once('drain', () => inp.resume());
                }
            }
        });

        inp.on('end', () => {
            const finalBuf = cipher.final();
            if (finalBuf.length > 0) {
                hash.update(finalBuf);
                out.write(finalBuf);
            }
            const tag = cipher.getAuthTag();
            hash.update(tag);
            out.end(tag, () => {
                resolve({
                    sizeBytes: fs.statSync(mrtaPath).size,
                    sha256: hash.digest('hex'),
                });
            });
        });
    });
}

function copyFilteredFiles(srcDir, destDir, predicate) {
    fs.mkdirSync(destDir, { recursive: true });
    let count = 0;
    for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
        if (!entry.isFile()) continue;
        if (!predicate(entry.name)) continue;
        fs.copyFileSync(path.join(srcDir, entry.name), path.join(destDir, entry.name));
        count++;
    }
    return count;
}

async function main() {
    const args = parseArgs(process.argv);
    const kind = args.kind;
    if (!['lyrics', 'audio', 'bible', 'bundle', 'starter-pack'].includes(kind)) {
        console.error('Usage: node scripts/pack-hymnal-pack.mjs --kind <lyrics|audio|bible|bundle|starter-pack> --out <file.mrta> [options]');
        process.exit(1);
    }

    const outPath = path.resolve(args.out || '');
    if (!args.out) {
        console.error('Error: --out <file.mrta> is required');
        process.exit(1);
    }

    const lyricsDir = args['lyrics-dir'] ? path.resolve(args['lyrics-dir']) : null;
    const audioDir = args['audio-dir'] ? path.resolve(args['audio-dir']) : null;
    const bibleFile = args['bible-file'] ? path.resolve(args['bible-file']) : null;
    const biblesDir = args['bibles-dir'] ? path.resolve(args['bibles-dir']) : null;
    const hymnalsDir = args['hymnals-dir'] ? path.resolve(args['hymnals-dir']) : null;
    const variant = args.variant === 'plus' ? 'plus' : 'minus';

    if ((kind === 'lyrics' || kind === 'bundle') && (!lyricsDir || !fs.existsSync(path.join(lyricsDir, 'hymnal.json')))) {
        console.error('Error: --lyrics-dir must contain hymnal.json');
        process.exit(1);
    }
    if ((kind === 'audio' || kind === 'bundle') && (!audioDir || !fs.existsSync(audioDir))) {
        console.error('Error: --audio-dir must exist');
        process.exit(1);
    }
    if (kind === 'bible' && (!bibleFile || !fs.existsSync(bibleFile))) {
        console.error('Error: --bible-file <file.SQLite3> must exist');
        process.exit(1);
    }

    let hymnalMeta = {};
    if (lyricsDir) {
        hymnalMeta = JSON.parse(fs.readFileSync(path.join(lyricsDir, 'hymnal.json'), 'utf8'));
    }

    const hymnalId = args['hymnal-id'] || hymnalMeta.id || (kind === 'bible' && bibleFile ? path.basename(bibleFile).replace(/\.sqlite3$/i, '').toLowerCase() : (kind === 'starter-pack' ? `starter-${(args.language || 'ru').toLowerCase()}` : ''));
    if (!hymnalId) {
        console.error('Error: --hymnal-id is required');
        process.exit(1);
    }

    const version = Number(args.version) || hymnalMeta.manifestVersion || 1;
    const language = (args.language || hymnalMeta.language || 'ru').toLowerCase();
    const name = args.name || hymnalMeta.name || hymnalId;

    const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'mirato-pack-'));
    const tmpZip = path.join(staging, 'pack.zip');
    const contentRoot = path.join(staging, 'content');
    fs.mkdirSync(contentRoot, { recursive: true });

    try {
        let audioCount = 0;
        if (kind === 'bible' && bibleFile) {
            const destBibles = path.join(contentRoot, 'bibles');
            fs.mkdirSync(destBibles, { recursive: true });
            fs.copyFileSync(bibleFile, path.join(destBibles, path.basename(bibleFile)));
        }
        if (kind === 'starter-pack') {
            if (biblesDir && fs.existsSync(biblesDir)) {
                copyFilteredFiles(biblesDir, path.join(contentRoot, 'bibles'), (fn) => /\.sqlite3$/i.test(fn));
            }
            if (hymnalsDir && fs.existsSync(hymnalsDir)) {
                const destHymnals = path.join(contentRoot, 'hymnals', language);
                fs.mkdirSync(destHymnals, { recursive: true });
                for (const entry of fs.readdirSync(hymnalsDir, { withFileTypes: true })) {
                    if (!entry.isDirectory()) continue;
                    const srcSub = path.join(hymnalsDir, entry.name);
                    if (!fs.existsSync(path.join(srcSub, 'hymnal.json'))) continue;
                    copyFilteredFiles(srcSub, path.join(destHymnals, entry.name), (fn) =>
                        fn === 'hymnal.json' || fn.endsWith('.mrtp') || fn.endsWith('.ektp') || /^cover\.(jpg|jpeg|png|webp)$/i.test(fn)
                    );
                }
            }
        }
        if (lyricsDir && (kind === 'lyrics' || kind === 'bundle')) {
            copyFilteredFiles(lyricsDir, path.join(contentRoot, 'lyrics'), (fn) =>
                fn === 'hymnal.json' ||
                fn.endsWith('.mrtp') ||
                fn.endsWith('.ektp') ||
                /^cover\.(jpg|jpeg|png|webp)$/i.test(fn)
            );
        }
        if (audioDir && (kind === 'audio' || kind === 'bundle')) {
            audioCount = copyFilteredFiles(audioDir, path.join(contentRoot, 'audio'), (fn) =>
                fn.endsWith('.ogg') || fn.endsWith('.mp3') || fn.endsWith('.m4a')
            );
            if (audioCount === 0) {
                throw new Error('No .ogg/.mp3/.m4a files found in --audio-dir');
            }
        }

        const packManifest = {
            schemaVersion: 1,
            kind,
            hymnalId,
            language,
            name,
            version,
            ...(kind === 'audio' || kind === 'bundle' ? { variant } : {}),
        };
        fs.writeFileSync(path.join(contentRoot, 'pack.json'), JSON.stringify(packManifest, null, 2), 'utf8');

        // Use deflate (-6) for lyrics/bible/starter-pack, store (-0) for audio/bundle
        const zipFlag = (kind === 'audio' || kind === 'bundle') ? '-0' : '-6';
        execFileSync('zip', [zipFlag, '-rq', tmpZip, '.'], { cwd: contentRoot });

        fs.mkdirSync(path.dirname(outPath), { recursive: true });
        const { sizeBytes, sha256 } = await encryptZipToMrta(tmpZip, outPath);

        console.log(`\nPacked ${kind} .mrta -> ${outPath}`);
        console.log(`  sizeBytes: ${sizeBytes} (${(sizeBytes / (1024 * 1024)).toFixed(2)} MB)`);
        console.log(`  sha256:    ${sha256}`);
        if (audioCount > 0) console.log(`  tracks:    ${audioCount}`);

        const snippet = {
            id: hymnalId,
            name,
            language,
            hymnCount: Array.isArray(hymnalMeta.hymns) ? hymnalMeta.hymns.length : 0,
            manifestVersion: version,
            ...(kind === 'lyrics' || kind === 'bundle'
                ? { lyricsPack: { url: `<UPLOAD_URL>/${path.basename(outPath)}`, sizeBytes, sha256 } }
                : {}),
            ...(kind === 'audio'
                ? { audioPacks: { [variant]: { url: `<UPLOAD_URL>/${path.basename(outPath)}`, sizeBytes, sha256, version, trackCount: audioCount } } }
                : {}),
        };
        console.log('\ncatalog.json snippet:\n' + JSON.stringify(snippet, null, 2));
    } finally {
        fs.rmSync(staging, { recursive: true, force: true });
    }
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
