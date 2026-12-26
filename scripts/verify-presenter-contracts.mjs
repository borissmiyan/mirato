#!/usr/bin/env node
// scripts/verify-presenter-contracts.mjs
// ⚡ [Mirato Presenter Runtime & Export Contracts Gate — Domain-Specific]
// Deterministic static & contract checks for critical presenter invariants:
// Undo/Redo integrity, AudioService race/ducking safety, AudioBufferLoader stat,
// PPTX/PDF export HTML/WebP hygiene, PPTX import target normalization,
// .mrtp cycle protection, Timer abort safety, Projector visibility guard,
// and nestedPresentationsCache sync.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function readRel(targetRoot, relPath) {
    const full = path.join(targetRoot, relPath);
    if (!fs.existsSync(full)) return null;
    return fs.readFileSync(full, 'utf8');
}

function lineOf(content, index) {
    return content.slice(0, index).split('\n').length;
}

function runPresenterContractsGate(targetRoot = rootDir) {
    const violations = [];
    const addViolation = (rule, severity, file, line, message) => {
        violations.push({ rule, severity, file, line, message });
    };

    // 1. HISTORY_REDO_SAVES_OLD_STATE
    const historyFile = 'src/core/store/historyStore.ts';
    const historySrc = readRel(targetRoot, historyFile);
    if (historySrc) {
        const undoMatch = /undo\s*:\s*\(\s*\)\s*=>\s*\{[\s\S]{0,600}?future\s*:\s*\[\s*snapshotToRestore\b/.exec(historySrc);
        if (undoMatch) {
            addViolation(
                'HISTORY_REDO_SAVES_OLD_STATE',
                'BLOCKER',
                historyFile,
                lineOf(historySrc, undoMatch.index),
                'historyStore.undo() кладёт восстановленный snapshotToRestore (v0) в future вместо текущего состояния (v1) — Redo сломан.'
            );
        }
    }

    // 2. AUDIO_PLAY_MISSING_STALE_GUARD & AUDIO_DUCKING_IGNORES_MUTE
    const audioFile = 'src/features/presenter/services/AudioService.ts';
    const audioSrc = readRel(targetRoot, audioFile);
    if (audioSrc) {
        const playIdx = audioSrc.indexOf('public async playScope(');
        if (playIdx !== -1) {
            const playBlock = audioSrc.slice(playIdx, playIdx + 2500);
            if (!/this\.targetScopeId\s*!==\s*scope\.id/.test(playBlock)) {
                addViolation(
                    'AUDIO_PLAY_MISSING_STALE_GUARD',
                    'HIGH',
                    audioFile,
                    lineOf(audioSrc, playIdx),
                    'AudioService.playScope() не проверяет this.targetScopeId !== scope.id после async-загрузки — музыка пробивается поверх другого слайда.'
                );
            }
        }
        const duckIdx = audioSrc.indexOf('setDucking(');
        if (duckIdx !== -1) {
            const duckBlock = audioSrc.slice(duckIdx, duckIdx + 900);
            if (!/globalMuted|isMuted/.test(duckBlock)) {
                addViolation(
                    'AUDIO_DUCKING_IGNORES_MUTE',
                    'HIGH',
                    audioFile,
                    lineOf(audioSrc, duckIdx),
                    'AudioService.setDucking() игнорирует globalMuted / scope.isMuted — снятие ducking включает замьюченную дорожку.'
                );
            }
        }
    }

    // 3. AUDIO_LOADER_RAW_URL_STAT
    const loaderFile = 'src/features/presenter/utils/audio/AudioBufferLoader.ts';
    const loaderSrc = readRel(targetRoot, loaderFile);
    if (loaderSrc) {
        const rawStatMatch = /getDuration\s*\(\s*url\s*:[\s\S]{0,1000}?this\.getFileStats\s*\(\s*url\s*\)/.exec(loaderSrc);
        if (rawStatMatch) {
            addViolation(
                'AUDIO_LOADER_RAW_URL_STAT',
                'HIGH',
                loaderFile,
                lineOf(loaderSrc, rawStatMatch.index),
                'AudioBufferLoader.getDuration() передаёт сырой url (SHA-256 / hymnal-audio://) в getFileStats(url) → ENOENT → 0.'
            );
        }
    }

    // 4. EXPORT_RAW_HTML_IN_TEXT & EXPORT_WEBP_AS_PNG
    const exportUtilsFile = 'src/features/presenter/services/export/presentationExportUtils.ts';
    const exportUtilsSrc = readRel(targetRoot, exportUtilsFile);
    if (exportUtilsSrc) {
        const rawHtmlMatch = /const\s+rawText\s*=\s*item\.text\.content\s*;/.exec(exportUtilsSrc);
        if (rawHtmlMatch && !/stripHtml|htmlToPlainText|DOMParser|replace\(\s*\/<\[\^>\]\+\/g/.test(exportUtilsSrc)) {
            addViolation(
                'EXPORT_RAW_HTML_IN_TEXT',
                'BLOCKER',
                exportUtilsFile,
                lineOf(exportUtilsSrc, rawHtmlMatch.index),
                'convertConcreteSlide() передаёт сырой HTML item.text.content в PPTX/PDF без очистки HTML-тегов.'
            );
        }
    }

    const pptxExportFile = 'src/features/presenter/services/export/pptxExportService.ts';
    const pptxExportSrc = readRel(targetRoot, pptxExportFile);
    if (pptxExportSrc) {
        const webpFallbackMatch = /const\s+ext\s*=\s*img\.mimeType\.includes\(['"]jpeg['"]\)[\s\S]{0,80}?\?\s*['"]jpg['"]\s*:\s*['"]png['"]/.exec(pptxExportSrc);
        if (webpFallbackMatch && !/webp/i.test(pptxExportSrc)) {
            addViolation(
                'EXPORT_WEBP_AS_PNG',
                'BLOCKER',
                pptxExportFile,
                lineOf(pptxExportSrc, webpFallbackMatch.index),
                'PptxExportService пакует image/webp как mediaN.png с MIME image/png без конвертации (PowerPoint считает файл повреждённым).'
            );
        }
    }

    // 5. PPTX_IMPORT_BLIND_TARGET_CONCAT
    const pptxImportFile = 'src/features/presenter/services/PptxImportService.ts';
    const pptxImportSrc = readRel(targetRoot, pptxImportFile);
    if (pptxImportSrc) {
        const blindConcatMatch = /`ppt\/\$\{[^}]*Target[^}]*\}`/.exec(pptxImportSrc);
        if (blindConcatMatch) {
            addViolation(
                'PPTX_IMPORT_BLIND_TARGET_CONCAT',
                'HIGH',
                pptxImportFile,
                lineOf(pptxImportSrc, blindConcatMatch.index),
                'PptxImportService конкатенирует `ppt/${Target}` без нормализации абсолютных путей "/ppt/..." (0 слайдов из Google Slides/Keynote).'
            );
        }
    }

    // 6. EKTP_PACK_NO_CYCLE_GUARD
    const ektpFile = 'src/features/presenter/services/ektpService.ts';
    const ektpSrc = readRel(targetRoot, ektpFile);
    if (ektpSrc) {
        const packIdx = ektpSrc.indexOf('async pack(');
        if (packIdx !== -1) {
            const packBlock = ektpSrc.slice(packIdx, packIdx + 3500);
            if (!/visitedIds|visited\s*:\s*Set/i.test(packBlock)) {
                addViolation(
                    'EKTP_PACK_NO_CYCLE_GUARD',
                    'HIGH',
                    ektpFile,
                    lineOf(ektpSrc, packIdx),
                    'EktpService.pack() не отслеживает visitedIds — циклическая вложенность A→B→A вешает экспорт.'
                );
            }
        }
    }

    // 7. TIMER_UNABORTABLE_SEQUENCE
    const timerFile = 'src/features/presenter/hooks/useTimerCore.ts';
    const timerSrc = readRel(targetRoot, timerFile);
    if (timerSrc) {
        const seqIdx = timerSrc.indexOf('runSequence');
        if (seqIdx !== -1) {
            const seqBlock = timerSrc.slice(seqIdx, seqIdx + 1200);
            if (!/AbortController|signal\??\.aborted|cancelledRef|isCancelled/i.test(seqBlock)) {
                addViolation(
                    'TIMER_UNABORTABLE_SEQUENCE',
                    'HIGH',
                    timerFile,
                    lineOf(timerSrc, seqIdx),
                    'useTimerCore.runSequence() не отменяется при уходе со слайда — отложенный Blackout срабатывает на чужом слайде.'
                );
            }
        }
    }

    // 8. PROJECTOR_HIDDEN_BROADCAST
    const winMgrFile = 'electron/windows/windowManager.ts';
    const winMgrSrc = readRel(targetRoot, winMgrFile);
    if (winMgrSrc) {
        const cmdIdx = winMgrSrc.indexOf("ipcMain.on('projector-command'");
        if (cmdIdx !== -1) {
            const cmdBlock = winMgrSrc.slice(cmdIdx, cmdIdx + 550);
            if (!/isVisible\s*\(\s*\)/.test(cmdBlock)) {
                addViolation(
                    'PROJECTOR_HIDDEN_BROADCAST',
                    'HIGH',
                    winMgrFile,
                    lineOf(winMgrSrc, cmdIdx),
                    'projector-command рассылается в скрытое (pre-warmed) окно проектора без проверки isVisible() — звук видео играет в фоне.'
                );
            }
        }
    }

    // 9. NESTED_CACHE_STALE_ON_SLIDE_UPDATE
    const slideOpsFile = 'src/features/presenter/store/slices/createSlideOperationsSlice.ts';
    const slideOpsSrc = readRel(targetRoot, slideOpsFile);
    if (slideOpsSrc) {
        const updIdx = slideOpsSrc.indexOf('updatePresentationSlides:');
        if (updIdx !== -1) {
            const updBlock = slideOpsSrc.slice(updIdx, updIdx + 1200);
            if (!/nestedPresentationsCache/.test(updBlock)) {
                addViolation(
                    'NESTED_CACHE_STALE_ON_SLIDE_UPDATE',
                    'BLOCKER',
                    slideOpsFile,
                    lineOf(slideOpsSrc, updIdx),
                    'updatePresentationSlides() не синхронизирует nestedPresentationsCache — правки вложенных презентаций пропадают в UI.'
                );
            }
        }
    }

    // 10. APPLY_BG_READS_STALE_DEXIE (A-04)
    const slideDesignFile = 'src/features/presenter/store/slices/createSlideDesignSlice.ts';
    const slideDesignSrc = readRel(targetRoot, slideDesignFile);
    if (slideDesignSrc) {
        const applyIdx = slideDesignSrc.indexOf('applyBackgroundToAll:');
        if (applyIdx !== -1) {
            const applyBlock = slideDesignSrc.slice(applyIdx, applyIdx + 600);
            if (/db\.presentationFiles\.get\s*\(/.test(applyBlock) && !/flushPendingDbUpdates|resolveLatestPresentation/.test(applyBlock)) {
                addViolation(
                    'APPLY_BG_READS_STALE_DEXIE',
                    'BLOCKER',
                    slideDesignFile,
                    lineOf(slideDesignSrc, applyIdx),
                    'applyBackgroundToAll() читает db.presentationFiles.get() напрямую, затирая несохранённый 300ms debounce.'
                );
            }
        }
    }

    // 11. UNDO_MUTATES_BEFORE_PRES_CHECK (B-01)
    const canvasSliceFile = 'src/features/presenter/store/slices/createCanvasSlice.ts';
    const canvasSliceSrc = readRel(targetRoot, canvasSliceFile);
    if (canvasSliceSrc) {
        const undoIdx = canvasSliceSrc.indexOf('undo: async');
        if (undoIdx !== -1) {
            const undoBlock = canvasSliceSrc.slice(undoIdx, undoIdx + 450);
            if (/const\s+snapshot\s*=\s*useHistoryStore\.getState\(\)\.undo\(\)/.test(undoBlock) && /snapshot\.presentationId\s*!==/.test(undoBlock)) {
                addViolation(
                    'UNDO_MUTATES_BEFORE_PRES_CHECK',
                    'HIGH',
                    canvasSliceFile,
                    lineOf(canvasSliceSrc, undoIdx),
                    'createCanvasSlice.undo() мутирует стек historyStore ДО проверки snapshot.presentationId !== currentPresId.'
                );
            }
        }
    }

    // 12. TIMER_MUTATES_PERSIST_FROM_PROJECTOR (C-01)
    if (timerSrc) {
        const timerMutMatch = /usePresentationStore\.getState\(\)\.updateSlideBackground\s*\(/.exec(timerSrc);
        if (timerMutMatch && !timerSrc.includes('@harness-ignore: timer-projector-persist')) {
            addViolation(
                'TIMER_MUTATES_PERSIST_FROM_PROJECTOR',
                'HIGH',
                timerFile,
                lineOf(timerSrc, timerMutMatch.index),
                'useTimerCore вызывает usePresentationStore.getState().updateSlideBackground() прямо из окна проектора (портит localStorage и не работает без selectedPresentationId).'
            );
        }
    }

    // 13. PROJECTOR_SILENT_PREVIEW_LIVE (C-04)
    const projHelperFile = 'src/app/hooks/projectorLifecycleHelpers.ts';
    const projHelperSrc = readRel(targetRoot, projHelperFile);
    if (projHelperSrc) {
        const fallbackMatch = /liveSlideId\s*\|\|\s*presStore\.previewSlideId/.exec(projHelperSrc);
        if (fallbackMatch && !projHelperSrc.includes('setLiveSlide')) {
            addViolation(
                'PROJECTOR_SILENT_PREVIEW_LIVE',
                'HIGH',
                projHelperFile,
                lineOf(projHelperSrc, fallbackMatch.index),
                'syncInitialProjectorState выводит previewSlideId в зал при liveSlideId === null без синхронизации setLiveSlide().'
            );
        }
    }

    // 14. TEXT_RENDERER_GLOBAL_STYLE_LEAK (C-06)
    const textRendererFile = 'src/features/presenter/components/slide-editor/renderers/TextRenderer.tsx';
    const textRendererSrc = readRel(targetRoot, textRendererFile);
    if (textRendererSrc) {
        const styleLeakMatch = /<style\b[\s\S]{0,1200}?\bul,\s*ol\s*\{/.exec(textRendererSrc);
        if (styleLeakMatch) {
            addViolation(
                'TEXT_RENDERER_GLOBAL_STYLE_LEAK',
                'MEDIUM',
                textRendererFile,
                lineOf(textRendererSrc, styleLeakMatch.index),
                'TextRenderer инжектирует глобальный <style> с неизолированными селекторами ul, ol на каждый текстовый блок.'
            );
        }
    }

    // 15. EKTP_SPLIT_OVERWRITE_BY_ORDER (D-03)
    if (ektpSrc) {
        const splitOrderMatch = /`[^`]*slide-\$\{slide\.order\}\.json`/.exec(ektpSrc);
        if (splitOrderMatch) {
            addViolation(
                'EKTP_SPLIT_OVERWRITE_BY_ORDER',
                'MEDIUM',
                ektpFile,
                lineOf(ektpSrc, splitOrderMatch.index),
                'EktpService.pack() именует split-слайды по slide.order — при дубликатах order слайды молча перезаписывают друг друга.'
            );
        }
    }

    // 16. LAN_HIDDEN_PROJECTOR_BROADCAST (G-04, Layer B Mirato-specific projector-command guard)
    const remoteServerFile = 'electron/remote-server.ts';
    const remoteServerSrc = readRel(targetRoot, remoteServerFile);
    if (remoteServerSrc) {
        const remoteProjCmdRe = /win\.webContents\.send\s*\(\s*['"`]projector-command['"`]/g;
        for (const m of remoteServerSrc.matchAll(remoteProjCmdRe)) {
            const ctx = remoteServerSrc.slice(Math.max(0, m.index - 220), m.index + 80);
            if (!/isVisible\s*\(\s*\)/.test(ctx) && !remoteServerSrc.includes('@harness-ignore: lan-hidden-projector')) {
                addViolation(
                    'LAN_HIDDEN_PROJECTOR_BROADCAST',
                    'HIGH',
                    remoteServerFile,
                    lineOf(remoteServerSrc, m.index),
                    'LAN-сервер рассылает projector-command в окна без проверки win.isVisible() (скрытый проектор воспроизводит звук).'
                );
                break;
            }
        }
    }

    console.log(`⚡ [Presenter Contracts Gate] Найдено ${violations.length} нарушений.`);
    for (const v of violations) {
        console.error(`  ✖ [${v.severity}] [${v.rule}] ${v.file}:${v.line} — ${v.message}`);
    }

    return { violations };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
    const { violations } = runPresenterContractsGate(rootDir);
    if (violations.length > 0) process.exit(1);
}

export { runPresenterContractsGate };
