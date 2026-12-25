import React from 'react';
import {
    CustomHymnStackIcon,
    CustomVinylMinusIcon,
    CustomVinylPlusIcon,
    Tooltip,
    VirtualList,
} from '@/shared/ui';
import {
    HymnalListSkeleton,
    HymnalStageSkeleton,
    HymnalTraySkeleton,
} from './HymnalPreviewSkeleton';
import { cn } from '@/core/utils/cn';
import { HymnSlideRenderer } from '@/features/presenter/components/display/HymnSlideRenderer';
import { getHymnalAudioTrackCounts } from '@/features/hymns/services/hymnalAudioCatalog';
import type { IHymnSlide, IPresentationFile } from '@/core/types';
import type { IHymnTheme } from '@/core/types/hymn';
import type { RemoteHymnalCatalogEntry, RemoteHymnalPreviewItem } from '@/features/hymns/services/hymnalRemoteCatalog';

interface OnboardingHymnalPreviewPaneProps {
    hymnal: RemoteHymnalCatalogEntry;
    isRu: boolean;
    hymns: RemoteHymnalPreviewItem[];
    activeHymn: RemoteHymnalPreviewItem | null;
    virtualPresentation: IPresentationFile | null;
    previewHymnSlides: IHymnSlide[];
    currentHymnSlide: IHymnSlide | null;
    activeSlideIdx: number;
    setActiveSlideIdx: (idx: number) => void;
    showSkeleton: boolean;
    w: number;
    h: number;
    hymnContainerRef: React.RefObject<HTMLDivElement | null>;
    trayRef: React.RefObject<HTMLDivElement | null>;
    getHymnKey: (item: RemoteHymnalPreviewItem, idx: number) => string;
    renderHymnRow: (item: RemoteHymnalPreviewItem, idx: number) => React.ReactNode;
    themeOverride: IHymnTheme;
}

export const OnboardingHymnalPreviewPane: React.FC<OnboardingHymnalPreviewPaneProps> = React.memo(({
    hymnal,
    isRu,
    hymns,
    activeHymn,
    virtualPresentation,
    previewHymnSlides,
    currentHymnSlide,
    activeSlideIdx,
    setActiveSlideIdx,
    showSkeleton,
    w,
    h,
    hymnContainerRef,
    trayRef,
    getHymnKey,
    renderHymnRow,
    themeOverride,
}) => {
    const { minusCount, plusCount } = getHymnalAudioTrackCounts(hymnal.id, hymnal.audioPacks);

    return (
        <div className="hidden md:flex flex-1 h-full bg-[var(--background)] flex-col overflow-hidden min-w-0">
            {/* Top Header */}
            <div className="px-6 py-4 bg-[var(--surface-panel)] flex items-center justify-between gap-4 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                    <span className="p-2 rounded-md bg-[var(--surface-card-hover)] text-xs font-bold uppercase leading-none text-stone-300 shrink-0">
                        {hymnal.language.toUpperCase()}
                    </span>
                    {activeHymn && (
                        <span className="inline-flex items-center gap-1.5 p-2 rounded-md bg-[var(--surface-card-hover)] text-xs font-bold leading-none text-stone-100 tabular-nums shrink-0">
                            <CustomHymnStackIcon className="w-3.5 h-3.5 text-accent shrink-0" />
                            <span>{activeHymn.n}</span>
                        </span>
                    )}
                    <h3 className="text-base font-bold text-white truncate">
                        {activeHymn ? activeHymn.t : hymnal.name}
                    </h3>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <span className="inline-flex items-center gap-1.5 p-2 rounded-md bg-[var(--surface-card-hover)] text-xs font-semibold leading-none text-stone-300 tabular-nums">
                        <CustomHymnStackIcon className="w-3.5 h-3.5 text-stone-400" />
                        {hymnal.hymnCount}
                    </span>
                    {minusCount > 0 && (
                        <Tooltip
                            content={isRu ? `Минусовки: ${minusCount} (доступны в Настройках)` : `Instrumental tracks: ${minusCount} (available in Settings)`}
                            position="bottom"
                        >
                            <span className="inline-flex items-center gap-1.5 p-2 rounded-md bg-[var(--surface-card-hover)] text-xs font-semibold leading-none text-stone-200 tabular-nums">
                                <CustomVinylMinusIcon className="w-3.5 h-3.5 text-accent" />
                                {minusCount}
                            </span>
                        </Tooltip>
                    )}
                    {plusCount > 0 && (
                        <Tooltip
                            content={isRu ? `Плюсовки: ${plusCount} (доступны в Настройках)` : `Vocal tracks: ${plusCount} (available in Settings)`}
                            position="bottom"
                        >
                            <span className="inline-flex items-center gap-1.5 p-2 rounded-md bg-[var(--surface-card-hover)] text-xs font-semibold leading-none text-stone-200 tabular-nums">
                                <CustomVinylPlusIcon className="w-3.5 h-3.5 text-accent" />
                                {plusCount}
                            </span>
                        </Tooltip>
                    )}
                </div>
            </div>

            {/* Split Body: Left real Hymn List + Right real HymnSlideRenderer & 16:9 Slide Tray */}
            <div className="flex-1 flex min-h-0 overflow-hidden min-w-0">
                <div className="relative w-[270px] xl:w-[300px] shrink-0 bg-[var(--surface-well)] flex flex-col min-h-0">
                    <div
                        className={cn(
                            'flex-1 flex flex-col min-h-0 transition-opacity duration-300 ease-out',
                            showSkeleton ? 'opacity-0 pointer-events-none' : 'opacity-100'
                        )}
                    >
                        <VirtualList
                            items={hymns}
                            getItemKey={getHymnKey}
                            renderItem={renderHymnRow}
                            itemHeight={56}
                            gap={8}
                            overscan={14}
                            resetKey={hymnal.id}
                            className="p-2 flex-1"
                            emptyState={
                                showSkeleton ? null : (
                                    <div className="py-12 text-center text-xs text-stone-500">
                                        {isRu ? 'Предпросмотр недоступен без сети' : 'Preview unavailable offline'}
                                    </div>
                                )
                            }
                        />
                    </div>
                    <div
                        aria-hidden={!showSkeleton}
                        className={cn(
                            'absolute inset-0 flex flex-col bg-[var(--surface-well)] transition-opacity duration-300 ease-out',
                            showSkeleton ? 'opacity-100' : 'opacity-0 pointer-events-none'
                        )}
                    >
                        <HymnalListSkeleton />
                    </div>
                </div>

                {/* Right Stage + Real 16:9 Mini-Slide Tray */}
                <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[var(--background)]">
                    <div
                        ref={hymnContainerRef}
                        className="flex-1 flex items-center justify-center relative overflow-hidden p-5 min-h-0 min-w-0"
                    >
                        {virtualPresentation && currentHymnSlide ? (
                            <div
                                className={cn(
                                    'relative shadow-[0_24px_70px_rgba(0,0,0,0.75)] rounded-xl overflow-hidden shrink-0 transition-[opacity,transform] duration-300 ease-out',
                                    showSkeleton ? 'opacity-0 scale-[0.985]' : 'opacity-100 scale-100'
                                )}
                                style={{ width: w, height: h }}
                            >
                                <HymnSlideRenderer
                                    slide={currentHymnSlide}
                                    scale={w / 1920}
                                    sourcePresentation={virtualPresentation}
                                    themeOverride={themeOverride}
                                />
                            </div>
                        ) : !showSkeleton ? (
                            <div className="flex items-center gap-2 text-xs text-stone-500">
                                <span>{isRu ? 'Выберите гимн из списка' : 'Select a hymn'}</span>
                            </div>
                        ) : null}

                        <div
                            aria-hidden={!showSkeleton}
                            className={cn(
                                'absolute inset-0 flex items-center justify-center p-5 transition-[opacity,transform] duration-300 ease-out',
                                showSkeleton ? 'opacity-100 scale-100' : 'opacity-0 scale-[0.99] pointer-events-none'
                            )}
                        >
                            <HymnalStageSkeleton width={w} height={h} />
                        </div>
                    </div>

                    {(showSkeleton || (previewHymnSlides.length > 0 && virtualPresentation)) && (
                        <div className="relative h-[112px] shrink-0 bg-[var(--surface-panel)]">
                            {previewHymnSlides.length > 0 && virtualPresentation && (
                                <div
                                    ref={trayRef}
                                    className={cn(
                                        'h-full flex items-center px-6 gap-3 overflow-x-auto no-scrollbar transition-opacity duration-300 ease-out',
                                        showSkeleton ? 'opacity-0 pointer-events-none' : 'opacity-100'
                                    )}
                                >
                                    {previewHymnSlides.map((miniSlide, index) => {
                                        const isCurrent = activeSlideIdx === index;
                                        return (
                                            <button
                                                key={miniSlide.id}
                                                type="button"
                                                data-tray-slide-index={index}
                                                onClick={() => setActiveSlideIdx(index)}
                                                className={cn(
                                                    'relative w-32 aspect-video rounded-[10px] overflow-hidden shrink-0 transition-all duration-200 cursor-pointer bg-stone-900',
                                                    isCurrent
                                                        ? 'ring-2 ring-accent scale-105 z-10 shadow-lg shadow-black/60 opacity-100'
                                                        : 'opacity-70 hover:opacity-100'
                                                )}
                                            >
                                                <div className="absolute inset-0 pointer-events-none overflow-hidden">
                                                    <HymnSlideRenderer
                                                        slide={miniSlide}
                                                        scale={128 / 1920}
                                                        sourcePresentation={virtualPresentation}
                                                        themeOverride={themeOverride}
                                                    />
                                                </div>
                                                <div
                                                    className={cn(
                                                        'absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold z-10 tabular-nums leading-none',
                                                        isCurrent
                                                            ? 'bg-accent text-accent-foreground'
                                                            : 'bg-black/75 text-stone-200'
                                                    )}
                                                >
                                                    {index + 1}
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                            <div
                                aria-hidden={!showSkeleton}
                                className={cn(
                                    'absolute inset-0 transition-opacity duration-300 ease-out',
                                    showSkeleton ? 'opacity-100' : 'opacity-0 pointer-events-none'
                                )}
                            >
                                <HymnalTraySkeleton />
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
});

OnboardingHymnalPreviewPane.displayName = 'OnboardingHymnalPreviewPane';
