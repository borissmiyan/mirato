import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db';
import { useModalStore, ModalType } from '@/core/store/modalStore';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { ICanvasSlide, IAudioScope } from '@/core/types';
import { Music, Plus } from 'lucide-react';
import { Button, CustomSlideStackIcon, PickerModalShell, SearchInput } from '@/shared/ui';
import PresentationPickerSidebar from './PresentationPickerSidebar';
import {
    PresentationPickerContextMenu,
    PresentationContextMenuState,
} from './PresentationPickerContextMenu';
import {
    PresentationPickerPreview,
    PresentationPickerTray,
    PickerTimelineItem,
} from './PresentationPickerPreview';

const PresentationPickerModal: React.FC = () => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language?.substring(0, 2) || 'en';
    const closeModal = useModalStore(s => s.closeModal);
    const modalData = useModalStore(
        useShallow(s => [...s.stack].reverse().find(m => m.id === ModalType.PRESENTATION_PICKER))
    );
    const isOpen = !!modalData;

    const { addPresentationToTimeline, activeServiceId } = usePresentationStore(
        useShallow(s => ({
            addPresentationToTimeline: s.addPresentationToTimeline,
            activeServiceId: s.activeServiceId,
        }))
    );

    const [selectedPresentationId, setSelectedPresentationId] = useState<string | null>(null);
    const [previewSlideId, setPreviewSlideId] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [contextMenu, setContextMenu] = useState<PresentationContextMenuState | null>(null);

    const allPresentations = useLiveQuery(
        () => {
            if (!isOpen || !activeServiceId) return [];
            return db.presentationFiles.where('serviceId').equals(activeServiceId).toArray();
        },
        [isOpen, activeServiceId]
    );
    const allTemplates = useLiveQuery(() => (isOpen ? db.templates.toArray() : []), [isOpen]);
    const allBlocks = useLiveQuery(() => (isOpen ? db.blocks.toArray() : []), [isOpen]);

    const templatesMap = useMemo(() => new Map((allTemplates || []).map(tpl => [tpl.id, tpl])), [allTemplates]);
    const blocksMap = useMemo(() => new Map((allBlocks || []).map(b => [b.id, b])), [allBlocks]);

    const availablePresentations = useMemo(() => {
        if (!activeServiceId) return [];
        let filtered = allPresentations || [];
        if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase();
            filtered = filtered.filter(p => p.name.toLowerCase().includes(query));
        }
        return [...filtered].sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());
    }, [allPresentations, searchQuery, activeServiceId]);

    const liveSelectedPresentation = useLiveQuery(
        async () => {
            if (!isOpen || !selectedPresentationId) return undefined;
            return db.presentationFiles.get(selectedPresentationId);
        },
        [isOpen, selectedPresentationId]
    );

    const activePresentation = liveSelectedPresentation || null;

    useEffect(() => {
        if (!isOpen) return;
        if (!selectedPresentationId && availablePresentations.length > 0) {
            setSelectedPresentationId(availablePresentations[0].id);
        }
    }, [isOpen, selectedPresentationId, availablePresentations]);

    const slides = useMemo(() => {
        const s = activePresentation?.slides || [];
        return [...s].sort((a, b) => (a.order || 0) - (b.order || 0));
    }, [activePresentation]);

    const visualTimeline = useMemo<PickerTimelineItem[]>(() => {
        const items: PickerTimelineItem[] = [];
        const TILE_WIDTH = 121;
        const TILE_GAP = 10;
        let currentX = 0;

        for (const slide of slides) {
            items.push({ id: slide.id, width: TILE_WIDTH, x: currentX, type: 'slide', slide });
            currentX += TILE_WIDTH + TILE_GAP;
        }
        return items;
    }, [slides]);

    const slideToIndexMap = useMemo(() => {
        const map = new Map<string, number>();
        visualTimeline.forEach((item, idx) => map.set(item.id, idx));
        return map;
    }, [visualTimeline]);

    const liveDbScopes = useLiveQuery(
        () => {
            if (!isOpen || !selectedPresentationId) return [];
            return db.audioScopes.where('presentationId').equals(selectedPresentationId).toArray();
        },
        [isOpen, selectedPresentationId]
    );

    const allScopes = useMemo(() => {
        const scopes: Array<{ scope: IAudioScope; startIdx: number; endIdx: number }> = [];
        const seenScopeIds = new Set<string>();

        const addScope = (scope: IAudioScope) => {
            if (seenScopeIds.has(scope.id)) return;
            const sIdx = slideToIndexMap.get(scope.startSlideId);
            const eIdx = slideToIndexMap.get(scope.endSlideId);
            if (sIdx !== undefined && eIdx !== undefined) {
                scopes.push({
                    scope: { ...scope, fileName: scope.fileName || scope.fileId.split('/').pop() },
                    startIdx: sIdx,
                    endIdx: eIdx,
                });
                seenScopeIds.add(scope.id);
            }
        };

        for (const scope of liveDbScopes || []) {
            addScope(scope);
        }

        if (Array.isArray(activePresentation?.audioScopes)) {
            for (const scope of activePresentation.audioScopes) {
                addScope(scope);
            }
        }

        slides.forEach((s) => {
            if (s.type === 'normal') {
                const audioScopes = (s as ICanvasSlide).audioScopes;
                if (audioScopes) {
                    for (const scope of audioScopes) {
                        addScope(scope);
                    }
                }
            }
        });
        return scopes;
    }, [liveDbScopes, activePresentation, slides, slideToIndexMap]);

    useEffect(() => {
        if (slides.length > 0) {
            setPreviewSlideId(slides[0].id);
        } else {
            setPreviewSlideId(null);
        }
    }, [selectedPresentationId, slides]);

    const handleClose = useCallback(() => {
        setContextMenu(null);
        closeModal(ModalType.PRESENTATION_PICKER);
    }, [closeModal]);

    const handleAdd = useCallback(() => {
        if (!selectedPresentationId) return;

        const { activePresentation: currentActive, selectedSlideIds } = usePresentationStore.getState();
        let insertionIndex: number | undefined;

        if (currentActive && selectedSlideIds.length > 0) {
            const lastSelectedIndex = currentActive.slides.findIndex(s => s.id === selectedSlideIds[selectedSlideIds.length - 1]);
            if (lastSelectedIndex !== -1) {
                insertionIndex = lastSelectedIndex + 1;
            }
        }

        addPresentationToTimeline(selectedPresentationId, insertionIndex);
        closeModal(ModalType.PRESENTATION_PICKER);
    }, [selectedPresentationId, addPresentationToTimeline, closeModal]);

    const handleModalKeyDown = useCallback((e: KeyboardEvent) => {
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey || (!searchQuery && selectedPresentationId))) {
            e.preventDefault();
            handleAdd();
        }
    }, [handleAdd, searchQuery, selectedPresentationId]);

    const currentPreviewSlide = slides.find(s => s.id === previewSlideId) || slides[0];

    return (
        <PickerModalShell
            isOpen={isOpen}
            onClose={handleClose}
            onKeyDown={handleModalKeyDown}
            disableEscapeClose={!!contextMenu}
            sidebarIcon={<CustomSlideStackIcon className="w-4 h-4" />}
            sidebarTitle={t('add_nested_presentation', 'Вставить презентацию')}
            sidebarHeaderExtra={
                <SearchInput
                    size="xs"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onClear={() => setSearchQuery('')}
                    placeholder={t('search_presentations', 'Поиск презентаций...')}
                    autoFocus
                />
            }
            sidebarBody={
                <PresentationPickerSidebar
                    searchQuery={searchQuery}
                    availablePresentations={availablePresentations}
                    selectedPresentationId={selectedPresentationId}
                    onSelectPresentation={setSelectedPresentationId}
                    onContextMenu={(e, presentation) => {
                        setContextMenu({ x: e.clientX, y: e.clientY, presentation });
                    }}
                />
            }
            contentTitle={activePresentation?.name || t('select_to_preview', 'Выберите презентацию')}
            contentBadge={
                slides.length > 0 ? (
                    <span
                        title={t('slides_count', { count: slides.length, defaultValue: `${slides.length} слайдов` })}
                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-white/[0.06] border border-white/10 rounded-md text-[10px] font-semibold text-stone-400 shrink-0 tabular-nums"
                    >
                        <CustomSlideStackIcon className="w-3 h-3 opacity-75 shrink-0" />
                        <span>{slides.length}</span>
                    </span>
                ) : undefined
            }
            preview={
                <PresentationPickerPreview
                    activePresentation={activePresentation}
                    currentPreviewSlide={currentPreviewSlide}
                    templatesMap={templatesMap}
                    blocksMap={blocksMap}
                    lang={lang}
                />
            }
            tray={
                slides.length > 0 ? (
                    <PresentationPickerTray
                        visualTimeline={visualTimeline}
                        allScopes={allScopes}
                        templatesMap={templatesMap}
                        blocksMap={blocksMap}
                        previewSlideId={previewSlideId}
                        lang={lang}
                        onSelectPreviewSlide={setPreviewSlideId}
                    />
                ) : undefined
            }
            footerLeft={
                activePresentation ? (
                    <div className="flex items-center gap-2 text-xs text-stone-400">
                        <span className="inline-flex items-center gap-1.5 tabular-nums">
                            <CustomSlideStackIcon className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                            <span>{t('slides_count', { count: slides.length, defaultValue: `${slides.length} слайдов` })}</span>
                        </span>
                        {allScopes.length > 0 && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-500/10 border border-purple-500/20 text-[11px] font-semibold text-purple-300 tabular-nums">
                                <Music className="w-3 h-3 shrink-0" />
                                <span>{allScopes.length}</span>
                            </span>
                        )}
                    </div>
                ) : (
                    <span className="text-xs text-stone-500">
                        {t('select_to_preview', 'Выберите презентацию')}
                    </span>
                )
            }
            footerRight={
                <Button
                    variant="primary"
                    size="sm"
                    onClick={handleAdd}
                    disabled={!selectedPresentationId}
                    leftIcon={<Plus className="w-4 h-4" />}
                    className="px-5 font-bold tracking-wide shrink-0"
                >
                    {t('add_to_timeline', 'Добавить на таймлайн')}
                </Button>
            }
            extra={
                <PresentationPickerContextMenu
                    contextMenu={contextMenu}
                    selectedPresentationId={selectedPresentationId}
                    onClearSelection={() => setSelectedPresentationId(null)}
                    onClose={() => setContextMenu(null)}
                />
            }
        />
    );
};

export default PresentationPickerModal;
