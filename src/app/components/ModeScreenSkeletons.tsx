import React, { useEffect, useState } from 'react';
import { Skeleton } from '@/shared/ui';
import { cn } from '@/core/utils/cn';

const BOOK_WIDTHS = ['w-3/5', 'w-2/3', 'w-1/2', 'w-3/4', 'w-4/5', 'w-3/5', 'w-2/3', 'w-1/2'];
const HYMN_WIDTHS = ['w-3/4', 'w-2/3', 'w-4/5', 'w-3/5', 'w-5/6', 'w-1/2', 'w-3/4', 'w-2/3'];
const VERSE_LINE_WIDTHS = ['w-11/12', 'w-4/5', 'w-5/6', 'w-3/4', 'w-full', 'w-2/3'];

/**
 * Dev/QA helper matching OnboardingPreviewStage (`?skeleton=1` in search or hash query).
 * Allows inspecting all 3 mode skeletons live on localhost.
 */
export function isForceSkeletonMode(): boolean {
    if (typeof window === 'undefined') return false;
    if (new URLSearchParams(window.location.search).get('skeleton') === '1') return true;
    const hashQueryIdx = window.location.hash.indexOf('?');
    if (hashQueryIdx !== -1) {
        return new URLSearchParams(window.location.hash.slice(hashQueryIdx + 1)).get('skeleton') === '1';
    }
    return false;
}

interface SkeletonOverlayProps {
    show: boolean;
    className?: string;
    children: React.ReactNode;
}

/**
 * Smooth 300ms opacity crossfade overlay matching OnboardingPreviewStage.
 * Unmounts skeleton DOM nodes 300ms after hiding so idle DOM count stays at 0 overhead.
 */
export const SkeletonOverlay: React.FC<SkeletonOverlayProps> = React.memo(({ show, className, children }) => {
    const [mounted, setMounted] = useState(show);

    useEffect(() => {
        if (show) {
            setMounted(true);
            return;
        }
        const timer = setTimeout(() => setMounted(false), 300);
        return () => clearTimeout(timer);
    }, [show]);

    if (!mounted) return null;

    return (
        <div
            aria-hidden={!show}
            aria-busy={show}
            className={cn(
                'absolute inset-0 z-20 transition-opacity duration-300 ease-out',
                show ? 'opacity-100' : 'opacity-0 pointer-events-none',
                className
            )}
        >
            {children}
        </div>
    );
});
SkeletonOverlay.displayName = 'SkeletonOverlay';

// ─── Mode 1: Scripture (Библия) Skeletons ────────────────────────────────────

/** 1:1 skeleton for BookList in Column 1 (top half). */
export const BookListSkeleton: React.FC = React.memo(() => (
    <div className="px-2 py-2 flex-1 flex flex-col gap-1.5 overflow-hidden bg-stone-900 min-w-0" aria-busy="true">
        <Skeleton shimmer rounded="sm" className="h-3 w-20 mx-2 my-2 bg-[var(--surface-well)]" />
        {Array.from({ length: 14 }, (_, idx) => (
            <div key={idx} className="h-9 px-3 rounded-xl bg-[var(--surface-card)] flex items-center gap-2.5 shrink-0">
                <Skeleton shimmer rounded="sm" className="w-3.5 h-3.5 shrink-0 bg-[var(--surface-well)]" />
                <Skeleton
                    shimmer
                    rounded="sm"
                    className={`h-3 ${BOOK_WIDTHS[idx % BOOK_WIDTHS.length]} bg-[var(--surface-card-hover)]`}
                />
            </div>
        ))}
    </div>
));
BookListSkeleton.displayName = 'BookListSkeleton';

/** 1:1 skeleton for ChapterGrid in Column 1 (bottom half). */
export const ChapterGridSkeleton: React.FC = React.memo(() => (
    <div className="flex-1 flex flex-col px-4 py-3 gap-3 overflow-hidden bg-stone-950/20 min-w-0" aria-busy="true">
        <div className="flex items-center justify-between">
            <Skeleton shimmer rounded="sm" className="h-3 w-16 bg-[var(--surface-well)]" />
            <Skeleton shimmer rounded="lg" className="h-4 w-7 bg-[var(--surface-well)]" />
        </div>
        <div className="grid grid-cols-5 gap-2">
            {Array.from({ length: 25 }, (_, idx) => (
                <Skeleton
                    key={idx}
                    shimmer
                    rounded="lg"
                    className="aspect-square bg-[var(--surface-card)]"
                />
            ))}
        </div>
    </div>
));
ChapterGridSkeleton.displayName = 'ChapterGridSkeleton';

/** 1:1 skeleton for VerseList in Column 2. */
export const VerseListSkeleton: React.FC = React.memo(() => (
    <div className="p-3 flex-1 flex flex-col gap-2.5 overflow-hidden bg-stone-900 min-w-0" aria-busy="true">
        {Array.from({ length: 12 }, (_, idx) => (
            <div
                key={idx}
                className="p-3 rounded-xl bg-[var(--surface-card)] flex items-start gap-3 shrink-0"
            >
                <Skeleton shimmer rounded="md" className="w-7 h-6 shrink-0 bg-[var(--surface-well)]" />
                <div className="flex-1 flex flex-col gap-2 pt-0.5">
                    <Skeleton
                        shimmer
                        rounded="sm"
                        className={`h-3.5 ${VERSE_LINE_WIDTHS[idx % VERSE_LINE_WIDTHS.length]} bg-[var(--surface-card-hover)]`}
                    />
                    <Skeleton
                        shimmer
                        rounded="sm"
                        className={`h-3.5 ${VERSE_LINE_WIDTHS[(idx + 2) % VERSE_LINE_WIDTHS.length]} bg-[var(--surface-well)]`}
                    />
                    {idx % 3 === 0 && (
                        <Skeleton shimmer rounded="sm" className="h-3.5 w-1/2 bg-[var(--surface-well)]" />
                    )}
                </div>
            </div>
        ))}
    </div>
));
VerseListSkeleton.displayName = 'VerseListSkeleton';

// ─── Mode 2: Presentation (Презентации) Skeletons ────────────────────────────

/** 1:1 skeleton for GraceLib PresentationLibrary grid in Column 2. */
export const GraceLibLibrarySkeleton: React.FC = React.memo(() => (
    <div className="p-3 flex-1 flex flex-col gap-4 overflow-hidden bg-stone-900 min-w-0" aria-busy="true">
        <div className="flex flex-col gap-2">
            <Skeleton shimmer rounded="sm" className="h-3 w-20 bg-[var(--surface-well)]" />
            <div className="grid grid-cols-1 @[280px]:grid-cols-2 gap-3">
                {Array.from({ length: 8 }, (_, idx) => (
                    <Skeleton
                        key={idx}
                        shimmer
                        rounded="xl"
                        className="aspect-video w-full bg-[var(--surface-card)]"
                    />
                ))}
            </div>
        </div>
    </div>
));
GraceLibLibrarySkeleton.displayName = 'GraceLibLibrarySkeleton';

// ─── Mode 3: Hymns (Гимны) Skeletons ─────────────────────────────────────────

/**
 * 1:1 skeleton for HymnsBrowser list in Column 1.
 * Matches Onboarding `HymnalListSkeleton` & `HymnListItem` (`h-12 px-3 rounded-xl`, `w-[56px] h-7` pill + title).
 */
export const HymnsBrowserListSkeleton: React.FC = React.memo(() => (
    <div className="px-3 py-3 flex-1 flex flex-col gap-1.5 overflow-hidden bg-stone-900 min-w-0" aria-busy="true">
        {Array.from({ length: 24 }, (_, idx) => (
            <div
                key={idx}
                className="w-full h-12 px-3 rounded-xl bg-[var(--surface-card)] flex items-center gap-3 shrink-0"
            >
                <Skeleton shimmer rounded="md" className="w-[56px] h-7 shrink-0 bg-[var(--surface-well)]" />
                <Skeleton
                    shimmer
                    rounded="sm"
                    className={`h-3.5 ${HYMN_WIDTHS[idx % HYMN_WIDTHS.length]} bg-[var(--surface-card-hover)]`}
                />
            </div>
        ))}
    </div>
));
HymnsBrowserListSkeleton.displayName = 'HymnsBrowserListSkeleton';

// ─── Shared Stage & Timeline Skeletons (Used Across All 3 Modes) ─────────────

/**
 * Pure 16:9 stage skeleton matching Onboarding `HymnalStageSkeleton` (borderless warm tonal shimmer).
 */
export const StageSlideSkeleton: React.FC = React.memo(() => (
    <Skeleton
        shimmer
        rounded="lg"
        className="w-full h-full bg-[var(--surface-card)]"
        aria-busy="true"
    />
));
StageSlideSkeleton.displayName = 'StageSlideSkeleton';

/**
 * Exact 16:9 mini-slide timeline skeleton matching Onboarding `HymnalTraySkeleton` & `SlideTile` (`w-32 aspect-video rounded-[10px]`).
 */
export const TimelineTrackSkeleton: React.FC<{ expanded?: boolean }> = React.memo(({ expanded = false }) => (
    <div className="flex-1 flex flex-col h-full bg-stone-900/95 overflow-hidden min-w-0" aria-busy="true">
        <div className="flex items-center px-4 gap-3 h-[104px] shrink-0 overflow-hidden">
            {Array.from({ length: 12 }, (_, idx) => (
                <Skeleton
                    key={idx}
                    shimmer
                    className="w-32 aspect-video rounded-[10px] shrink-0 bg-[var(--surface-card)]"
                />
            ))}
        </div>
        {expanded && (
            <div className="px-4 py-2 flex items-center gap-3 overflow-hidden">
                <Skeleton shimmer rounded="lg" className="h-10 w-64 shrink-0 bg-[var(--surface-card)]" />
                <Skeleton shimmer rounded="lg" className="h-10 w-44 shrink-0 bg-[var(--surface-well)]" />
            </div>
        )}
    </div>
));
TimelineTrackSkeleton.displayName = 'TimelineTrackSkeleton';
