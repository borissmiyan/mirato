import React from 'react';
import { Skeleton } from '@/shared/ui';

const TITLE_WIDTHS = ['w-3/4', 'w-2/3', 'w-4/5', 'w-3/5', 'w-5/6', 'w-1/2', 'w-3/4', 'w-2/3'];
const LIST_SKELETON_COUNT = 24;
const TRAY_SKELETON_COUNT = 10;

/**
 * 1:1 skeleton placeholders for the Onboarding Hymnal Preview list.
 * Matches `renderHymnRow` exactly: `h-12 px-3 rounded-xl`, `w-[56px] h-7` number pill + single title line.
 * Renders 24 rows so the column is always filled 100% top-to-bottom on any display height.
 */
export const HymnalListSkeleton: React.FC = React.memo(() => (
    <div className="p-2 flex-1 flex flex-col gap-2 overflow-hidden min-w-0" aria-busy="true">
        {Array.from({ length: LIST_SKELETON_COUNT }, (_, idx) => (
            <div
                key={idx}
                className="w-full h-12 px-3 rounded-xl bg-[var(--surface-card)] flex items-center gap-3 shrink-0"
            >
                <Skeleton shimmer rounded="md" className="w-[56px] h-7 shrink-0 bg-[var(--surface-well)]" />
                <Skeleton
                    shimmer
                    rounded="sm"
                    className={`h-3.5 ${TITLE_WIDTHS[idx % TITLE_WIDTHS.length]} bg-[var(--surface-card-hover)]`}
                />
            </div>
        ))}
    </div>
));

HymnalListSkeleton.displayName = 'HymnalListSkeleton';

interface HymnalStageSkeletonProps {
    width: number;
    height: number;
}

/**
 * Pure 16:9 stage skeleton matching the exact fitted slide dimensions (no spinner, no invented pseudo-elements).
 */
export const HymnalStageSkeleton: React.FC<HymnalStageSkeletonProps> = React.memo(({ width, height }) => (
    <Skeleton
        shimmer
        rounded="lg"
        className="shrink-0 bg-[var(--surface-card)] shadow-[0_24px_70px_rgba(0,0,0,0.75)]"
        style={{ width, height }}
        aria-busy="true"
    />
));

HymnalStageSkeleton.displayName = 'HymnalStageSkeleton';

/**
 * Exact 16:9 mini-slide tray skeleton matching `w-32 aspect-video rounded-[10px]` SlideTile proportions.
 */
export const HymnalTraySkeleton: React.FC = React.memo(() => (
    <div
        className="h-[112px] shrink-0 bg-[var(--surface-panel)] flex items-center px-6 gap-3 overflow-hidden"
        aria-busy="true"
    >
        {Array.from({ length: TRAY_SKELETON_COUNT }, (_, idx) => (
            <Skeleton
                key={idx}
                shimmer
                className="w-32 aspect-video rounded-[10px] shrink-0 bg-[var(--surface-card)]"
            />
        ))}
    </div>
));

HymnalTraySkeleton.displayName = 'HymnalTraySkeleton';
