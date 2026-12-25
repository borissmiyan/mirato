// @harness-ignore: touch-target (desktop-only compact toolbar/panel control)
import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db';
import { useModalStore, ModalType } from '@/core/store/modalStore';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { ICanvasSlide } from '@/core/types';
import { X, Plus, Monitor } from 'lucide-react';
import { CustomSlideStackIcon } from '@/shared/ui/SlideIcons';
import SlideContentRenderer from '../slide-editor/SlideContentRenderer';
import { useContainFit } from '@/core/hooks/useContainFit';
import { Button, IconButton, Badge } from '@/shared/ui';
import {
    PresentationImportTimeline,
    ImportTimelineItem,
    ImportAudioScopeEntry,
} from './PresentationImportTimeline';

const PresentationImportModal: React.FC = () => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language?.substring(0, 2) || 'en';
    const closeModal = useModalStore(s => s.closeModal);
    const modalData = useModalStore(
        useShallow(s => [...s.stack].reverse().find(m => m.id === ModalType.PRESENTATION_IMPORTER))
    );
    const isOpen = !!modalData;
    const presentationId = modalData?.props?.presentationId as string | undefined;

    const importSlidesToService = usePresentationStore(s => s.importSlidesToService);

    const [selectedSlideIds, setSelectedSlideIds] = useState<string[]>([]);
    const [previewSlideId, setPreviewSlideId] = useState<string | null>(null);

    const presentation = useLiveQuery(
        async () => (presentationId ? await db.presentationFiles.get(presentationId) : null),
        [presentationId]
    );

    const rawTemplates = useLiveQuery(() => db.templates.toArray());
    const rawBlocks = useLiveQuery(() => db.blocks.toArray());
    const templatesMap = useMemo(() => new Map((rawTemplates || []).map(tpl => [tpl.id, tpl])), [rawTemplates]);
    const blocksMap = useMemo(() => new Map((rawBlocks || []).map(b => [b.id, b])), [rawBlocks]);

    const slides = useMemo(() => {
        const s = presentation?.slides || [];
        return [...s].sort((a, b) => (a.order || 0) - (b.order || 0));
    }, [presentation]);

    const visualTimeline = useMemo<ImportTimelineItem[]>(() => {
        const items: ImportTimelineItem[] = [];
        const TILE_WIDTH = 160;
        const TILE_GAP = 12;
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
        () => (isOpen && presentationId ? db.audioScopes.where('presentationId').equals(presentationId).toArray() : []),
        [isOpen, presentationId]
    );

    const allScopes = useMemo<ImportAudioScopeEntry[]>(() => {
        const scopes: ImportAudioScopeEntry[] = [];
        const seenScopeIds = new Set<string>();

        const addScope = (scope: { id: string; fileId: string; fileName?: string; startSlideId: string; endSlideId: string }) => {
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

        if (Array.isArray(presentation?.audioScopes)) {
            for (const scope of presentation.audioScopes) {
                addScope(scope);
            }
        }

        slides.forEach((s) => {
            if (s.type === 'normal' && (s as ICanvasSlide).audioScopes) {
                for (const scope of (s as ICanvasSlide).audioScopes!) {
                    addScope(scope);
                }
            }
        });
        return scopes;
    }, [liveDbScopes, presentation, slides, slideToIndexMap]);

    useEffect(() => {
        if (slides.length > 0 && !previewSlideId) {
            setPreviewSlideId(slides[0].id);
        }
    }, [slides, previewSlideId]);

    const { width: fitWidth, height: fitHeight, containerRef } = useContainFit(16 / 9, 32);

    if (!isOpen || !presentation) return null;

    const toggleSlideSelection = (id: string) => {
        setSelectedSlideIds(prev =>
            prev.includes(id) ? prev.filter(s => s !== id) : [...prev, id]
        );
    };

    const handleSelectAll = () => {
        if (selectedSlideIds.length === slides.length) {
            setSelectedSlideIds([]);
        } else {
            setSelectedSlideIds(slides.map(s => s.id));
        }
    };

    const handleImport = async () => {
        const selectedSlides = slides.filter(s => selectedSlideIds.includes(s.id));
        if (selectedSlides.length === 0) return;

        await importSlidesToService(presentation.name, selectedSlides, presentation.id);
        closeModal(ModalType.PRESENTATION_IMPORTER);
    };

    const currentPreviewSlide = slides.find(s => s.id === previewSlideId) || slides[0];

    return createPortal(
        <div className="fixed inset-0 z-10001 flex items-center justify-center apple-backdrop bg-stone-950/75 backdrop-blur-xl p-6">
            <div className="bg-stone-900 border border-white/10 ring-1 ring-white/5 rounded-2xl w-full max-w-6xl h-[90dvh] flex flex-col overflow-hidden shadow-[0_0_100px_rgba(0,0,0,0.8)] apple-modal">
                {/* Header */}
                <div className="px-8 py-5 border-b border-white/5 flex items-center justify-between shrink-0 bg-stone-900 z-10">
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-xl bg-accent/20 flex items-center justify-center border border-accent/20 shadow-lg shadow-accent/5 shrink-0">
                            <CustomSlideStackIcon className="w-6 h-6 text-accent" />
                        </div>
                        <div>
                            <h2 className="text-xl font-bold text-white tracking-tight line-clamp-1">
                                {t('preview_presentation', 'Preview Presentation')}
                            </h2>
                            <div className="flex items-center gap-2 mt-0.5">
                                <p className="text-[10px] text-stone-500 font-bold uppercase tracking-[0.2em]">
                                    {presentation.name}
                                </p>
                                <div className="w-1 h-1 rounded-full bg-stone-700" />
                                <Badge variant="accent" size="xs">
                                    {t('slides_count', { count: slides.length, defaultValue: '{{count}} Slides' })}
                                </Badge>
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        <Button variant="secondary" size="xs" onClick={handleSelectAll}>
                            {selectedSlideIds.length === slides.length ? t('deselect_all', 'Deselect All') : t('select_all', 'Select All')}
                        </Button>
                        <IconButton
                            icon={<X className="w-5 h-5" />}
                            label={t('close', 'Close')}
                            variant="surface"
                            size="xs"
                            onClick={() => closeModal(ModalType.PRESENTATION_IMPORTER)}
                        />
                    </div>
                </div>

                {/* Content Area */}
                <div className="flex-1 flex flex-col overflow-hidden min-w-0">
                    {/* Top: Large Preview Area */}
                    <div
                        ref={containerRef}
                        className="flex-1 bg-stone-950/40 flex flex-col items-center justify-center relative overflow-hidden group/main-preview min-w-0"
                    >
                        <div className="absolute inset-0 opacity-10 pointer-events-none">
                            <div className="absolute inset-0 bg-radial-gradient from-accent/30 to-transparent scale-150" />
                        </div>

                        {currentPreviewSlide && fitWidth && fitHeight ? (
                            <div
                                className="relative shadow-[0_40px_100px_rgba(0,0,0,0.6)] rounded-xl overflow-hidden border border-white/10 ring-4 ring-white/5 animate-in fade-in zoom-in-95 duration-500 pointer-events-none"
                                style={{ width: fitWidth, height: fitHeight }}
                            >
                                <SlideContentRenderer
                                    template={templatesMap.get(currentPreviewSlide.templateId)}
                                    block={blocksMap.get(currentPreviewSlide.blockId)}
                                    variables={currentPreviewSlide.type === 'normal' ? (currentPreviewSlide as ICanvasSlide).content?.variables : undefined}
                                    lang={lang}
                                    backgroundOverride={currentPreviewSlide.type === 'normal' ? (currentPreviewSlide as ICanvasSlide).backgroundOverride : undefined}
                                    canvasItems={currentPreviewSlide.type === 'normal' ? (currentPreviewSlide as ICanvasSlide).content?.canvasItems : []}
                                    slide={currentPreviewSlide}
                                    scale={fitWidth / 1920}
                                />

                                <div className="absolute bottom-6 left-6 bg-stone-950 border border-white/10 rounded-2xl px-5 py-3 animate-in fade-in slide-in-from-bottom-4 duration-500 shadow-2xl">
                                    <p className="text-xs font-bold text-white uppercase tracking-wider mb-1">
                                        {(currentPreviewSlide.type === 'normal' ? (currentPreviewSlide as ICanvasSlide).content?.variables?.title : undefined) || t('no_title', 'Untitled Slide')}
                                    </p>
                                    <div className="flex items-center gap-2">
                                        <div className="w-1.5 h-1.5 rounded-full bg-accent" />
                                        <p className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">
                                            {blocksMap.get(currentPreviewSlide.blockId)?.name || currentPreviewSlide.blockId}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="text-stone-700 flex flex-col items-center gap-4 animate-pulse">
                                <div className="w-20 h-20 rounded-2xl bg-white/5 flex items-center justify-center border border-white/5">
                                    <Monitor className="w-8 h-8 opacity-20" />
                                </div>
                                <p className="text-xs font-bold uppercase tracking-widest opacity-30">
                                    {t('preparing_preview', 'Preparing Preview...')}
                                </p>
                            </div>
                        )}
                    </div>

                    <PresentationImportTimeline
                        slidesCount={slides.length}
                        visualTimeline={visualTimeline}
                        allScopes={allScopes}
                        templatesMap={templatesMap}
                        blocksMap={blocksMap}
                        selectedSlideIds={selectedSlideIds}
                        previewSlideId={previewSlideId}
                        lang={lang}
                        onSelectPreviewSlide={setPreviewSlideId}
                        onToggleSlideSelection={toggleSlideSelection}
                    />
                </div>

                {/* Footer */}
                <div className="px-8 py-5 border-t border-white/5 bg-stone-900 flex items-center justify-between shrink-0 shadow-[0_-10px_40px_rgba(0,0,0,0.3)] z-20">
                    <div className="flex items-center gap-6">
                        <div className="flex flex-col">
                            <span className="text-[10px] font-bold text-stone-500 uppercase tracking-widest mb-1">
                                {t('import_summary', 'Import Summary')}
                            </span>
                            <div className="flex items-center gap-3">
                                <Badge variant="accent" size="md">
                                    {t('selected_count', { count: selectedSlideIds.length, defaultValue: '{{count}} Selected' })}
                                </Badge>
                                <div className="w-1 h-1 rounded-full bg-stone-700" />
                                <p className="text-xs font-semibold text-stone-400">
                                    {t('ready_to_import', 'Ready to add to service')}
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="flex gap-3">
                        <Button variant="secondary" size="sm" onClick={() => closeModal(ModalType.PRESENTATION_IMPORTER)}>
                            {t('back', 'Go Back')}
                        </Button>
                        <Button
                            variant="primary"
                            size="sm"
                            disabled={selectedSlideIds.length === 0}
                            onClick={handleImport}
                            leftIcon={<Plus className="w-4 h-4" />}
                        >
                            {t('add_to_service', 'Add to Service')}
                        </Button>
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
};

export default PresentationImportModal;
