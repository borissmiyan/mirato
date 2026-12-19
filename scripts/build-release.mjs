#!/usr/bin/env node
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const CASTLABS_MIRROR = 'https://github.com/castlabs/electron-releases/releases/download/';
const TARGET_FLAGS = {
    win: ['--win'],
    linux: ['--linux'],
    mac: ['--mac'],
    all: ['-mwl'],
};

const rawArgs = process.argv.slice(2);
const target = rawArgs[0];
const isDryRun = rawArgs.includes('--dry-run');
const extraBuilderArgs = rawArgs.slice(1).filter((a) => a !== '--dry-run');

if (!target || !(target in TARGET_FLAGS)) {
    console.error('Usage: node scripts/build-release.mjs <win|linux|mac|all> [--dry-run] [...electron-builder-args]');
    process.exit(1);
}

function resolveInstalledElectronVersion() {
    const installedPkgPath = path.join(projectRoot, 'node_modules', 'electron', 'package.json');
    if (fs.existsSync(installedPkgPath)) {
        const installed = JSON.parse(fs.readFileSync(installedPkgPath, 'utf-8'));
        if (installed?.version) return String(installed.version);
    }
    const rootPkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf-8'));
    const raw = rootPkg.devDependencies?.electron || rootPkg.dependencies?.electron || '40.9.3';
    return String(raw).replace(/^[^0-9]*/, '');
}

async function verifyCastlabsRelease(wvcusVersion) {
    const encodedTag = encodeURIComponent(`v${wvcusVersion}`);
    const checkUrl = `${CASTLABS_MIRROR}${encodedTag}/SHASUMS256.txt`;
    try {
        const res = await fetch(checkUrl, { method: 'HEAD', redirect: 'follow' });
        if (!res.ok) {
            throw new Error(`HTTP ${res.status} for ${checkUrl}`);
        }
        return true;
    } catch (err) {
        console.warn(`⚠️  Could not verify castLabs release online (${err instanceof Error ? err.message : String(err)}). Continuing with local cache if available.`);
        return false;
    }
}

async function main() {
    const baseVersion = resolveInstalledElectronVersion();
    const wvcusVersion = baseVersion.includes('+wvcus') ? baseVersion : `${baseVersion}+wvcus`;

    console.log(`🎬 [${target.toUpperCase()}] Build with native proprietary codecs (H.264 / H.265 / AAC / MP4)`);
    console.log(`   Base Electron: v${baseVersion}`);
    console.log(`   castLabs ECS : v${wvcusVersion}`);
    console.log(`   Mirror       : ${CASTLABS_MIRROR}`);

    await verifyCastlabsRelease(wvcusVersion);

    const builderArgs = [
        ...TARGET_FLAGS[target],
        ...extraBuilderArgs,
        `-c.electronVersion=${wvcusVersion}`,
        `-c.electronDownload.mirror=${CASTLABS_MIRROR}`,
        `-c.electronDownload.customDir=v${wvcusVersion}`,
    ];

    const cmd = `npx electron-builder ${builderArgs.map((a) => JSON.stringify(a)).join(' ')}`;

    if (isDryRun) {
        console.log(`✅ [dry-run] Would execute:\n   npm run build:renderer && ${cmd}`);
        return;
    }

    console.log(`🏗️  Building renderer & Electron main...`);
    execSync('npm run build:renderer', { cwd: projectRoot, stdio: 'inherit' });

    console.log(`📦 Packaging [${target}] with castLabs Electron v${wvcusVersion}...`);
    execSync(cmd, { cwd: projectRoot, stdio: 'inherit' });
}

main().catch((err) => {
    console.error(`❌ Build [${target}] failed:`, err);
    process.exit(1);
});
