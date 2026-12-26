import React, { useCallback, useMemo, useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/core/utils/cn';
import { IAudioScope, ICanvasSlide, HymnalAudioVariant, IMediaItem } from '@/core/types';
import { Music, Mic, Trash2, ArrowRightLeft, Copy, Layers } from 'lucide-react';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { usePresenterStore } from '@/features/presenter/store/presenterStore';
import { db } from '@/core/db';
import ContextMenu, { ContextMenuItem } from '@/shared/ui/ContextMenu';
import { gainToDb, dbToGain } from '@/core/utils/audioUtils';
import { TimelineItem } from './hooks/useTimelineLayout';
import { IpcService } from '@/core/services/ipcService';
import {
    parseHymnalAudioFileId,
    rewriteHymnalAudioFileIdVariant,
} from '@/features/hymns/services/hymnalAudioCatalog';
import { audioService } from '@/features/presenter/services/AudioService';

// Sub-components & Hooks
import { useAudioScopeDrag } from './AudioScopeBlock/useAudioScopeDrag';
import { AudioScopeBlockContent } from './AudioScopeBlock/AudioScopeBlockContent';
import { isTechnicalId, computeAudioScopeRepairUpdates } from './AudioScopeBlock/audioScopeUtils';

interface AudioScopeBlockProps {
    scope: IAudioScope;
    startIdx: number;
    endIdx: number;
    visualTimeline: TimelineItem[];
    tileGap: number;
    readOnly?: boolean;
    /** Optional override handler when switching Minus/Plus variant on virtual IHymnSlide audio clips. */
    onSwitchAudioVariant?: (targetVariant: HymnalAudioVariant) => void;
}

// Tracks already repaired in this session to prevent re-writes
const sessionRepairedIds = new Set<string>();

const AudioScopeBlock: React.FC<AudioScopeBlockProps> = ({
    scope,
    startIdx,
    endIdx,
    visualTimeline,
    readOnly = false,
    onSwitchAudioVariant,
}) => {
    const { t } = useTranslation();

    // ─── Granular Selectors to prevent full store subscription ────────────────
    const updateAudioScopeBoundary = usePresentationStore(s => s.updateAudioScopeBoundary);
    const updateAudioScope = usePresentationStore(s => s.updateAudioScope);
    const removeAudioScope = usePresentationStore(s => s.removeAudioScope);
    const duplicateAudioScope = usePresentationStore(s => s.duplicateAudioScope);
    const copyAudioScope = usePresentationStore(s => s.copyAudioScope);
    const selectAudioScope = usePresentationStore(s => s.selectAudioScope);
    const selectedAudioScopeId = usePresentationStore(s => s.selectedAudioScopeId);

    // We only need the ID and types of slides to check for neighbors, not the whole presentation object
    const activePresentationSlides = usePresentationStore(s => s.activePresentation?.slides);
    const settings = usePresenterStore(s => s.settings);

    const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
    const [availableVariants, setAvailableVariants] = useState<{ minus: boolean; plus: boolean } | null>(null);
    const handleCloseContextMenu = useCallback(() => setContextMenu(null), []);
    const [isEditingVolume, setIsEditingVolume] = useState(false);
    const [volumeInputValue, setVolumeInputValue] = useState('');

    const hymnAudioInfo = useMemo(() => parseHymnalAudioFileId(scope.fileId), [scope.fileId]);
    const currentVariant: HymnalAudioVariant | null = hymnAudioInfo
        ? (scope.audioVariant ?? hymnAudioInfo.variant)
        : null;
    const targetVariant: HymnalAudioVariant = currentVariant === 'plus' ? 'minus' : 'plus';

    const handleOpenContextMenu = useCallback((e: React.MouseEvent) => {
        if (readOnly && !hymnAudioInfo) return;
        e.preventDefault();
        e.stopPropagation();
        setContextMenu({ x: e.clientX, y: e.clientY });

        if (hymnAudioInfo && hymnAudioInfo.hymnNumber !== null && IpcService.isElectron()) {
            const api = window.electron?.ipcRenderer?.hymnalAudio;
            if (api?.getAvailableVariants) {
                api.getAvailableVariants(hymnAudioInfo.hymnalId, hymnAudioInfo.hymnNumber)
                    .then(setAvailableVariants)
                    .catch(() => setAvailableVariants(null));
            }
        }
    }, [readOnly, hymnAudioInfo]);

    const handleSwitchVariant = useCallback(() => {
        if (!hymnAudioInfo) return;
        audioService.stopAll(0.15);
        if (onSwitchAudioVariant) {
            onSwitchAudioVariant(targetVariant);
        } else {
            const nextFileId = rewriteHymnalAudioFileIdVariant(scope.fileId, targetVariant);
            const nextFileName = scope.fileName
                ? scope.fileName.replace(/\(\s*[-+]\s*\)/, targetVariant === 'plus' ? '(+)' : '(-)')
                : scope.fileName;
            updateAudioScope(scope.id, {
                fileId: nextFileId,
                fileName: nextFileName,
                audioVariant: targetVariant,
            });
        }
        setContextMenu(null);
    }, [hymnAudioInfo, onSwitchAudioVariant, scope.fileId, scope.fileName, scope.id, targetVariant, updateAudioScope]);

    const canSwitchVariant = Boolean(
        hymnAudioInfo && (availableVariants === null || availableVariants[targetVariant])
    );

    // ─── Data fetch (one-shot to avoid N*table-write subscriptions per audio clip) ──
    const [mediaItem, setMediaItem] = useState<IMediaItem | null>(null);

    useEffect(() => {
        if (!scope.fileId) {
            setMediaItem(null);
            return;
        }
        let cancelled = false;
        (async () => {
            try {
                const byId = await db.mediaPool.get(scope.fileId);
                if (cancelled) return;
                if (byId) {
                    setMediaItem(byId);
                    return;
                }
                const byPath = await db.mediaPool.where('path').equals(scope.fileId).first();
                if (!cancelled) setMediaItem(byPath ?? null);
            } catch {
                // Non-blocking fallback
            }
        })();
        return () => { cancelled = true; };
    }, [scope.fileId]);

    // ─── Metadata Auto-Repair ──────────────────────────────────────────────
    useEffect(() => {
        if (!mediaItem || sessionRepairedIds.has(scope.id)) return;
        const updates = computeAudioScopeRepairUpdates(
            { fileName: scope.fileName, fileId: scope.fileId },
            mediaItem
        );
        if (Object.keys(updates).length > 0) {
            sessionRepairedIds.add(scope.id);
            updateAudioScope(scope.id, updates);
        }
    }, [mediaItem, scope.fileName, scope.fileId, scope.id, updateAudioScope]);

    const displayName = useMemo(() => {
        if (mediaItem?.name && !isTechnicalId(mediaItem.name)) return mediaItem.name;
        if (scope.fileName && !isTechnicalId(scope.fileName)) return scope.fileName;
        return t('untitled_audio', 'Untitled Audio');
    }, [mediaItem?.name, scope.fileName, t]);

    // ─── Positioning ────────────────────────────────────────────────────────
    const left = useMemo(() => visualTimeline[startIdx]?.x || 0, [startIdx, visualTimeline]);
    const width = useMemo(() => {
        const startItem = visualTimeline[startIdx];
        const endItem = visualTimeline[endIdx];
        if (!startItem || !endItem) return 0;
        return (endItem.x + endItem.width) - startItem.x;
    }, [startIdx, endIdx, visualTimeline]);

    // ─── Drag Logic ─────────────────────────────────────────────────────────
    const { dragState, onClipDragDown, onLeftHandleDown, onRightHandleDown } = useAudioScopeDrag({
        scope, visualTimeline, startIdx, endIdx, left, width,
        selectAudioScope, updateAudioScopeBoundary
    });

    // ─── Handlers ───────────────────────────────────────────────────────────
    const adjustFade = useCallback((type: 'in' | 'out', delta: number) => {
        const fadeInDuration = scope.crossfadeSettings?.fadeInDuration ?? 0;
        const fadeOutDuration = scope.crossfadeSettings?.fadeOutDuration ?? 0;
        const current = type === 'in' ? fadeInDuration : fadeOutDuration;
        const newValue = Math.max(0, current + delta);
        updateAudioScope(scope.id, {
            crossfadeSettings: {
                fadeInDuration: type === 'in' ? newValue : fadeInDuration,
                fadeOutDuration: type === 'out' ? newValue : fadeOutDuration,
            }
        });
    }, [scope.id, scope.crossfadeSettings, updateAudioScope]);

    const onFadeInToggle = useCallback((e: React.PointerEvent) => {
        e.stopPropagation();
        const defaultFade = settings.audio?.defaultFadeDuration || 1.0;
        const current = scope.crossfadeSettings?.fadeInDuration ?? 0;
        const fadeOutDuration = scope.crossfadeSettings?.fadeOutDuration ?? 0;
        updateAudioScope(scope.id, { crossfadeSettings: { fadeInDuration: current > 0 ? 0 : defaultFade, fadeOutDuration } });
    }, [scope.id, scope.crossfadeSettings, updateAudioScope, settings.audio?.defaultFadeDuration]);

    const onFadeOutToggle = useCallback((e: React.PointerEvent) => {
        e.stopPropagation();
        const defaultFade = settings.audio?.defaultFadeDuration || 1.0;
        const fadeInDuration = scope.crossfadeSettings?.fadeInDuration ?? 0;
        const current = scope.crossfadeSettings?.fadeOutDuration ?? 0;
        updateAudioScope(scope.id, { crossfadeSettings: { fadeInDuration, fadeOutDuration: current > 0 ? 0 : defaultFade } });
    }, [scope.id, scope.crossfadeSettings, updateAudioScope, settings.audio?.defaultFadeDuration]);

    const onVolumeBadgeDown = useCallback((e: React.PointerEvent) => {
        if (isEditingVolume) return;
        e.preventDefault();
        e.stopPropagation();
        const startX = e.clientX;
        const startGain = scope.volume || 1.0;
        const startDb = parseFloat(gainToDb(startGain)) || -60;
        const onMove = (ev: PointerEvent) => {
            const newDb = Math.max(-60, Math.min(12, startDb + (ev.clientX - startX) * 0.5));
            updateAudioScope(scope.id, { volume: newDb <= -59.5 ? 0 : dbToGain(newDb) });
        };
        const onUp = () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
    }, [scope.id, scope.volume, updateAudioScope, isEditingVolume]);

    const isSelected = selectedAudioScopeId === scope.id;
    const isMissing = !!mediaItem && 'isMissing' in mediaItem && Boolean((mediaItem as { isMissing?: boolean }).isMissing);

    // ─── Render ─────────────────────────────────────────────────────────────
    const nextSlideId = useMemo(() => {
        const nextSlideIdx = endIdx + 1;
        if (nextSlideIdx >= visualTimeline.length) return null;
        return visualTimeline[nextSlideIdx]?.slide?.id ?? null;
    }, [endIdx, visualTimeline]);

    const [nextDbScopeCount, setNextDbScopeCount] = useState<number>(0);

    useEffect(() => {
        if (!nextSlideId) {
            setNextDbScopeCount(0);
            return;
        }
        let cancelled = false;
        db.audioScopes
            .where('startSlideId')
            .equals(nextSlideId)
            .toArray()
            .then((scopes) => {
                if (!cancelled) {
                    setNextDbScopeCount(scopes.filter(scp => scp.presentationId === scope.presentationId).length);
                }
            })
            .catch(() => {});
        return () => { cancelled = true; };
    }, [nextSlideId, scope.presentationId]);

    const hasNextScope = useMemo(() => {
        if ((nextDbScopeCount ?? 0) > 0) return true;
        if (!activePresentationSlides || !nextSlideId) return false;
        return activePresentationSlides.some(s => s.type === 'normal' && (s as ICanvasSlide).audioScopes?.some(scp => scp.startSlideId === nextSlideId));
    }, [nextDbScopeCount, activePresentationSlides, nextSlideId]);

    const contentProps = {
        scope,
        updateAudioScope,
        onFadeInToggle: readOnly ? () => {} : onFadeInToggle,
        onFadeOutToggle: readOnly ? () => {} : onFadeOutToggle,
        onLeftHandleDown: readOnly ? () => {} : onLeftHandleDown,
        onRightHandleDown: readOnly ? () => {} : onRightHandleDown,
        t,
        isEditingVolume,
        volumeInputValue,
        onVolumeBadgeDown,
        setVolumeInputValue,
        setIsEditingVolume,
        hasNextScope,
        displayName,
        isMissing,
        hymnAudioVariant: currentVariant,
    };

    return (
        <>
            <div
                className={cn("absolute top-0 h-[72px] flex items-center group/scope", dragState && "z-0")}
                style={{ left, width }}
                onContextMenu={handleOpenContextMenu}
            >
                <div
                    className={cn(
                        "relative w-full h-full rounded-xl border-2 flex flex-col justify-end p-2 overflow-hidden transition-opacity touch-none select-none",
                        readOnly ? "cursor-default" : "cursor-grab active:cursor-grabbing",
                        dragState ? "border-dashed border-purple-500/30 bg-purple-500/5" : "bg-purple-500/10 group-hover/scope:bg-purple-500/15 group-hover/scope:border-purple-500/30",
                        !dragState && (isSelected ? "border-amber-500/80 bg-purple-500/20 shadow-[0_0_15px_rgba(245,158,11,0.2)]" : "border-purple-500/20"),
                        isMissing && "border-red-500/50 bg-red-950/40"
                    )}
                    onPointerDown={readOnly ? undefined : onClipDragDown}
                >
                    <div className={cn("w-full h-full transition-opacity duration-200", dragState && "opacity-0")}>
                        <AudioScopeBlockContent {...contentProps} />
                    </div>
                </div>
            </div>

            {dragState && (
                <div
                    className="absolute top-0 h-[72px] flex items-center shadow-2xl z-50 pointer-events-none"
                    style={{
                        left: dragState.type === 'right' ? dragState.initialLeft : dragState.initialLeft + dragState.dx,
                        width: dragState.type === 'clip' ? dragState.initialWidth : (dragState.type === 'left' ? Math.max(30, dragState.initialWidth - dragState.dx) : Math.max(30, dragState.initialWidth + dragState.dx))
                    }}
                >
                    <div className={cn(
                        "relative w-full h-full rounded-xl border-2 flex flex-col justify-end p-2 overflow-hidden shadow-[0_0_20px_rgba(168,85,247,0.3)] opacity-90",
                        isMissing ? "bg-red-900/80 border-red-400" : "bg-purple-900/80 border-purple-400"
                    )}>
                        <AudioScopeBlockContent {...contentProps} />
                    </div>
                </div>
            )}

            {contextMenu && (!readOnly || canSwitchVariant) && (
                <ContextMenu x={contextMenu.x} y={contextMenu.y} onClose={handleCloseContextMenu}>
                    {canSwitchVariant && (
                        <>
                            <ContextMenuItem
                                icon={targetVariant === 'plus' ? <Mic className="w-4 h-4" /> : <Music className="w-4 h-4" />}
                                label={
                                    targetVariant === 'plus'
                                        ? t('switch_to_plus_audio', 'Переключить на плюсовку')
                                        : t('switch_to_minus_audio', 'Переключить на минусовку')
                                }
                                onClick={handleSwitchVariant}
                            />
                            {!readOnly && <div className="h-px bg-white/5 my-1" />}
                        </>
                    )}
                    {!readOnly && (
                        <>
                            <ContextMenuItem icon={<Layers className="w-4 h-4" />} label={t('duplicate')} onClick={() => { duplicateAudioScope(scope.id); setContextMenu(null); }} />
                            <ContextMenuItem icon={<Copy className="w-4 h-4" />} label={t('copy')} onClick={() => { copyAudioScope(scope.id); setContextMenu(null); }} />
                            <div className="h-px bg-white/5 my-1" />
                            <ContextMenuItem icon={<Trash2 className="w-4 h-4" />} label={t('delete_audio_clip')} onClick={() => { removeAudioScope(scope.id); setContextMenu(null); }} danger />
                            <div className="h-px bg-white/5 my-1" />
                            <ContextMenuItem icon={<ArrowRightLeft className="w-4 h-4" />} label={t('fade_in_plus_1s')} onClick={() => adjustFade('in', 1)} />
                            <ContextMenuItem icon={<ArrowRightLeft className="w-4 h-4 rotate-180" />} label={t('fade_in_minus_1s')} onClick={() => adjustFade('in', -1)} />
                            <div className="h-px bg-white/5 my-1" />
                            <ContextMenuItem icon={<ArrowRightLeft className="w-4 h-4" />} label={t('fade_out_plus_1s')} onClick={() => adjustFade('out', 1)} />
                        </>
                    )}
                </ContextMenu>
            )}
        </>
    );
};

export default React.memo(AudioScopeBlock);
