import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CustomHymnalIcon, VirtualList, VirtualListHandle } from '@/shared/ui';
import { useTranslation } from 'react-i18next';
import { db } from '@/core/db';
import { IHymnal } from '@/core/types/hymn';
import { ISlide } from '@/core/types/presentation';
import { useAtom, getDefaultStore } from 'jotai';
import { hymnModalReturnStateAtom, activeHymnalIdAtom } from '@/core/store/uiAtoms';
import { liveBroadcastModeAtom } from '@/core/store/liveSyncAtoms';
import { PresentationService } from '@/core/services/presentationService';
import { activeHymnThemeIdAtom } from '../store/hymnThemeAtom';
import { HymnalInfoModal } from './HymnalInfoModal';
import { getOrderedHymnSlides } from '../services/hymnMigrationUtils';
import { useHymnIndex } from '../services/hymnIndexCache';
import { BUILT_IN_HYMN_THEMES } from '../services/hymnThemeConstants';
import { materializeHymnPresentation, resolveHymnThemeFromList } from '../services/hymnThemeMaterializer';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { LiveSyncService } from '@/core/services/liveSyncService';
import { HymnListItem, HymnRowData } from './HymnListItem';
import { HymnsBrowserListSkeleton, SkeletonOverlay, isForceSkeletonMode } from '@/app/components/ModeScreenSkeletons';
import { buildIndexedHymns, filterIndexedHymns } from './hymnsBrowserHelpers';
import { useHymnsBrowserKeyboard } from './useHymnsBrowserKeyboard';

// Warm in-memory snapshot so re-entering Hymns mode renders on frame 1 without waiting for Dexie
let cachedEnabledHymnals: IHymnal[] | null = null;

interface HymnsBrowserProps {
    onAddHymn?: (hymnPresentationId: string, themeId: string) => void;
    searchQuery?: string;
}

export const HymnsBrowser: React.FC<HymnsBrowserProps> = ({ onAddHymn: _onAddHymn, searchQuery: externalQuery }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language?.substring(0, 2) || 'en';

    const [activeHymnalId, setActiveHymnalId] = useAtom(activeHymnalIdAtom);
    const [activeHymnId, setActiveHymnId] = useState<string | null>(null);
    const [selectedVerseId, setSelectedVerseId] = useState<string | null>(null);
    const [selectedThemeId, setSelectedThemeId] = useAtom(activeHymnThemeIdAtom);

    const searchQuery = externalQuery ?? '';

    // audit-ignore: local modal state isolated to this component
    const [infoModal, setInfoModal] = useState<{ hymnal: IHymnal; view: 'info' | 'thematic' } | null>(null);
    const [hymnReturnState, setHymnReturnState] = useAtom(hymnModalReturnStateAtom);

    const listRef = useRef<VirtualListHandle>(null);

    const rawHymnals = useLiveQuery(() => db.hymnals.toArray());
    const hymnals = useMemo(() => {
        if (rawHymnals !== undefined) {
            const enabled = rawHymnals.filter(h => !h.isDisabled);
            cachedEnabledHymnals = enabled;
            return enabled;
        }
        return cachedEnabledHymnals ?? [];
    }, [rawHymnals]);

    const rawThemes = useLiveQuery(() => db.hymnThemes.toArray());
    const themes = useMemo(() => rawThemes ?? [], [rawThemes]);

    const { entries: allIndexedEntries, isLoading: isIndexLoading } = useHymnIndex(Boolean(activeHymnalId));
    const isHymnsHydrating = (rawHymnals === undefined && cachedEnabledHymnals === null) || isIndexLoading;

    const indexedHymns = useMemo(
        () => buildIndexedHymns(activeHymnalId, hymnals, allIndexedEntries),
        [activeHymnalId, hymnals, allIndexedEntries]
    );

    const currentHymnPres = useLiveQuery(
        () => activeHymnId ? db.presentationFiles.get(activeHymnId) : Promise.resolve(undefined),
        [activeHymnId]
    ) ?? null;

    const verses: ISlide[] = useMemo(() => {
        if (!currentHymnPres?.slides) return [];
        return getOrderedHymnSlides(currentHymnPres);
    }, [currentHymnPres]);

    const setLiveSlide = usePresentationStore(s => s.setLiveSlide);
    const setPreviewSlide = usePresentationStore(s => s.setPreviewSlide);
    const setActivePresentation = usePresentationStore(s => s.setActivePresentation);
    const liveSlideId = usePresentationStore(s => s.liveSlideId);
    const liveRootPresentationId = usePresentationStore(s => s.liveRootPresentationId);
    const liveHymnPresId = useMemo(() => (liveSlideId ? liveRootPresentationId : null), [liveSlideId, liveRootPresentationId]);

    useEffect(() => {
        if (activeHymnId !== undefined) {
            setActivePresentation(activeHymnId);
        }
    }, [activeHymnId, setActivePresentation]);

    // Immediately re-materialize the active hymn in preview, timeline, and live projector whenever the theme changes
    useEffect(() => {
        if (!currentHymnPres || !selectedThemeId) return;
        const allThemes = themes.length > 0 ? themes : BUILT_IN_HYMN_THEMES;
        const materializedPres = selectedThemeId === 'source'
            ? currentHymnPres
            : materializeHymnPresentation(currentHymnPres, resolveHymnThemeFromList(selectedThemeId, allThemes));

        const store = usePresentationStore.getState();
        if (store.activePresentationId === currentHymnPres.id) {
            usePresentationStore.setState({
                activePresentation: materializedPres,
                selectedPresentation: store.selectedPresentationId === currentHymnPres.id
                    ? materializedPres
                    : store.selectedPresentation,
            });
            if (store.liveSlideId) {
                const liveSlide = materializedPres.slides.find(s => s.id === store.liveSlideId);
                if (liveSlide) {
                    LiveSyncService.showSlide(liveSlide, materializedPres.id, materializedPres.id);
                }
            }
        }
    }, [currentHymnPres, selectedThemeId, themes]);

    const filteredHymns = useMemo(
        () => filterIndexedHymns(indexedHymns, searchQuery),
        [indexedHymns, searchQuery]
    );

    useEffect(() => {
        if (!selectedThemeId && themes.length > 0) {
            const defaultTheme = themes.find((t) => t.isDefault) ?? themes[0];
            setSelectedThemeId(defaultTheme.id);
        }
    }, [themes, selectedThemeId, setSelectedThemeId]);

    useEffect(() => {
        if (rawHymnals === undefined) return;
        if (hymnals.length === 0) {
            if (activeHymnalId) setActiveHymnalId(null);
            return;
        }
        if (activeHymnalId === 'ALL') return;
        if (!activeHymnalId || !hymnals.some(h => h.id === activeHymnalId)) {
            setActiveHymnalId(hymnals[0].id);
        }
    }, [rawHymnals, hymnals, activeHymnalId, setActiveHymnalId]);

    useEffect(() => {
        setActiveHymnId(null);
        setSelectedVerseId(null);
    }, [activeHymnalId]);

    useEffect(() => {
        if (verses.length > 0 && !selectedVerseId) {
            setSelectedVerseId(verses[0].id);
        }
    }, [verses, selectedVerseId]);

    useEffect(() => {
        if (hymnReturnState?.isOpen && hymnReturnState.activeHymnalId) {
            const hymnal = hymnals.find((h) => h.id === hymnReturnState.activeHymnalId);
            if (hymnal) {
                setInfoModal({ hymnal, view: hymnReturnState.view });
                setHymnReturnState({ ...hymnReturnState, isOpen: false });
            }
        }
    }, [hymnReturnState, hymnals, setHymnReturnState]);

    const handleSelectHymn = useCallback((hymnId: string) => {
        setActiveHymnId((prev) => {
            if (prev === hymnId) return null;
            setSelectedVerseId(null);
            return hymnId;
        });
    }, []);

    const hasSearchSnippets = Boolean(searchQuery.trim()) || activeHymnalId === 'ALL';
    const rowHeight = hasSearchSnippets ? 66 : 52;

    const handleSelectFromThematic = useCallback((hymnalId: string, hymnNumber: string) => {
        setActiveHymnalId(hymnalId);
        setTimeout(() => {
            const idx = filteredHymns.findIndex(h => h.number === hymnNumber);
            if (idx !== -1) {
                listRef.current?.scrollToIndex(idx, 'center');
                setActiveHymnId(filteredHymns[idx].id);
            }
        }, 200);
    }, [setActiveHymnalId, filteredHymns]);

    const getHymnKey = useCallback((hymn: HymnRowData) => hymn.id, []);

    const renderHymnItem = useCallback((hymn: HymnRowData) => (
        <HymnListItem
            hymn={hymn}
            isActive={activeHymnId === hymn.id}
            isLive={liveHymnPresId === hymn.presentationId}
            searchQuery={searchQuery}
            themes={themes}
            selectedThemeId={selectedThemeId}
            onThemeChange={setSelectedThemeId}
            onSelect={handleSelectHymn}
            lang={lang}
        />
    ), [activeHymnId, liveHymnPresId, searchQuery, themes, selectedThemeId, setSelectedThemeId, handleSelectHymn, lang]);

    const handleLiveVerse = useCallback((slideId: string) => {
        if (!activeHymnId) return;
        getDefaultStore().set(liveBroadcastModeAtom, 'hymns');
        setLiveSlide(slideId, activeHymnId, activeHymnId, null, null);
        void PresentationService.openProjector();
    }, [activeHymnId, setLiveSlide]);

    const handlePreviewVerse = useCallback((slideId: string) => {
        if (!activeHymnId) return;
        setPreviewSlide(slideId, activeHymnId, activeHymnId, null, null);
    }, [activeHymnId, setPreviewSlide]);

    useHymnsBrowserKeyboard({
        filteredHymns,
        activeHymnId,
        verses,
        selectedVerseId,
        setActiveHymnId,
        setSelectedVerseId,
        handleLiveVerse,
        handlePreviewVerse,
    });

    const showHymnsSkeleton = isHymnsHydrating || isForceSkeletonMode();

    return (
        <div className="relative flex flex-col h-full bg-stone-900 overflow-hidden">
            {!activeHymnalId ? (
                showHymnsSkeleton ? (
                    <div className="flex-1" />
                ) : (
                    <div className="flex flex-col items-center justify-center flex-1 text-stone-500 py-12 px-3">
                        <CustomHymnalIcon className="w-12 h-12 mb-4 opacity-50" />
                        <p className="text-sm text-center">{t('hymns.select_hymnal_prompt', 'Выберите сборник гимнов')}</p>
                    </div>
                )
            ) : (
                <VirtualList
                    listRef={listRef}
                    items={filteredHymns}
                    getItemKey={getHymnKey}
                    renderItem={renderHymnItem}
                    itemHeight={rowHeight}
                    gap={6}
                    overscan={14}
                    resetKey={`${activeHymnalId}:${searchQuery}`}
                    className="px-3 py-3"
                    emptyState={
                        showHymnsSkeleton ? null : (
                            <div className="flex flex-col items-center justify-center py-12 text-stone-500">
                                <CustomHymnalIcon className="w-8 h-8 mb-3 opacity-40" />
                                <p className="text-xs text-center">
                                    {searchQuery
                                        ? t('hymns.no_results', 'Ничего не найдено')
                                        : t('hymns.library_empty_desc', 'В этом сборнике нет гимнов')
                                    }
                                </p>
                            </div>
                        )
                    }
                />
            )}
            <SkeletonOverlay show={showHymnsSkeleton} className="flex flex-col">
                <HymnsBrowserListSkeleton />
            </SkeletonOverlay>

            {infoModal && (
                <HymnalInfoModal
                    hymnal={infoModal.hymnal}
                    initialView={infoModal.view}
                    onClose={() => setInfoModal(null)}
                    onSelectHymn={handleSelectFromThematic}
                />
            )}
        </div>
    );
};
