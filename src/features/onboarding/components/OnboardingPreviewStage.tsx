import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import { CustomHymnStackIcon } from '@/shared/ui';
import { OnboardingHymnalPreviewPane } from './OnboardingHymnalPreviewPane';
import { cn } from '@/core/utils/cn';
import { useContainFit } from '@/core/hooks/useContainFit';
import { VerseDisplay } from '@/features/presenter/components/bible/VerseDisplay';
import { DEFAULT_SETTINGS } from '@/features/presenter/store/defaultPresenterSettings';
import { BUILT_IN_HYMN_THEMES as ALL_HYMN_THEMES, DEFAULT_HYMN_THEME } from '@/features/hymns/services/hymnThemeConstants';
import type { ICanvasSlide, IHymnSlide, IPresentationFile, PresenterSettings, Verse } from '@/core/types';
import type {
    RemoteBibleCatalogEntry,
    RemoteHymnalCatalogEntry,
    RemoteHymnalPreview,
    RemoteHymnalPreviewItem,
} from '@/features/hymns/services/hymnalRemoteCatalog';

interface CuratedSampleVerse {
    bookId: string;
    bookName: string;
    chapter: number;
    verseNumber: number;
    text: string;
}

const CURATED_SAMPLE_VERSES: Record<string, CuratedSampleVerse> = {
    'rstm-ru': {
        bookId: 'ISA',
        bookName: 'Исаия',
        chapter: 53,
        verseNumber: 5,
        text: 'Но Он изъязвлен был за грехи наши и мучим за беззакония наши; наказание мира нашего было на Нём, и ранами Его мы исцелились.',
    },
    'rsti-ru': {
        bookId: 'ISA',
        bookName: 'Исаия',
        chapter: 53,
        verseNumber: 5,
        text: 'Но Он был изранен за преступления наши и сокрушён за беззакония наши; наказание, принёсшее нам мир, было на Нём, и ранами Его мы исцелились.',
    },
    'kjv-en': {
        bookId: 'ISA',
        bookName: 'Isaiah',
        chapter: 53,
        verseNumber: 5,
        text: 'But he was wounded for our transgressions, he was bruised for our iniquities: the chastisement of our peace was upon him; and with his stripes we are healed.',
    },
    'asv-en': {
        bookId: 'ISA',
        bookName: 'Isaiah',
        chapter: 53,
        verseNumber: 5,
        text: 'But he was wounded for our transgressions, he was bruised for our iniquities; the chastisement of our peace was upon him; and with his stripes we are healed.',
    },
};

const EMERALD_HYMN_THEME =
    ALL_HYMN_THEMES.find((th) => th.id === 'builtin-emerald-peace') || DEFAULT_HYMN_THEME;

const BIBLE_PREVIEW_SETTINGS: PresenterSettings = {
    ...DEFAULT_SETTINGS,
    background: [
        {
            id: 'onboarding-bible-bg',
            type: 'gradient',
            visible: true,
            opacity: 1,
            blendMode: 'normal',
            gradient: {
                type: 'linear',
                from: '#221c16',
                to: '#0a0908',
                angle: 145,
                cssGradient: 'linear-gradient(145deg, #221c16 0%, #14110e 52%, #0a0908 100%)',
            },
        },
    ],
    font: {
        ...DEFAULT_SETTINGS.font,
        family: 'Lora',
        size: 64,
        color: '#F5F3EF',
        shadow: true,
        shadowColor: 'rgba(0,0,0,0.65)',
        shadowBlur: 18,
        shadowOffsetX: 0,
        shadowOffsetY: 4,
    },
    reference: {
        ...DEFAULT_SETTINGS.reference,
        style: 'classic',
        position: 'bottom',
        color: '#F59E0B',
        opacity: 0.95,
        fontSize: 18,
        fontFamily: 'sans',
    },
    translationLabel: {
        ...DEFAULT_SETTINGS.translationLabel,
        enabled: true,
        color: '#E7E5E4',
        opacity: 0.5,
        fontSize: 13,
        fontFamily: 'sans',
    },
    display: {
        ...DEFAULT_SETTINGS.display,
        padding: {
            top: 40,
            bottom: 40,
            left: 56,
            right: 56,
        },
    },
};

const previewCache = new Map<string, RemoteHymnalPreview>();

/** Builds a lightweight in-memory IPresentationFile so the real HymnSlideRenderer can render preview slides 1:1. */
function buildVirtualHymnPresentation(
    hymnalId: string,
    hymn: RemoteHymnalPreviewItem
): IPresentationFile {
    const slides: ICanvasSlide[] = (hymn.s.length > 0 ? hymn.s : [hymn.t]).map((text, idx) => ({
        id: `preview-${hymnalId}-${hymn.n}-${idx}`,
        type: 'normal',
        order: idx,
        blockId: 'default',
        templateId: '',
        content: {
            variables: {
                content: text,
                title: idx === 0 ? hymn.t : '',
            },
            canvasItems: [
                {
                    id: `preview-text-${hymnalId}-${hymn.n}-${idx}`,
                    type: 'text',
                    x: 50,
                    y: 50,
                    width: 90,
                    height: 82,
                    rotation: 0,
                    opacity: 1,
                    zIndex: 1,
                    fills: [],
                    strokes: [],
                    locked: false,
                    visible: true,
                    text: {
                        content: text,
                        fontFamily: 'Lora',
                        fontSize: 62,
                        fontWeight: '400',
                        resizingMode: 'fixed',
                        color: '#FFFFFF',
                        alignHorizontal: 'center',
                        alignVertical: 'middle',
                    },
                },
            ],
        },
    }));

    return {
        id: `preview-pres-${hymnalId}-${hymn.n}`,
        name: `${hymn.n} — ${hymn.t}`,
        hymnalId,
        slides,
        createdAt: new Date(0),
        updatedAt: new Date(0),
    };
}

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
                        ? 'bg-[#332d27] text-white'
                        : 'bg-[#1b1917] text-stone-400 hover:bg-[#24201c] hover:text-stone-200'
                )}
            >
                <span
                    className={cn(
                        'shrink-0 min-w-[56px] h-7 px-2 rounded-lg inline-flex items-center justify-center gap-1.5 text-xs font-bold tabular-nums transition-colors',
                        isSelected
                            ? 'bg-accent text-stone-950'
                            : 'bg-[#12100e] text-stone-300 group-hover:text-white'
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

    // 1. REAL BIBLE SLIDE PREVIEW (<VerseDisplay />)
    if (bible) {
        const cleanName = bible.name.replace(/\s*\([^)]*\)\s*/g, '').trim();
        const code = (bible.shortName || bible.id.split('-')[0] || '').toUpperCase();
        const curated = CURATED_SAMPLE_VERSES[bible.id];
        const fallback = bible.language === 'ru' ? CURATED_SAMPLE_VERSES['rstm-ru'] : CURATED_SAMPLE_VERSES['kjv-en'];
        const sample: CuratedSampleVerse = curated
            || (bible.sampleVerse
                ? {
                    bookId: 'ISA',
                    bookName: bible.language === 'ru' ? 'Исаия' : 'Isaiah',
                    chapter: 53,
                    verseNumber: 5,
                    text: bible.sampleVerse.text,
                }
                : fallback);

        const previewVerse: Verse = {
            id: sample.chapter * 1000 + sample.verseNumber,
            bookId: sample.bookId,
            chapter: sample.chapter,
            verseNumber: sample.verseNumber,
            text: sample.text,
            translationId: code,
        };
        const bookName = sample.bookName;
        const w = bibleW || 800;
        const h = bibleH || Math.round(w / (16 / 9));

        return (
            <div className="hidden md:flex flex-1 h-full bg-[#0e0c0a] flex-col overflow-hidden min-w-0">
                {/* Header */}
                <div className="px-8 py-4 bg-[#141210] flex items-center justify-between gap-4 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <span className="p-2 rounded-md bg-[#23201d] text-xs font-bold uppercase leading-none text-stone-300 shrink-0">
                            {bible.language.toUpperCase()}
                        </span>
                        <h3 className="text-base font-bold text-white truncate">{cleanName}</h3>
                    </div>
                    {code && (
                        <span className="p-2 rounded-md bg-[#23201d] text-xs font-bold leading-none text-stone-200 shrink-0">
                            {code}
                        </span>
                    )}
                </div>

                {/* Real VerseDisplay natively fitted to the 16:9 stage */}
                <div ref={bibleContainerRef} className="flex-1 flex items-center justify-center min-h-0 p-6 overflow-hidden min-w-0">
                    <div
                        className="relative rounded-2xl overflow-hidden shadow-[0_24px_70px_rgba(0,0,0,0.75)] shrink-0"
                        style={{ width: w, height: h }}
                    >
                        <VerseDisplay
                            key={`${bible.id}-isa-53-5-${w}`}
                            verse={previewVerse}
                            bookName={bookName}
                            showReference={true}
                            autoFit={false}
                            fontSize={Math.max(22, Math.round(w * 0.038))}
                            settings={BIBLE_PREVIEW_SETTINGS}
                            className="w-full h-full"
                        />
                    </div>
                </div>
            </div>
        );
    }

    // 2. REAL HYMNAL PICKER PREVIEW (<HymnSlideRenderer /> + 16:9 Mini-Slide Tray + Real Hymn List)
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
