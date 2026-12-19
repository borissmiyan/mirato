import React from 'react';
import { getDefaultStore } from 'jotai';
import { liveBroadcastModeAtom } from '@/core/store/liveSyncAtoms';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { cn } from '@/core/utils/cn';
import { ISlide, ICanvasSlide, INestedSlide, IBlock, ITemplate, IPresentationFile } from '@/core/types';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { usePresenterStore } from '@/features/presenter/store/presenterStore';
import {
    ChevronRight, ChevronDown, ExternalLink, Link2
} from 'lucide-react';
import { CustomSlideStackIcon, Tooltip } from '@/shared/ui';
import SlideContentRenderer from '../slide-editor/SlideContentRenderer';
import { IpcService } from '@/core/services/ipcService';
import { getNestedPresentationFromMap } from './hooks/useExpandedPresentationsMap';

const MAX_NESTED_DEPTH = 6;

interface NestedPresentationTileProps {
    slide: ISlide;
    nestedPresentation: IPresentationFile;
    blocksMap: Map<string, IBlock>;
    templatesMap: Map<string, ITemplate>;
    presentationsMap: Map<string, IPresentationFile>;
    lang: string;
    previewSlideId: string | null;
    selectedPresentationId: string | null;
    onContextMenu: (e: React.MouseEvent, slideId: string, presentationId: string) => void;
    depth?: number;
    visitedIds?: ReadonlySet<string>;
}

/**
 * Renders the inline-expanded nested presentation content —
 * a bounding box with nested slide previews, recursive expansion for nested-in-nested
 * presentations, and an "Edit" button. Only renders when slide.isExpanded is true.
 */
const NestedPresentationTile: React.FC<NestedPresentationTileProps> = ({
    slide,
    nestedPresentation,
    blocksMap,
    templatesMap,
    presentationsMap,
    lang,
    previewSlideId,
    selectedPresentationId,
    onContextMenu,
    depth = 1,
    visitedIds,
}) => {
    const { t } = useTranslation();
    const {
        setPreviewSlide,
        setLiveSlide,
        setActivePresentation,
        setCachedNestedPresentation,
        toggleSlideExpansion,
        activePresentationId,
        navigationParentSlideId,
        liveSlideId,
        liveNavigationParentSlideId,
    } = usePresentationStore(
        useShallow(s => ({
            setPreviewSlide: s.setPreviewSlide,
            setLiveSlide: s.setLiveSlide,
            setActivePresentation: s.setActivePresentation,
            setCachedNestedPresentation: s.setCachedNestedPresentation,
            toggleSlideExpansion: s.toggleSlideExpansion,
            activePresentationId: s.activePresentationId,
            navigationParentSlideId: s.navigationParentSlideId,
            liveSlideId: s.liveSlideId,
            liveNavigationParentSlideId: s.liveNavigationParentSlideId,
        }))
    );

    if (!slide.isExpanded) return null;

    const currentVisited = new Set(visitedIds ?? []);
    if (activePresentationId) currentVisited.add(activePresentationId);
    currentVisited.add(nestedPresentation.id);

    const isNestedLive = Boolean(liveSlideId) && (
        liveNavigationParentSlideId === slide.id ||
        (!liveNavigationParentSlideId && nestedPresentation.slides.some(s => s.id === liveSlideId))
    );

    const isHymn = Boolean(
        nestedPresentation.hymnalId || 
        nestedPresentation.metadata?.isHymn || 
        nestedPresentation.metadata?.hymnOrder
    );
    const isLinked = slide.type === 'normal' && Boolean((slide as ICanvasSlide).linkedPresentationId);

    return (
        <div data-parent-id={slide.id} className="relative z-0 flex items-center gap-2 px-2 bg-white/2 rounded-[14px] border border-white/5 py-3 animate-nested-unfold">
            {/* Left accent bar */}
            <div className={cn(
                'w-1 h-12 rounded-full shrink-0',
                isHymn ? 'bg-amber-400/40' : (isLinked ? 'bg-accent/30' : 'bg-orange-500/20')
            )} />

            <div className="flex items-center gap-2.5">
                {nestedPresentation.slides.map((nestedSlide, idx) => {
                    const childMasterPresId = nestedSlide.type === 'normal'
                        ? (nestedSlide as ICanvasSlide).masterPresentationId
                        : (nestedSlide.type === 'nested' ? (nestedSlide as INestedSlide).presentationId : undefined);
                    const childNestedPres = (childMasterPresId && depth < MAX_NESTED_DEPTH && !currentVisited.has(childMasterPresId))
                        ? getNestedPresentationFromMap(presentationsMap, nestedSlide.id, childMasterPresId)
                        : null;
                    const isChildMaster = Boolean(childMasterPresId);
                    const previewSourceSlide = (isChildMaster && childNestedPres?.slides?.length)
                        ? childNestedPres.slides[0]
                        : nestedSlide;

                    const nb = blocksMap.get(previewSourceSlide.blockId);
                    const nt = templatesMap.get(previewSourceSlide.templateId);
                    const isNSel = previewSlideId === nestedSlide.id
                        && selectedPresentationId === nestedPresentation.id
                        && (!navigationParentSlideId || navigationParentSlideId === slide.id);
                    const isChildLive = Boolean(
                        isChildMaster &&
                        liveSlideId &&
                        (liveNavigationParentSlideId === nestedSlide.id || childNestedPres?.slides.some(s => s.id === liveSlideId))
                    );
                    const isNLive = (isNestedLive && liveSlideId === nestedSlide.id) || isChildLive;

                    return (
                        <React.Fragment key={nestedSlide.id}>
                            <div
                                data-slide-id={nestedSlide.id}
                                onClick={async () => {
                                    setCachedNestedPresentation(slide.id, nestedPresentation);
                                    setCachedNestedPresentation(nestedPresentation.id, nestedPresentation);
                                    if (isChildMaster && childNestedPres?.slides?.length) {
                                        const firstChild = childNestedPres.slides[0];
                                        setCachedNestedPresentation(nestedSlide.id, childNestedPres);
                                        setCachedNestedPresentation(childNestedPres.id, childNestedPres);
                                        await setPreviewSlide(firstChild.id, childNestedPres.id, activePresentationId || undefined, nestedSlide.id, nestedPresentation.id);
                                        const broadcastMode = getDefaultStore().get(liveBroadcastModeAtom);
                                        if ((isNestedLive || isChildLive) && broadcastMode !== 'scripture') {
                                            setLiveSlide(firstChild.id, childNestedPres.id, activePresentationId || undefined, nestedSlide.id, nestedPresentation.id);
                                        }
                                        return;
                                    }
                                    await setPreviewSlide(nestedSlide.id, nestedPresentation.id, activePresentationId || undefined, slide.id);
                                    // A running nested presentation cannot detach on click: switching slides inside it updates live immediately
                                    const broadcastMode = getDefaultStore().get(liveBroadcastModeAtom);
                                    if (isNestedLive && broadcastMode !== 'scripture') {
                                        setLiveSlide(
                                            nestedSlide.id,
                                            nestedPresentation.id,
                                            activePresentationId || undefined,
                                            slide.id,
                                            activePresentationId || undefined
                                        );
                                    }
                                }}
                                onContextMenu={(e) => {
                                    e.preventDefault();
                                    onContextMenu(e, nestedSlide.id, nestedPresentation.id);
                                }}
                                onDoubleClick={async () => {
                                    getDefaultStore().set(liveBroadcastModeAtom, 'presentation');
                                    setCachedNestedPresentation(slide.id, nestedPresentation);
                                    setCachedNestedPresentation(nestedPresentation.id, nestedPresentation);
                                    if (isChildMaster && childNestedPres?.slides?.length) {
                                        const firstChild = childNestedPres.slides[0];
                                        setCachedNestedPresentation(nestedSlide.id, childNestedPres);
                                        setCachedNestedPresentation(childNestedPres.id, childNestedPres);
                                        await setPreviewSlide(firstChild.id, childNestedPres.id, activePresentationId || undefined, nestedSlide.id, nestedPresentation.id);
                                        setLiveSlide(firstChild.id, childNestedPres.id, activePresentationId || undefined, nestedSlide.id, nestedPresentation.id);
                                    } else {
                                        await setPreviewSlide(nestedSlide.id, nestedPresentation.id, activePresentationId || undefined, slide.id);
                                        setLiveSlide(
                                            nestedSlide.id,
                                            nestedPresentation.id,
                                            activePresentationId || undefined,
                                            slide.id,
                                            activePresentationId || undefined
                                        );
                                    }

                                    if (IpcService.isElectron()) {
                                        const displaySettings = usePresenterStore.getState().settings.display;
                                        await IpcService.invoke('open-projector', displaySettings);
                                    }
                                }}
                                className={cn(
                                    'group/nested relative shrink-0 w-24 aspect-video rounded-[10px] border transition-all cursor-pointer overflow-hidden',
                                    isNLive
                                        ? 'border-red-500/80 ring-1 ring-red-500/30 scale-105 z-10'
                                        : isNSel
                                            ? 'border-accent ring-1 ring-accent/30 scale-105 z-10'
                                            : isChildMaster
                                                ? 'border-amber-500/35 hover:border-amber-400/60 bg-stone-900/60'
                                                : 'border-white/5 hover:border-white/20 bg-stone-900/50'
                                )}
                            >
                                <SlideContentRenderer
                                    template={nt}
                                    block={nb}
                                    variables={(previewSourceSlide as ICanvasSlide).content?.variables || {}}
                                    lang={lang}
                                    isPreview={true}
                                    scale={96 / 1920}
                                    canvasItems={(previewSourceSlide as ICanvasSlide).content?.canvasItems || []}
                                    slide={previewSourceSlide}
                                    slideId={previewSourceSlide.id}
                                />

                                {/* Slide number badge */}
                                <div className="absolute top-1 left-1 px-1 py-0.5 rounded-[5px] bg-black/40 text-[6px] font-black text-stone-500">
                                    {idx + 1}
                                </div>

                                {/* Live indicator dot */}
                                {isNLive && (
                                    <div className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-red-500 z-20" />
                                )}

                                {/* Nested-in-nested indicator + expand/collapse button */}
                                {isChildMaster && childNestedPres && (
                                    <>
                                        <div className="absolute bottom-1 left-1 right-6 z-20 flex items-center gap-1 px-1 py-0.5 rounded-[5px] bg-black/70 text-[7px] font-bold text-amber-300 truncate pointer-events-none">
                                            <CustomSlideStackIcon className="w-2.5 h-2.5 shrink-0 text-amber-400" />
                                            <span className="truncate">{childNestedPres.name}</span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                void toggleSlideExpansion(nestedSlide.id, nestedPresentation.id);
                                            }}
                                            onDoubleClick={(e) => e.stopPropagation()}
                                            className="absolute bottom-1 right-1 z-30 w-4 h-4 rounded-[5px] bg-black/75 hover:bg-accent text-stone-200 hover:text-accent-foreground flex items-center justify-center transition-colors cursor-pointer"
                                            title={nestedSlide.isExpanded
                                                ? t('collapse_nested', 'Свернуть вложенную презентацию')
                                                : t('expand_nested', 'Развернуть вложенную презентацию')}
                                            aria-label={nestedSlide.isExpanded
                                                ? t('collapse_nested', 'Свернуть вложенную презентацию')
                                                : t('expand_nested', 'Развернуть вложенную презентацию')}
                                        >
                                            {nestedSlide.isExpanded
                                                ? <ChevronDown className="w-2.5 h-2.5" />
                                                : <ChevronRight className="w-2.5 h-2.5" />}
                                        </button>
                                    </>
                                )}

                                {/* Linked indicator */}
                                {!isChildMaster && isLinked && idx === 0 && (
                                    <div className="absolute bottom-1 right-1 z-20">
                                        <Tooltip
                                            content={
                                                isHymn
                                                    ? t('linked_hymn_tooltip', 'Связано со сборником гимнов')
                                                    : t('linked_presentation_tooltip', 'Связано с оригиналом в библиотеке')
                                            }
                                            position="top"
                                        >
                                            <div className="px-1 py-0.5 rounded-[5px] bg-accent/20 border border-accent/20">
                                                <Link2 className="w-2 h-2 text-accent" />
                                            </div>
                                        </Tooltip>
                                    </div>
                                )}
                            </div>

                            {/* Recursive inline expansion for nested presentations inside nested presentations */}
                            {isChildMaster && nestedSlide.isExpanded && childNestedPres && (
                                <MemoizedNestedPresentationTile
                                    slide={nestedSlide}
                                    nestedPresentation={childNestedPres}
                                    blocksMap={blocksMap}
                                    templatesMap={templatesMap}
                                    presentationsMap={presentationsMap}
                                    lang={lang}
                                    previewSlideId={previewSlideId}
                                    selectedPresentationId={selectedPresentationId}
                                    onContextMenu={onContextMenu}
                                    depth={depth + 1}
                                    visitedIds={currentVisited}
                                />
                            )}
                        </React.Fragment>
                    );
                })}

                {/* Edit Nested Button - hidden for hymns (read-only) */}
                {!isHymn && (
                    <button
                        type="button"
                        onClick={() => setActivePresentation(nestedPresentation.id)}
                        className="w-10 aspect-video rounded-xl border border-dashed border-white/10 flex flex-col items-center justify-center gap-1 hover:border-accent/40 hover:bg-accent/5 transition-all group cursor-pointer apple-press"
                        title={t('edit_nested_presentation', 'Open for full editing')}
                        aria-label={t('edit_nested_presentation', 'Open for full editing')}
                    >
                        <ExternalLink className="w-3 h-3 text-stone-600 group-hover:text-accent" />
                        <span className="text-[6px] font-bold text-stone-700 uppercase group-hover:text-accent/70">
                            {t('edit', 'Edit')}
                        </span>
                    </button>
                )}
            </div>

            {/* Right accent bar */}
            <div className={cn(
                'w-1 h-12 rounded-full shrink-0',
                isHymn ? 'bg-amber-400/40' : (isLinked ? 'bg-accent/30' : 'bg-orange-500/20')
            )} />
        </div>
    );
};

const MemoizedNestedPresentationTile = React.memo(NestedPresentationTile);
export default MemoizedNestedPresentationTile;
