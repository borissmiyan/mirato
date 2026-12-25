import React from 'react';
import { TFunction } from 'i18next';
import { ChevronRight, ChevronDown as ChevronDownIcon, RotateCcw } from 'lucide-react';
import { CustomHymnStackIcon } from '@/shared/ui';
import { ISlide, ICanvasSlide, INestedSlide, IPresentationFile } from '@/core/types';

export interface SlideTileOverlaysProps {
    slide: ISlide;
    isMaster: boolean;
    isNestedActive: boolean;
    isLive: boolean;
    isHymnMaster: boolean;
    nestedPres: IPresentationFile | null | undefined;
    masterHymnalName: string | undefined;
    previewSlideId: string | null;
    presentationsMap: Map<string, IPresentationFile>;
    onToggleExpansion: (id: string) => void;
    onSyncNested: (id: string) => void;
    t: TFunction;
}

export const SlideTileOverlays: React.FC<SlideTileOverlaysProps> = React.memo(({
    slide,
    isMaster,
    isNestedActive,
    isLive,
    isHymnMaster,
    nestedPres,
    masterHymnalName,
    previewSlideId,
    presentationsMap,
    onToggleExpansion,
    onSyncNested,
    t,
}) => {
    const renderMasterBadge = () => {
        if (!isMaster) return null;

        if (isHymnMaster) {
            const orderNum = nestedPres?.metadata?.hymnOrder;
            const parsedNum = orderNum !== undefined && orderNum !== null
                ? String(orderNum)
                : nestedPres?.name?.match(/^\s*#?(\d+)/)?.[1];
            const hymnBadgeLabel = parsedNum && masterHymnalName
                ? `#${parsedNum} — ${masterHymnalName}`
                : parsedNum
                    ? `#${parsedNum}`
                    : (masterHymnalName || nestedPres?.name || t('hymn', 'Гимн'));

            return (
                <div
                    title={hymnBadgeLabel}
                    className="absolute bottom-1 left-1 right-1 px-1.5 py-0.5 rounded-[5px] bg-amber-950 border border-amber-500/40 text-[7px] font-bold text-amber-300 tracking-tight z-20 flex items-center gap-1 min-w-0 pointer-events-none"
                >
                    <CustomHymnStackIcon className="w-2.5 h-2.5 shrink-0 text-amber-400" />
                    <span className="truncate leading-tight">{hymnBadgeLabel}</span>
                </div>
            );
        }

        const nestedLabel = nestedPres?.name
            || (slide.type === 'normal' ? String((slide as ICanvasSlide).content?.variables?.title || '') : '')
            || t('nested', 'Nested');

        return (
            <div
                title={nestedLabel}
                className="absolute bottom-1 left-1 right-1 px-1.5 py-0.5 rounded-[5px] bg-orange-950 border border-orange-500/40 text-[7px] font-bold text-orange-300 tracking-tight z-20 flex items-center min-w-0 pointer-events-none"
            >
                <span className="truncate leading-tight">{nestedLabel}</span>
            </div>
        );
    };

    const renderSyncBadge = () => {
        const canvasSlide = slide.type === 'normal' ? (slide as ICanvasSlide) : null;
        const nestedSlide = slide.type === 'nested' ? (slide as INestedSlide) : null;
        const linkedId = nestedSlide?.presentationId || canvasSlide?.linkedPresentationId;
        const lastSynced = canvasSlide?.lastSyncedAt;

        if (!isMaster || !linkedId || !lastSynced) return null;
        const libraryOriginal = presentationsMap.get(linkedId);
        if (!libraryOriginal) return null;

        const isOutOfSync = libraryOriginal.updatedAt && lastSynced && new Date(libraryOriginal.updatedAt) > new Date(lastSynced);
        if (!isOutOfSync) return null;

        return (
            <button
                type="button"
                onClick={(e) => {
                    e.stopPropagation();
                    onSyncNested(slide.id);
                }}
                className="absolute bottom-1 right-1 px-2 py-0.5 rounded-[5px] bg-blue-500 hover:bg-blue-400 border border-blue-400/50 text-[7px] font-black text-white uppercase tracking-wider z-30 shadow-lg shadow-blue-500/20 animate-in fade-in zoom-in-50 duration-300 flex items-center gap-1 cursor-pointer apple-press"
                title={t('sync_library_update', 'Sync Library Update')}
            >
                <RotateCcw className="w-2.5 h-2.5" />
                {t('sync', 'Sync')}
            </button>
        );
    };

    return (
        <>
            {/* Unified top overlay row: zero overlap between slide number, LIVE/progress status, and collapse button */}
            <div className="absolute top-1 left-1 right-1 z-40 flex items-center justify-between gap-1 pointer-events-none">
                <div className="flex items-center gap-1 min-w-0">
                    <div className="px-1.5 py-0.5 rounded-[5px] bg-stone-950 border border-white/10 text-[8px] font-black text-stone-400 tabular-nums shrink-0 leading-none">
                        {slide.order + 1}
                    </div>

                    {isNestedActive && nestedPres ? (
                        isLive ? (
                            <div className="px-1.5 py-0.5 rounded-[5px] bg-red-950 border border-red-500/45 text-[7px] font-black text-red-200 tabular-nums flex items-center gap-1 shrink-0 leading-none">
                                <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse shrink-0" />
                                <span>{Math.max(1, nestedPres.slides.findIndex(s => s.id === previewSlideId) + 1)}/{nestedPres.slides.length}</span>
                            </div>
                        ) : (
                            <div className="px-1.5 py-0.5 rounded-[5px] bg-accent text-[7px] font-black text-stone-950 tabular-nums shrink-0 leading-none">
                                {Math.max(1, nestedPres.slides.findIndex(s => s.id === previewSlideId) + 1)}/{nestedPres.slides.length}
                            </div>
                        )
                    ) : (
                        isLive && isMaster && (
                            <div className="px-1.5 py-0.5 rounded-[5px] bg-red-950 border border-red-500/45 text-[7px] font-black text-red-300 uppercase tracking-wider flex items-center gap-1 shrink-0 leading-none">
                                <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse shrink-0" />
                                <span>LIVE</span>
                            </div>
                        )
                    )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                    {isLive && !isMaster && (
                        <div className="px-1.5 py-0.5 rounded-[5px] bg-red-950 border border-red-500/45 text-[7px] font-black text-red-300 uppercase tracking-wider leading-none">
                            LIVE
                        </div>
                    )}
                    {isMaster && (
                        <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onMouseDown={(e) => e.stopPropagation()}
                            onDoubleClick={(e) => e.stopPropagation()}
                            onClick={(e) => {
                                e.stopPropagation();
                                onToggleExpansion(slide.id);
                            }}
                            className="pointer-events-auto relative z-50 w-5 h-5 flex items-center justify-center bg-stone-950/90 hover:bg-amber-500/25 text-stone-300 hover:text-amber-300 rounded-[5px] transition-colors border border-white/15 cursor-pointer apple-press"
                            aria-label={slide.isExpanded ? "Collapse" : "Expand"}
                        >
                            {slide.isExpanded ? <ChevronDownIcon className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                        </button>
                    )}
                </div>
            </div>

            {renderMasterBadge()}
            {renderSyncBadge()}
        </>
    );
});

SlideTileOverlays.displayName = 'SlideTileOverlays';
