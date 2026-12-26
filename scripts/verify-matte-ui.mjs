#!/usr/bin/env node
/**
 * scripts/verify-matte-ui.mjs
 *
 * Hard Gate for the 100% Solid Matte UI Standard (adapted from Yak-Money / DESIGN-AI.md / AP-005).
 *
 * Rules:
 * 1. ZERO `backdrop-blur*` in UI chrome (hard blocker, 0 allowed outside slide/photo content).
 * 2. Ratchet baseline for legacy translucent UI surfaces (`bg-white/5`, `bg-white/10`,
 *    `bg-stone-900/40..80`, `bg-black/40..60`, etc.) so zero NEW translucent surfaces can enter UI.
 *
 * Allowed slide/photo content files (user-authored slide effects, photo editor, projector themes):
 * - src/core/utils/effectUtils.ts
 * - src/features/presenter/components/display/timer-styles/*
 * - src/features/presenter/components/bible/*VerseDisplay.tsx
 *
 * Usage:
 *   node scripts/verify-matte-ui.mjs
 *   node scripts/verify-matte-ui.mjs --update-baseline
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');
const BASELINE_PATH = path.join(ROOT, '.matte-ui-baseline.json');

const SLIDE_CONTENT_ALLOWLIST = [
    /^src\/core\/utils\/effectUtils\.ts$/,
    /^src\/features\/presenter\/components\/display\/timer-styles\//,
    /^src\/features\/presenter\/components\/bible\/(?:Parallel|Multi)?VerseDisplay\.tsx$/,
];

const BACKDROP_BLUR_RE = /\bbackdrop-blur(?:-(?:xs|sm|md|lg|xl|2xl|3xl|\[[^\]]+\]))?\b/g;

const TRANSLUCENT_SURFACE_PATTERNS = [
    /\bbg-white\/(?:[0-9]+|\[[^\]]+\])\b/g,
    /\bbg-stone-(?:900|950)\/(?:[1-8][0-9]|[0-9])\b/g,
    /\bbg-black\/(?:[1-7][0-9]|[0-9])\b/g,
];

const SCRIM_LINE_RE = /fixed\s+inset-0|absolute\s+inset-0/;

function isSlideContentFile(relPath) {
    return SLIDE_CONTENT_ALLOWLIST.some((re) => re.test(relPath));
}

function walk(dir) {
    let out = [];
    if (!fs.existsSync(dir)) return out;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            out = out.concat(walk(full));
        } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.(test|spec)\./.test(entry.name)) {
            out.push(full);
        }
    }
    return out;
}

export function scanMatteUi(targetRoot = ROOT) {
    const blurViolations = [];
    const translucentCounts = {};
    let translucentTotal = 0;

    for (const file of walk(path.join(targetRoot, 'src'))) {
        const rel = path.relative(targetRoot, file).replace(/\\/g, '/');
        if (isSlideContentFile(rel)) continue;

        const content = fs.readFileSync(file, 'utf8');
        if (content.includes('@harness-ignore: matte-ui')) continue;

        const lines = content.split('\n');
        let fileTranslucent = 0;

        for (let idx = 0; idx < lines.length; idx++) {
            const line = lines[idx];
            if (line.includes('@harness-ignore: matte-ui-line')) continue;

            const blurMatches = line.match(BACKDROP_BLUR_RE);
            if (blurMatches) {
                blurViolations.push({
                    file: rel,
                    line: idx + 1,
                    match: blurMatches.join(', '),
                });
            }

            if (!SCRIM_LINE_RE.test(line)) {
                for (const re of TRANSLUCENT_SURFACE_PATTERNS) {
                    const m = line.match(re);
                    if (m) fileTranslucent += m.length;
                }
            }
        }

        if (fileTranslucent > 0) {
            translucentCounts[rel] = fileTranslucent;
            translucentTotal += fileTranslucent;
        }
    }

    return { blurViolations, translucentTotal, translucentCounts };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isMain) {
    const { blurViolations, translucentTotal, translucentCounts } = scanMatteUi(ROOT);

    if (process.argv.includes('--update-baseline')) {
        fs.writeFileSync(
            BASELINE_PATH,
            JSON.stringify({ total: translucentTotal, counts: translucentCounts }, null, 2) + '\n',
            'utf8'
        );
        console.log(
            `✅ [Matte UI Gate] Baseline updated: ${translucentTotal} legacy translucent surfaces across ${Object.keys(translucentCounts).length} files (blur violations: ${blurViolations.length}).`
        );
        process.exit(0);
    }

    if (blurViolations.length > 0) {
        console.error('\n🛑 [Matte UI Gate] Запрещённый backdrop-blur обнаружен в UI-интерфейсе (AP-005 / Yak-Money Standard):');
        for (const v of blurViolations) {
            console.error(`   ❌ ${v.file}:${v.line} -> ${v.match}`);
        }
        console.error('\nИспользуйте сплошные матовые поверхности (--surface-panel, --surface-card, bg-stone-950/95 для modal scrim) без backdrop-blur.\n');
        process.exit(1);
    }

    let baselineTotal = 0;
    let baselineCounts = {};
    if (fs.existsSync(BASELINE_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'));
        baselineTotal = Number(parsed.total || 0);
        baselineCounts = parsed.counts || {};
    }

    const regressions = [];
    for (const [file, count] of Object.entries(translucentCounts)) {
        const prev = baselineCounts[file] || 0;
        if (count > prev) {
            regressions.push({ file, prev, count });
        }
    }

    if (regressions.length > 0) {
        console.error('\n🛑 [Matte UI Gate] Обнаружены новые полупрозрачные UI-поверхности (AP-005 / Yak-Money Standard):');
        for (const r of regressions) {
            console.error(`   ❌ ${r.file}: ${r.prev} -> ${r.count}`);
        }
        console.error('\nИспользуйте сплошные матовые токены (--surface-panel, --surface-card, --surface-card-hover, bg-stone-900) вместо bg-white/* и bg-stone-900/*.\n');
        process.exit(1);
    }

    console.log(
        `🛡️ [Matte UI Gate] PASS — 0 backdrop-blur в UI, 0 новых полупрозрачностей (legacy baseline: ${baselineTotal}, сейчас: ${translucentTotal}).`
    );
}
