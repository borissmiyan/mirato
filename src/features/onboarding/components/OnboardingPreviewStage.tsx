import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import { CustomHymnStackIcon } from '@/shared/ui';
import { OnboardingHymnalPreviewPane } from './OnboardingHymnalPreviewPane';
import { OnboardingBiblePreviewPane } from './OnboardingBiblePreviewPane';
import { cn } from '@/core/utils/cn';
import { useContainFit } from '@/core/hooks/useContainFit';
import type { IHymnSlide } from '@/core/types';
import type {
    RemoteBibleCatalogEntry,
    RemoteHymnalCatalogEntry,
    RemoteHymnalPreview,
    RemoteHymnalPreviewItem,
} from '@/features/hymns/services/hymnalRemoteCatalog';
import { EMERALD_HYMN_THEME, buildVirtualHymnPresentation } from './onboardingPreviewPresets';

const previewCache = new Map<string, RemoteHymnalPreview>();

interface OnboardingPreviewStageProps {
    bible?: RemoteBibleCatalogEntry | null;
    hymnal?: RemoteHymnalCatalogEntry | null;
}

/**
 * Right 2/3 live preview stage for the Onboarding Wizard using the ACTUAL Mirato components:
 * - Bible step: real `<VerseDisplay />` rendering Isaiah 53:5 in a scaled 1920x1080 projector stage.
 * - Hymnal step: real `<HymnSlideRenderer />` with the built-in Emerald Peace green theme,
 *   real 16:9 miniature slide tray, and full virtualized hymn list matching HymnPickerModal.
 */
export const OnboardingPreviewStage: React.FC<OnboardingPreviewStageProps> = React.memo(({ bible, hymnal }) => {
    const { i18n } = useTranslation();
    const isRu = (i18n.language || 'ru').toLowerCase().startsWith('ru');

    const forceSkeleton = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('skeleton') === '1';
    const [previewData, setPreviewData] = useState<RemoteHymnalPreview | null>(null);
    const [loadingPreview, setLoadingPreview] = useState(false);
    const showSkeleton = forceSkeleton || loadingPreview;
    const [activeHymnNum, setActiveHymnNum] = useState<number | null>(null);
    const [activeSlideIdx, setActiveSlideIdx] = useState(0);

    const { width: bibleW, height: bibleH, containerRef: bibleContainerRef } = useContainFit(16 / 9, 40);
    const { width: hymnW, height: hymnH, containerRef: hymnContainerRef } = useContainFit(16 / 9, 28);
    const trayRef = useRef<HTMLDivElement>(null);

    // Load full hymnal preview JSON when focused hymnal changes
    useEffect(() => {
        if (!hymnal) {
            setPreviewData(null);
            setActiveHymnNum(null);
            setActiveSlideIdx(0);
            return;
        }
        const url = hymnal.previewUrl
            || `https://raw.githubusercontent.com/borissmiyan/mirato-hymnals/main/previews/${hymnal.id}.json`;

        const cached = previewCache.get(hymnal.id);
        if (cached) {
            setPreviewData(cached);
            setActiveHymnNum(cached.hymns[0]?.n ?? null);
            setActiveSlideIdx(0);
            setLoadingPreview(false);
            return;
        }

        const controller = new AbortController();
        setLoadingPreview(true);
        setPreviewData(null);
        setActiveHymnNum(null);
        setActiveSlideIdx(0);

        fetch(url, { signal: controller.signal })
            .then((res) => (res.ok ? res.json() : null))
            .then((data: RemoteHymnalPreview | null) => {
                if (controller.signal.aborted || !data || !Array.isArray(data.hymns)) return;
                previewCache.set(hymnal.id, data);
                setPreviewData(data);
                setActiveHymnNum(data.hymns[0]?.n ?? null);
                setActiveSlideIdx(0);
            })
            .catch(() => { /* offline or aborted */ })
            .finally(() => {
                if (!controller.signal.aborted) setLoadingPreview(false);
            });

        return () => controller.abort();
    }, [hymnal]);

    const hymns = useMemo(() => previewData?.hymns ?? [], [previewData]);
    const activeHymn = useMemo(
        () => hymns.find((h) => h.n === activeHymnNum) ?? hymns[0] ?? null,
        [hymns, activeHymnNum]
    );

    const virtualPresentation = useMemo(
        () => (hymnal && activeHymn ? buildVirtualHymnPresentation(hymnal.id, activeHymn) : null),
        [hymnal, activeHymn]
    );

    const previewHymnSlides: IHymnSlide[] = useMemo(() => {
        if (!virtualPresentation) return [];
        return virtualPresentation.slides.map((s, idx) => ({
            id: s.id,
            type: 'hymn',
            order: idx,
            blockId: 'default',
            templateId: '',
            hymnPresentationId: virtualPresentation.id,
            sourceSlideId: s.id,
            themeId: EMERALD_HYMN_THEME.id,
            duration: 0,
            transition: { type: 'none', duration: 0.5 },
        }));
    }, [virtualPresentation]);

    const currentHymnSlide = previewHymnSlides[activeSlideIdx] ?? previewHymnSlides[0] ?? null;

    // Allow Left/Right arrow keys to step through slides inside the previewed hymn
    useEffect(() => {
        if (!hymnal || previewHymnSlides.length <= 1) return;
        const onKeyDown = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
                return;
            }
            if (e.key === 'ArrowRight') {
                e.preventDefault();
                setActiveSlideIdx((prev) => Math.min(previewHymnSlides.length - 1, prev + 1));
            } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                setActiveSlideIdx((prev) => Math.max(0, prev - 1));
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [hymnal, previewHymnSlides.length]);

    // Smoothly center the active preview slide inside the timeline tray (clamped to [0, maxScroll])
    useEffect(() => {
        const container = trayRef.current;
        if (!container) return;
        const activeEl = container.querySelector<HTMLElement>(`[data-tray-slide-index="${activeSlideIdx}"]`);
        if (!activeEl) return;
        const maxScroll = Math.max(0, container.scrollWidth - container.clientWidth);
        if (maxScroll <= 0) return;
        const containerRect = container.getBoundingClientRect();
        const elRect = activeEl.getBoundingClientRect();
        const relativeLeft = elRect.left - containerRect.left + container.scrollLeft;
        const desiredLeft = relativeLeft - (container.clientWidth / 2) + (elRect.width / 2);
        const targetScrollLeft = Math.max(0, Math.min(maxScroll, desiredLeft));
        if (Math.abs(container.scrollLeft - targetScrollLeft) < 2) return;
        container.scrollTo({ left: targetScrollLeft, behavior: 'smooth' });
    }, [activeSlideIdx, activeHymn?.n, hymnal?.id]);

    const handleSelectHymn = useCallback((item: RemoteHymnalPreviewItem) => {
        setActiveHymnNum(item.n);
        setActiveSlideIdx(0);
    }, []);

    const getHymnKey = useCallback((h: RemoteHymnalPreviewItem) => `${h.n}-${h.t}`, []);

    const renderHymnRow = useCallback((h: RemoteHymnalPreviewItem) => {
        const isSelected = activeHymn?.n === h.n;
        return (
            <button
                type="button"
                onClick={() => handleSelectHymn(h)}
                className={cn(
                    'w-full h-12 shrink-0 text-left px-3 rounded-xl text-sm flex items-center gap-3 cursor-pointer group transition-colors',
                    isSelected
                        ? 'bg-[var(--surface-card-active)] text-white'
                        : 'bg-[var(--surface-track)] text-stone-400 hover:bg-[var(--surface-card-hover)] hover:text-stone-200'
                )}
            >
                <span
                    className={cn(
                        'shrink-0 min-w-[56px] h-7 px-2 rounded-lg inline-flex items-center justify-center gap-1.5 text-xs font-bold tabular-nums transition-colors',
                        isSelected
                            ? 'bg-accent text-stone-950'
                            : 'bg-[var(--surface-well)] text-stone-300 group-hover:text-white'
                    )}
                >
                    <CustomHymnStackIcon className={cn('w-3.5 h-3.5 shrink-0', isSelected ? 'text-stone-950' : 'text-accent/80')} />
                    <span>{h.n}</span>
                </span>
                <span className={cn('flex-1 min-w-0 truncate', isSelected ? 'font-bold text-white' : 'font-medium')}>
                    {h.t}
                </span>
                {isSelected && <ChevronRight className="w-4 h-4 opacity-60 shrink-0" />}
            </button>
        );
    }, [activeHymn?.n, handleSelectHymn]);

    if (bible) {
        const w = bibleW || 800;
        const h = bibleH || Math.round(w / (16 / 9));
        return (
            <OnboardingBiblePreviewPane
                bible={bible}
                width={w}
                height={h}
                containerRef={bibleContainerRef}
            />
        );
    }

    if (hymnal) {
        const w = hymnW || 640;
        const h = hymnH || Math.round(w / (16 / 9));

        return (
            <OnboardingHymnalPreviewPane
                hymnal={hymnal}
                isRu={isRu}
                hymns={hymns}
                activeHymn={activeHymn}
                virtualPresentation={virtualPresentation}
                previewHymnSlides={previewHymnSlides}
                currentHymnSlide={currentHymnSlide}
                activeSlideIdx={activeSlideIdx}
                setActiveSlideIdx={setActiveSlideIdx}
                showSkeleton={showSkeleton}
                w={w}
                h={h}
                hymnContainerRef={hymnContainerRef}
                trayRef={trayRef}
                getHymnKey={getHymnKey}
                renderHymnRow={renderHymnRow}
                themeOverride={EMERALD_HYMN_THEME}
            />
        );
    }

    return null;
});

OnboardingPreviewStage.displayName = 'OnboardingPreviewStage';
