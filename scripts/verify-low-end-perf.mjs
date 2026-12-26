#!/usr/bin/env node
/**
 * scripts/verify-low-end-perf.mjs
 *
 * Deterministic Low-End Hardware Performance Hard Gate for Mirato.
 * Prevents regressions in:
 * 1. LAZY_MODALS_GATE — heavy modals & ProjectorView must stay React.lazy + unmounted when closed.
 * 2. VIDEO_DECODE_HYGIENE_GATE — no video decoding in remote/phone UI, no autoPlay <video> in cards/tiles,
 *    and strict preview/remote guards in SlideBackground & VideoSlideRenderer.
 * 3. DEXIE_LIVE_QUERY_RATCHET — forbids useLiveQuery in FontPrewarmer, caps SlideContentRenderer,
 *    and enforces a global ratchet baseline on total useLiveQuery calls across src/.
 * 4. ELECTRON_RAM_GATE — hidden projector prewarm must check RAM >= 8GB & multi-display,
 *    with backgroundThrottling enabled while hidden.
 * 5. TIMELINE_VIRTUALIZATION_AND_CACHE_GATE — TimelineSlideTrack viewport windowing &
 *    SlideTile 5s static thumbnail cache must remain intact.
 * 6. TIMELINE_CACHE_KEY_CONTRACT_GATE — SlideTile & VirtualizedSlidePlaceholder key by slide.id + video posterFrame.
 * 7. THUMBNAIL_ZERO_BLANK_GUARD — ThumbnailService guards missing assets & uses radial vignette.
 * 8. THUMBNAIL_PIVOT_AND_AUTOSIZE_GATE — Canvas2D thumbnails honor pivotX/pivotY, textCase & auto-height.
 * 9. TIMELINE_NO_LIVE_TEARDOWN_GATE — fast-scroll deferral never unmounts already-rendered SlideTile.
 * 10. AUDIO_WAVEFORM_CONSTANT_SCALE_GATE — AudioWaveform keeps constant pixel bar density on expanded scopes.
 *
 * Usage:
 *   node scripts/verify-low-end-perf.mjs
 *   node scripts/verify-low-end-perf.mjs --update-baseline
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const BASELINE_PATH = path.join(ROOT, '.dexie-live-query-baseline.json');

function readRel(rootDir, relPath) {
    const full = path.join(rootDir, relPath);
    if (!fs.existsSync(full)) return null;
    return fs.readFileSync(full, 'utf8');
}

function walkSourceFiles(dir, out = []) {
    if (!fs.existsSync(dir)) return out;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'dist-electron') continue;
            walkSourceFiles(full, out);
        } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.(test|spec)\./.test(entry.name)) {
            out.push(full);
        }
    }
    return out;
}

export function runLowEndPerfGate(targetRoot = ROOT, options = {}) {
    const violations = [];
    const add = (rule, file, message) => violations.push({ rule, file, message });

    // 1. LAZY_MODALS_GATE
    const appModals = readRel(targetRoot, 'src/app/components/AppModals.tsx');
    if (appModals) {
        const syncModalImports = [...appModals.matchAll(/^import\s+.*Modal.*from\s+['"]@\/features\//gm)];
        if (syncModalImports.length > 0) {
            add('LAZY_MODALS_GATE', 'src/app/components/AppModals.tsx', `Обнаружен синхронный импорт модалки (${syncModalImports.length}x) — все модалки обязаны грузиться через React.lazy().`);
        }
        if (!appModals.includes('openIds.has(ModalType.') || !appModals.includes('settingsOpen &&')) {
            add('LAZY_MODALS_GATE', 'src/app/components/AppModals.tsx', 'Модалки в AppModals обязаны условно монтироваться (openIds.has(...) && <Modal />) для размонтирования при закрытии.');
        }
    }

    const controllerLayout = readRel(targetRoot, 'src/app/layouts/ControllerLayout.tsx');
    if (controllerLayout) {
        if (/^import\s+\{[^}]*WirelessRelayModal[^}]*\}\s+from/m.test(controllerLayout)) {
            add('LAZY_MODALS_GATE', 'src/app/layouts/ControllerLayout.tsx', 'WirelessRelayModal обязан загружаться через React.lazy() и монтироваться только при isRelayModalOpen.');
        }
        if (/^import\s+\{\s*OnboardingWizard\s*\}\s+from/m.test(controllerLayout)) {
            add('LAZY_MODALS_GATE', 'src/app/layouts/ControllerLayout.tsx', 'OnboardingWizard обязан загружаться через React.lazy().');
        }
    }

    const appTsx = readRel(targetRoot, 'src/app/App.tsx');
    if (appTsx && /^import\s+ProjectorView\s+from/m.test(appTsx)) {
        add('LAZY_MODALS_GATE', 'src/app/App.tsx', 'ProjectorView обязан загружаться через React.lazy() в App.tsx.');
    }

    // 2. VIDEO_DECODE_HYGIENE_GATE
    const srcFiles = walkSourceFiles(path.join(targetRoot, 'src'));
    const liveQueryCounts = {};
    let liveQueryTotal = 0;

    for (const full of srcFiles) {
        const rel = path.relative(targetRoot, full).replace(/\\/g, '/');
        const content = fs.readFileSync(full, 'utf8');

        // Count useLiveQuery for ratchet
        const lqMatches = content.match(/\buseLiveQuery\s*\(/g);
        if (lqMatches && lqMatches.length > 0) {
            liveQueryCounts[rel] = lqMatches.length;
            liveQueryTotal += lqMatches.length;
        }

        // Forbid <video> in remote/phone UI
        if (rel.startsWith('src/remote/') && /<video\b/.test(content) && !content.includes('@harness-ignore: remote-video')) {
            add('VIDEO_DECODE_HYGIENE_GATE', rel, 'Запрещено рендерить <video> в мобильном пульте (src/remote/) — показывайте статичный постер.');
        }

        // Forbid <video autoPlay> inside cards/tiles
        if (/(?:Card|Tile)\.tsx$/.test(rel) && /<video[\s\S]{0,300}autoPlay/.test(content) && !content.includes('@harness-ignore: card-video-autoplay')) {
            add('VIDEO_DECODE_HYGIENE_GATE', rel, 'Запрещён <video autoPlay> внутри карточек/плиток списков — видео декодируется только на проекторе или в Quick Look.');
        }
    }

    const slideBg = readRel(targetRoot, 'src/features/presenter/components/display/SlideBackground.tsx');
    if (slideBg && !/if\s*\(\s*isPreview\s*\|\|\s*isRemoteClient\s*\)/.test(slideBg)) {
        add('VIDEO_DECODE_HYGIENE_GATE', 'src/features/presenter/components/display/SlideBackground.tsx', 'SlideBackground обязан блокировать декодирование видеофонов при isPreview || isRemoteClient.');
    }

    const videoRenderer = readRel(targetRoot, 'src/features/presenter/components/display/VideoSlideRenderer.tsx');
    if (videoRenderer && !/if\s*\(\s*isRemote\s*\)/.test(videoRenderer)) {
        add('VIDEO_DECODE_HYGIENE_GATE', 'src/features/presenter/components/display/VideoSlideRenderer.tsx', 'VideoSlideRenderer обязан отключать <video> на мобильном пульте (if (isRemote)).');
    }

    // 3. DEXIE_LIVE_QUERY_RATCHET
    const fontPrewarmer = readRel(targetRoot, 'src/features/presenter/components/fonts/FontPrewarmer.tsx');
    if (fontPrewarmer && /\buseLiveQuery\s*\(/.test(fontPrewarmer)) {
        add('DEXIE_LIVE_QUERY_RATCHET', 'src/features/presenter/components/fonts/FontPrewarmer.tsx', 'FontPrewarmer не должен использовать useLiveQuery — используйте дебаунс-загрузку.');
    }

    const slideRenderer = readRel(targetRoot, 'src/features/presenter/components/slide-editor/SlideContentRenderer.tsx');
    if (slideRenderer) {
        const count = (slideRenderer.match(/\buseLiveQuery\s*\(/g) || []).length;
        if (count > 1) {
            add('DEXIE_LIVE_QUERY_RATCHET', 'src/features/presenter/components/slide-editor/SlideContentRenderer.tsx', `SlideContentRenderer содержит ${count} useLiveQuery (максимум 1 для fallback-шаблона).`);
        }
    }

    if (options.updateBaseline) {
        fs.writeFileSync(
            BASELINE_PATH,
            JSON.stringify({ total: liveQueryTotal, counts: liveQueryCounts }, null, 2) + '\n',
            'utf8'
        );
        console.log(`✅ [Low-End Perf Gate] Dexie useLiveQuery baseline updated: ${liveQueryTotal} calls across ${Object.keys(liveQueryCounts).length} files.`);
        return { ok: true, violations: [], liveQueryTotal };
    }

    if (fs.existsSync(BASELINE_PATH)) {
        const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'));
        const baseCounts = baseline.counts || {};
        for (const [file, count] of Object.entries(liveQueryCounts)) {
            const prev = baseCounts[file] || 0;
            if (count > prev) {
                add(
                    'DEXIE_LIVE_QUERY_RATCHET',
                    file,
                    `Выросло число useLiveQuery (${prev} -> ${count}). Используйте одноразовый fetch/Zustand-кэш вместо новых подписок на всю таблицу.`
                );
            }
        }
    }

    // 4. ELECTRON_RAM_GATE
    const winMgr = readRel(targetRoot, 'electron/windows/windowManager.ts');
    if (winMgr) {
        if (!winMgr.includes('os.totalmem()') || !winMgr.includes('getAllDisplays().length > 1')) {
            add('ELECTRON_RAM_GATE', 'electron/windows/windowManager.ts', 'Скрытый pre-warm projectorWindow обязан проверять os.totalmem() и наличие > 1 дисплея.');
        }
        if (!winMgr.includes('backgroundThrottling: hiddenPrewarm')) {
            add('ELECTRON_RAM_GATE', 'electron/windows/windowManager.ts', 'projectorWindow обязан включать backgroundThrottling: hiddenPrewarm пока окно скрыто.');
        }
    }

    // 5. TIMELINE_VIRTUALIZATION_AND_CACHE_GATE
    const track = readRel(targetRoot, 'src/features/presenter/components/timeline/TimelineSlideTrack.tsx');
    if (track && (!track.includes('VIRTUALIZE_THRESHOLD') || !track.includes('isLowPerformanceMode'))) {
        add('TIMELINE_VIRTUALIZATION_AND_CACHE_GATE', 'src/features/presenter/components/timeline/TimelineSlideTrack.tsx', 'TimelineSlideTrack обязан сохранять горизонтальную виртуализацию (VIRTUALIZE_THRESHOLD) и учёт isLowPerformanceMode().');
    }

    const slideTile = readRel(targetRoot, 'src/features/presenter/components/timeline/SlideTile.tsx');
    if (slideTile && (!slideTile.includes('slideThumbnailCache') || !slideTile.includes('computeSlideContentHash'))) {
        add('TIMELINE_VIRTUALIZATION_AND_CACHE_GATE', 'src/features/presenter/components/timeline/SlideTile.tsx', 'SlideTile обязан использовать кэш статичных превью (slideThumbnailCache + computeSlideContentHash).');
    }

    // 6. TIMELINE_CACHE_KEY_CONTRACT_GATE — writer (SlideTile) & reader (VirtualizedSlidePlaceholder)
    // must both key slideThumbnailCache strictly by timeline card `slide.id` (never `displaySlide.id`,
    // which diverges on master/nested hymn slides and breaks placeholder cache hits).
    if (slideTile && /slideThumbnailCache\.(?:get|peek|set)\(\s*displaySlide\.id\b/.test(slideTile)) {
        add(
            'TIMELINE_CACHE_KEY_CONTRACT_GATE',
            'src/features/presenter/components/timeline/SlideTile.tsx',
            'SlideTile обязан индексировать slideThumbnailCache по slide.id (ID карточки таймлайна), а не по displaySlide.id — иначе у мастер-слайдов (гимнов/вложенных презентаций) ключи расходятся с VirtualizedSlidePlaceholder.'
        );
    }

    const placeholder = readRel(targetRoot, 'src/features/presenter/components/timeline/VirtualizedSlidePlaceholder.tsx');
    if (placeholder) {
        if (!placeholder.includes('slideThumbnailCache.peek(slide.id)')) {
            add(
                'TIMELINE_CACHE_KEY_CONTRACT_GATE',
                'src/features/presenter/components/timeline/VirtualizedSlidePlaceholder.tsx',
                'VirtualizedSlidePlaceholder обязан читать кэш миниатюр строго по slideThumbnailCache.peek(slide.id).'
            );
        }
        if (!placeholder.includes('posterFrame')) {
            add(
                'TIMELINE_CACHE_KEY_CONTRACT_GATE',
                'src/features/presenter/components/timeline/VirtualizedSlidePlaceholder.tsx',
                'VirtualizedSlidePlaceholder обязан отображать videoSettings.posterFrame для видео-слайдов, чтобы они не мигали пустой заглушкой.'
            );
        }
    }

    // 7. THUMBNAIL_ZERO_BLANK_GUARD & VIGNETTE GATE
    const thumbService = readRel(targetRoot, 'src/features/presenter/services/ThumbnailService.ts');
    if (thumbService) {
        if (!thumbService.includes('hasRenderedVisual') || !thumbService.includes('hadMissingAsset')) {
            add(
                'THUMBNAIL_ZERO_BLANK_GUARD',
                'src/features/presenter/services/ThumbnailService.ts',
                'ThumbnailService.generateForSlide обязан проверять hasRenderedVisual и hadMissingAsset, возвращая null при неполном рендере (чтобы миниатюры не пропадали в чёрные прямоугольники).'
            );
        }
        if (thumbService.includes('dimmingOpacity') && !thumbService.includes('createRadialGradient')) {
            add(
                'THUMBNAIL_ZERO_BLANK_GUARD',
                'src/features/presenter/services/ThumbnailService.ts',
                'ThumbnailService обязан рисовать dimmingOpacity радиальным градиентом (виньеткой), а не сплошной чёрной заливкой.'
            );
        }
    }

    // 8. THUMBNAIL_PIVOT_AND_AUTOSIZE_GATE — Canvas2D thumbnails must match getCanvasItemStyle() pivot & auto-height
    const thumbHelpers = readRel(targetRoot, 'src/features/presenter/services/thumbnailCanvasHelpers.ts');
    if (thumbHelpers) {
        if (!thumbHelpers.includes('pivotX') || !thumbHelpers.includes('pivotY')) {
            add(
                'THUMBNAIL_PIVOT_AND_AUTOSIZE_GATE',
                'src/features/presenter/services/thumbnailCanvasHelpers.ts',
                'thumbnailCanvasHelpers обязан учитывать pivotX/pivotY (как getCanvasItemStyle), иначе текст в миниатюрах уезжает в правый нижний угол.'
            );
        }
        if (!thumbHelpers.includes('auto-height') || !thumbHelpers.includes('textCase')) {
            add(
                'THUMBNAIL_PIVOT_AND_AUTOSIZE_GATE',
                'src/features/presenter/services/thumbnailCanvasHelpers.ts',
                'thumbnailCanvasHelpers обязан поддерживать auto-height (без обрезки строк) и textCase (uppercase/lowercase/titlecase).'
            );
        }
    }

    // 9. TIMELINE_NO_LIVE_TEARDOWN_GATE — fast-scroll deferral must never unmount an already-rendered SlideTile
    if (slideTile && slideTile.includes('deferLiveRender') && !slideTile.includes('hasRenderedLiveRef')) {
        add(
            'TIMELINE_NO_LIVE_TEARDOWN_GATE',
            'src/features/presenter/components/timeline/SlideTile.tsx',
            'SlideTile обязан защищать уже смонтированный SlideContentRenderer через hasRenderedLiveRef, чтобы deferLiveRender не вызывал перерендер видимых слайдов при быстром скролле.'
        );
    }

    // 10. AUDIO_WAVEFORM_CONSTANT_SCALE_GATE — waveform bars must keep constant pixel density on expanded tracks
    const audioWaveform = readRel(targetRoot, 'src/features/presenter/components/timeline/AudioScopeBlock/AudioWaveform.tsx');
    if (audioWaveform) {
        if (audioWaveform.includes('viewBox="0 0 100 100"')) {
            add(
                'AUDIO_WAVEFORM_CONSTANT_SCALE_GATE',
                'src/features/presenter/components/timeline/AudioScopeBlock/AudioWaveform.tsx',
                'AudioWaveform не должен использовать фиксированный viewBox="0 0 100 100" — он растягивает столбики в жирные квадраты при развёрнутой презентации. Используйте реальную ширину контейнера (ResizeObserver + BAR_WIDTH_PX).'
            );
        }
    }

    return { ok: violations.length === 0, violations, liveQueryTotal };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
    const updateBaseline = process.argv.includes('--update-baseline');
    const res = runLowEndPerfGate(ROOT, { updateBaseline });
    if (updateBaseline) process.exit(0);

    if (!res.ok) {
        console.error('\n🛑 [Low-End Perf Gate] Обнаружены регрессии производительности для слабых ПК:');
        for (const v of res.violations) {
            console.error(`   ❌ [${v.rule}] ${v.file} — ${v.message}`);
        }
        console.error('');
        process.exit(1);
    }

    console.log(`🛡️ [Low-End Perf Gate] PASS — 0 нарушений (useLiveQuery total: ${res.liveQueryTotal}).`);
}
