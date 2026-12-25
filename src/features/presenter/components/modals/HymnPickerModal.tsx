import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db';
import { useModalStore, ModalType } from '@/core/store/modalStore';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { ISlide, IHymnSlide } from '@/core/types';
import { resolveCanonicalAudioHymnalId } from '@/features/hymns/services/hymnalAudioCatalog';
import { getOrderedHymnSlides } from '@/features/hymns/services/hymnMigrationUtils';
import { useHymnIndex } from '@/features/hymns/services/hymnIndexCache';
import DropdownSelector from '@/shared/ui/DropdownSelector';
import Button from '@/shared/ui/Button';
import SearchInput from '@/shared/ui/SearchInput';
import { Plus } from 'lucide-react';
import { CustomHymnStackIcon, CustomSlideStackIcon, PickerModalShell } from '@/shared/ui';
import { HymnPickerAudioControls, useHymnPickerAudio } from './HymnPickerAudioControls';
import { HymnPickerList, HymnPickerFooter } from './HymnPickerSidebar';
import {
    buildScopedHymnEntries,
    filterHymnEntries,
    resolvePreviewHymnTheme,
} from './hymnPickerUtils';
import {
    HymnPickerPreview,
    HymnPickerSlideTray,
    buildHymnThemeDropdownOptions,
} from './HymnPickerPreviewPane';

const HymnPickerModal: React.FC = () => {
    const { t, i18n } = useTranslation();
    const isRu = i18n.language?.startsWith('ru');
    const closeModal = useModalStore(s => s.closeModal);

    const modalData = useModalStore(
        useShallow(s => [...s.stack].reverse().find(m => m.id === ModalType.HYMN_PICKER))
    );
    const isOpen = !!modalData;
    const insertionIndex = modalData?.props?.insertionIndex as number | undefined;
    const addHymnToActivePresentation = usePresentationStore(s => s.addHymnToActivePresentation);

    const queriedHymnals = useLiveQuery(
        () => (isOpen ? db.hymnals.toArray().then(list => list.filter(h => !h.isDisabled)) : []),
        [isOpen]
    );
    const lastHymnalsRef = React.useRef<typeof queriedHymnals>(undefined);
    if (queriedHymnals !== undefined) lastHymnalsRef.current = queriedHymnals;
    const rawHymnals = queriedHymnals ?? lastHymnalsRef.current;

    const queriedThemes = useLiveQuery(() => (isOpen ? db.hymnThemes.toArray() : []), [isOpen]);
    const lastThemesRef = React.useRef<typeof queriedThemes>(undefined);
    if (queriedThemes !== undefined) lastThemesRef.current = queriedThemes;
    const rawThemes = queriedThemes ?? lastThemesRef.current;

    const [selectedHymnalId, setSelectedHymnalId] = useState<string>('ALL');
    const [selectedThemeId, setSelectedThemeId] = useState<string>('default');
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedHymnPresId, setSelectedHymnPresId] = useState<string | null>(null);
    const [selectedVerseIndex, setSelectedVerseIndex] = useState<number>(0);
    const [isHymnalPopoverOpen, setIsHymnalPopoverOpen] = useState(false);

    const hymnalsMap = useMemo(() => new Map((rawHymnals || []).map(h => [h.id, h])), [rawHymnals]);
    const { entries: allIndexedEntries } = useHymnIndex(isOpen);

    const scopedEntries = useMemo(
        () => buildScopedHymnEntries(allIndexedEntries, selectedHymnalId, hymnalsMap),
        [allIndexedEntries, selectedHymnalId, hymnalsMap]
    );

    const filteredHymns = useMemo(
        () => filterHymnEntries(scopedEntries, searchQuery),
        [scopedEntries, searchQuery]
    );

    useEffect(() => {
        if (filteredHymns.length > 0) {
            if (!selectedHymnPresId || !filteredHymns.some(h => h.presentationId === selectedHymnPresId)) {
                setSelectedHymnPresId(filteredHymns[0].presentationId);
                setSelectedVerseIndex(0);
            }
        } else {
            setSelectedHymnPresId(null);
            setSelectedVerseIndex(0);
        }
    }, [filteredHymns, selectedHymnPresId]);

    const activeHymnPres = useLiveQuery(
        () => (isOpen && selectedHymnPresId) ? db.presentationFiles.get(selectedHymnPresId) : Promise.resolve(undefined),
        [isOpen, selectedHymnPresId]
    ) ?? null;

    const selectedHymnRow = useMemo(
        () => (selectedHymnPresId ? filteredHymns.find(h => h.presentationId === selectedHymnPresId) : undefined),
        [filteredHymns, selectedHymnPresId]
    );
    const rawHymnalIdForAudio = activeHymnPres?.hymnalId
        || selectedHymnRow?.hymnalId
        || (selectedHymnalId !== 'ALL' ? selectedHymnalId : undefined);
    const activeHymnalRecord = rawHymnalIdForAudio ? hymnalsMap.get(rawHymnalIdForAudio) : undefined;
    const activeHymnalIdForAudio = resolveCanonicalAudioHymnalId(
        rawHymnalIdForAudio,
        activeHymnalRecord?.name || selectedHymnRow?.hymnalName
    );
    const resolvedHymnNumber = typeof activeHymnPres?.metadata?.hymnOrder === 'number'
        ? activeHymnPres.metadata.hymnOrder
        : (selectedHymnRow?.number && /^\d+$/.test(selectedHymnRow.number) ? Number(selectedHymnRow.number) : undefined);

    const {
        audioMode,
        effectiveAudioVariant,
        audioPackInstalled,
        availableVariants,
        handleAudioModeChange,
        handleAudioVariantChange,
    } = useHymnPickerAudio(
        isOpen,
        activeHymnalIdForAudio,
        resolvedHymnNumber,
        activeHymnPres?.name || selectedHymnRow?.title
    );

    const verses: ISlide[] = useMemo(() => (activeHymnPres ? getOrderedHymnSlides(activeHymnPres) : []), [activeHymnPres]);
    const currentVerse = verses[selectedVerseIndex] || verses[0];
    const resolvedPreviewTheme = useMemo(
        () => resolvePreviewHymnTheme(rawThemes, selectedThemeId),
        [rawThemes, selectedThemeId]
    );

    const previewHymnSlide: IHymnSlide | null = useMemo(() => {
        if (!activeHymnPres || !currentVerse) return null;
        return {
            id: currentVerse.id,
            type: 'hymn',
            order: selectedVerseIndex,
            blockId: 'default',
            templateId: '',
            hymnPresentationId: activeHymnPres.id,
            sourceSlideId: currentVerse.id,
            themeId: selectedThemeId || 'default',
            duration: 0,
            transition: { type: 'none', duration: 0.5 }
        };
    }, [activeHymnPres, currentVerse, selectedThemeId, selectedVerseIndex]);

    const themeOptions = useMemo(
        () => buildHymnThemeDropdownOptions(rawThemes, Boolean(isRu), t),
        [rawThemes, isRu, t]
    );

    const handleInsert = useCallback(async () => {
        if (!selectedHymnPresId) return;
        const hasTrackOnDisk = audioPackInstalled === true
            && availableVariants !== null
            && (availableVariants.minus || availableVariants.plus);
        const shouldIncludeAudio = hasTrackOnDisk && audioMode !== 'off';

        await addHymnToActivePresentation(selectedHymnPresId, selectedThemeId, insertionIndex, {
            mode: 'nested-hymn',
            includeAudio: shouldIncludeAudio,
            audioStrategy: shouldIncludeAudio ? audioMode : undefined,
            audioVariant: shouldIncludeAudio ? effectiveAudioVariant : undefined,
        });
        closeModal(ModalType.HYMN_PICKER);
    }, [
        selectedHymnPresId, selectedThemeId, insertionIndex,
        audioPackInstalled, availableVariants, audioMode, effectiveAudioVariant,
        addHymnToActivePresentation, closeModal,
    ]);

    const handleModalKeyDown = useCallback((e: KeyboardEvent) => {
        const target = e.target as HTMLElement | null;
        const isTypingInInput = Boolean(
            target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
        );
        const canStepSlides = (!isTypingInInput || !searchQuery) && verses.length > 1;
        if (e.key === 'ArrowRight' && canStepSlides) {
            e.preventDefault();
            setSelectedVerseIndex((prev) => Math.min(verses.length - 1, prev + 1));
            return;
        }
        if (e.key === 'ArrowLeft' && canStepSlides) {
            e.preventDefault();
            setSelectedVerseIndex((prev) => Math.max(0, prev - 1));
            return;
        }
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey || (!searchQuery && selectedHymnPresId))) {
            e.preventDefault();
            handleInsert();
        }
    }, [handleInsert, searchQuery, selectedHymnPresId, verses.length]);

    const handleClose = useCallback(() => {
        closeModal(ModalType.HYMN_PICKER);
    }, [closeModal]);

    return (
        <PickerModalShell
            isOpen={isOpen}
            onClose={handleClose}
            onKeyDown={handleModalKeyDown}
            disableEscapeClose={isHymnalPopoverOpen}
            sidebarIcon={<CustomHymnStackIcon className="w-4 h-4" />}
            sidebarTitle={t('add_hymn_slide', 'Вставить гимн')}
            sidebarHeaderExtra={
                <SearchInput
                    size="xs"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onClear={() => setSearchQuery('')}
                    placeholder={t('search_hymns_placeholder', 'Поиск по номеру, названию или словам...')}
                    autoFocus
                />
            }
            sidebarBody={
                <HymnPickerList
                    selectedHymnalId={selectedHymnalId}
                    searchQuery={searchQuery}
                    filteredHymns={filteredHymns}
                    selectedHymnPresId={selectedHymnPresId}
                    onSelectHymn={(presId) => {
                        setSelectedHymnPresId(presId);
                        setSelectedVerseIndex(0);
                    }}
                />
            }
            sidebarFooter={
                <HymnPickerFooter
                    hymnals={rawHymnals || []}
                    selectedHymnalId={selectedHymnalId}
                    onSelectHymnalId={(val) => {
                        setSelectedHymnalId(val);
                        setSelectedHymnPresId(null);
                        setSelectedVerseIndex(0);
                    }}
                    onPickerOpenChange={setIsHymnalPopoverOpen}
                />
            }
            contentTitle={activeHymnPres?.name || t('select_hymn_to_preview', 'Выберите гимн')}
            contentBadge={
                verses.length > 0 ? (
                    <span
                        title={t('slides_count', { count: verses.length, defaultValue: `${verses.length} слайдов` })}
                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-white/[0.06] border border-white/10 rounded-md text-[10px] font-semibold text-stone-400 shrink-0 tabular-nums"
                    >
                        <CustomSlideStackIcon className="w-3 h-3 opacity-75 shrink-0" />
                        <span>{verses.length}</span>
                    </span>
                ) : undefined
            }
            contentHeaderRight={
                <div className="w-56">
                    <DropdownSelector
                        size="xs" searchable
                        searchPlaceholder={t('search_themes', 'Поиск темы...')}
                        value={selectedThemeId} options={themeOptions} onChange={setSelectedThemeId}
                        placeholder={t('hymn_theme', 'Тема оформления')}
                    />
                </div>
            }
            preview={
                <HymnPickerPreview
                    activeHymnPres={activeHymnPres}
                    previewHymnSlide={previewHymnSlide}
                    resolvedPreviewTheme={resolvedPreviewTheme}
                />
            }
            tray={
                verses.length > 0 && activeHymnPres ? (
                    <HymnPickerSlideTray
                        verses={verses}
                        activeHymnPres={activeHymnPres}
                        selectedVerseIndex={selectedVerseIndex}
                        selectedThemeId={selectedThemeId}
                        resolvedPreviewTheme={resolvedPreviewTheme}
                        onSelectVerseIndex={setSelectedVerseIndex}
                    />
                ) : undefined
            }
            footerLeft={
                selectedHymnPresId ? (
                    <HymnPickerAudioControls
                        audioPackInstalled={audioPackInstalled} availableVariants={availableVariants}
                        audioMode={audioMode} audioVariant={effectiveAudioVariant}
                        onAudioModeChange={handleAudioModeChange} onAudioVariantChange={handleAudioVariantChange}
                    />
                ) : (
                    <span className="text-xs text-stone-500">{t('select_hymn_to_preview', 'Выберите гимн для просмотра')}</span>
                )
            }
            footerRight={
                <Button variant="primary" size="sm" onClick={handleInsert} disabled={!selectedHymnPresId} leftIcon={<Plus className="w-4 h-4" />} className="px-5 font-bold tracking-wide shrink-0">
                    {t('add_to_timeline', 'Добавить на таймлайн')}
                </Button>
            }
        />
    );
};

export default HymnPickerModal;
