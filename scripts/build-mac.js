import { execFileSync, execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const CASTLABS_MIRROR = 'https://github.com/castlabs/electron-releases/releases/download/';
const mode = process.argv[2]; // 'modern' | 'legacy'
const requestedArch = process.argv[3]; // optional: 'arm64' | 'x64' | 'both'

if (!mode || (mode !== 'modern' && mode !== 'legacy')) {
  console.error('Usage: node scripts/build-mac.js <modern|legacy> [arm64|x64|both]');
  process.exit(1);
}

function resolveInstalledElectronVersion() {
  const installedPkgPath = path.join(projectRoot, 'node_modules', 'electron', 'package.json');
  if (fs.existsSync(installedPkgPath)) {
    const installed = JSON.parse(fs.readFileSync(installedPkgPath, 'utf-8'));
    if (installed?.version) return String(installed.version);
  }
  const rootPkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf-8'));
  return String(rootPkg.devDependencies?.electron || '40.9.3').replace(/^[^0-9]*/, '');
}

const installedVersion = resolveInstalledElectronVersion();
const modernWvcus = installedVersion.includes('+wvcus') ? installedVersion : `${installedVersion}+wvcus`;

const config = {
  modern: {
    electronVersion: modernWvcus,
    useCastlabs: true,
    minSystem: '12.0.0',      // Monterey
    suffix: 'macOS12+',
  },
  legacy: {
    electronVersion: '28.3.0',
    useCastlabs: false,
    minSystem: '11.0.0',      // Big Sur
    suffix: 'macOS11-legacy',
  },
};

const { electronVersion, useCastlabs, minSystem, suffix } = config[mode];
const targetArchs = requestedArch && requestedArch !== 'both' ? [requestedArch] : ['arm64', 'x64'];

console.log(`🚀 Starting ${mode} build for macOS [${targetArchs.join(', ')}] (Electron v${electronVersion}, min OS v${minSystem})...`);

const archFlags = targetArchs.map((a) => `--${a}`);
const builderArgs = [
  '--mac',
  ...archFlags,
  `-c.electronVersion=${electronVersion}`,
  `-c.mac.extendInfo.LSMinimumSystemVersion=${minSystem}`,
  `-c.directories.output=release/${mode}`,
  `-c.artifactName=Mirato-\${version}-${suffix}-\${arch}.\${ext}`,
  ...(useCastlabs
    ? [
        `-c.electronDownload.mirror=${CASTLABS_MIRROR}`,
        `-c.electronDownload.customDir=v${electronVersion}`,
      ]
    : []),
];

try {
  console.log(`🏗️ Building renderer & Electron main...`);
  execSync('npm run build:renderer', { cwd: projectRoot, stdio: 'inherit' });
  console.log(`📦 Packaging macOS (${mode}) without mutating package.json...`);
  execFileSync('npx', ['electron-builder', ...builderArgs], {
    cwd: projectRoot,
    stdio: 'inherit',
    env: { ...process.env, CSC_IDENTITY_AUTO_DISCOVERY: 'false' },
  });
} catch (error) {
  console.error('❌ Build failed:', error);
  process.exit(1);
}
