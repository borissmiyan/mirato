// @harness-ignore: touch-target (desktop-only compact toolbar/panel control)
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Music, Monitor } from 'lucide-react';
import { ISlide, ICanvasSlide, ITemplate, IBlock } from '@/core/types';
import { cn } from '@/core/utils/cn';
import SlideContentRenderer from '../slide-editor/SlideContentRenderer';
import TrackContainer from '../timeline/TrackContainer';
import { Badge } from '@/shared/ui';

export interface ImportTimelineItem {
    id: string;
    width: number;
    x: number;
    type: 'slide';
    slide: ISlide;
}

export interface ImportAudioScopeEntry {
    scope: { fileName?: string; fileId: string; id: string };
    startIdx: number;
    endIdx: number;
}

interface ModalAudioScopeProps {
    scope: { fileName?: string; fileId: string; id: string };
    startIdx: number;
    endIdx: number;
    visualTimeline: Array<{ x: number; width: number }>;
}

const ModalAudioScope: React.FC<ModalAudioScopeProps> = ({ scope, startIdx, endIdx, visualTimeline }) => {
    const left = visualTimeline[startIdx]?.x || 0;
    const right = visualTimeline[endIdx] ? (visualTimeline[endIdx].x + visualTimeline[endIdx].width) : left;
    const width = right - left;

    if (width <= 0) return null;

    return (
        <div
            className="absolute top-0 h-10 bg-purple-500/20 border border-purple-500/30 rounded-xl flex items-center px-3 overflow-hidden shadow-lg shadow-purple-500/5 animate-in fade-in zoom-in-95 duration-300"
            style={{ left, width, marginTop: '8px' }}
        >
            <Music className="w-3.5 h-3.5 text-purple-400 mr-2 shrink-0" />
            <span className="text-[10px] font-black text-purple-100 truncate uppercase tracking-wider">
                {scope.fileName || 'Audio Track'}
            </span>
        </div>
    );
};

interface PresentationImportTimelineProps {
    slidesCount: number;
    visualTimeline: ImportTimelineItem[];
    allScopes: ImportAudioScopeEntry[];
    templatesMap: Map<string, ITemplate>;
    blocksMap: Map<string, IBlock>;
    selectedSlideIds: string[];
    previewSlideId: string | null;
    lang: string;
    onSelectPreviewSlide: (id: string) => void;
    onToggleSlideSelection: (id: string) => void;
}

export const PresentationImportTimeline: React.FC<PresentationImportTimelineProps> = ({
    slidesCount,
    visualTimeline,
    allScopes,
    templatesMap,
    blocksMap,
    selectedSlideIds,
    previewSlideId,
    lang,
    onSelectPreviewSlide,
    onToggleSlideSelection,
}) => {
    const { t } = useTranslation();

    return (
        <div className="h-[240px] shrink-0 bg-stone-950 border-t border-white/10 flex flex-col relative shadow-[0_-20px_50px_rgba(0,0,0,0.4)] z-10">
            <div className="px-6 py-2.5 border-b border-white/5 flex items-center justify-between bg-stone-900">
                <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">
                        {t('timeline', 'Timeline')}
                    </span>
                    <div className="w-px h-3 bg-white/10" />
                    <Badge variant="secondary" size="xs">
                        {t('slide_units_count', { count: slidesCount, defaultValue: '{{count}} Units' })}
                    </Badge>
                </div>
            </div>

            <div className="flex-1 relative flex">
                {/* Track Names */}
                <div className="w-16 shrink-0 border-r border-white/5 bg-stone-900 flex flex-col z-20">
                    <div className="h-[104px] flex flex-col items-center justify-center gap-1 opacity-50">
                        <Monitor className="w-4 h-4 text-stone-400" />
                        <span className="text-[7px] font-bold uppercase tracking-widest text-stone-400">
                            {t('slides', 'Slides')}
                        </span>
                    </div>
                    <div className="h-14 border-t border-white/5 flex flex-col items-center justify-center gap-1 bg-purple-500/5 opacity-60">
                        <Music className="w-3 h-3 text-purple-400" />
                        <span className="text-[7px] font-bold uppercase tracking-widest text-purple-400">
                            {t('audio', 'Audio')}
                        </span>
                    </div>
                </div>

                <div className="flex-1 overflow-hidden relative min-w-0">
                    <TrackContainer className="px-8">
                        <div className="flex flex-col min-w-full py-4 gap-2">
                            {/* Slides Lane */}
                            <div className="flex gap-3 relative h-24">
                                {visualTimeline.map((item, index) => {
                                    const slide = item.slide;
                                    const template = templatesMap.get(slide.templateId);
                                    const block = blocksMap.get(slide.blockId);
                                    const isSelected = selectedSlideIds.includes(slide.id);
                                    const isCurrent = previewSlideId === slide.id;

                                    return (
                                        <div
                                            key={slide.id}
                                            data-slide-id={slide.id}
                                            className={cn(
                                                "group relative shrink-0 rounded-2xl border-2 transition-all cursor-pointer overflow-hidden leading-none select-none active:scale-[0.98] will-change-transform",
                                                isCurrent
                                                    ? "border-accent ring-4 ring-accent/15 scale-105 z-10 shadow-xl shadow-accent/10"
                                                    : "border-white/5 hover:border-white/20 bg-stone-900"
                                            )}
                                            style={{ width: item.width }}
                                            onClick={() => onSelectPreviewSlide(slide.id)}
                                        >
                                            <div className="absolute inset-0 z-0">
                                                <SlideContentRenderer
                                                    template={template}
                                                    block={block}
                                                    variables={slide.type === 'normal' ? (slide as ICanvasSlide).content?.variables : undefined}
                                                    lang={lang}
                                                    isPreview={true}
                                                    scale={item.width / 1920}
                                                    backgroundOverride={slide.type === 'normal' ? (slide as ICanvasSlide).backgroundOverride : undefined}
                                                    canvasItems={slide.type === 'normal' ? (slide as ICanvasSlide).content?.canvasItems : []}
                                                    slide={slide}
                                                />
                                            </div>

                                            {/* Checkbox Overlay */}
                                            <div className="absolute top-1.5 left-1.5 z-20">
                                                <button
                                                    type="button"
                                                    aria-label={t('toggle_slide_selection', 'Toggle slide selection')}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        onToggleSlideSelection(slide.id);
                                                    }}
                                                    className={cn(
                                                        "w-5 h-5 rounded-xl border flex items-center justify-center transition-all shadow-md cursor-pointer",
                                                        isSelected
                                                            ? "bg-accent border-accent text-accent-foreground"
                                                            : "bg-black/50 border-white/20 text-transparent hover:border-accent"
                                                    )}
                                                >
                                                    <Check className={cn("w-3.5 h-3.5 transition-all", isSelected ? "opacity-100" : "opacity-0")} />
                                                </button>
                                            </div>

                                            <div className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-xl bg-stone-950 border border-white/10 text-[8px] font-bold text-stone-300 z-10 tracking-widest">
                                                {(slide.order || index) + 1}
                                            </div>

                                            <div className="absolute inset-x-0 bottom-0 h-8 bg-linear-to-t from-black/80 to-transparent z-10 p-2 flex flex-col justify-end">
                                                <p className="text-[8px] font-bold text-white/90 uppercase truncate">
                                                    {(slide.type === 'normal' ? (slide as ICanvasSlide).content?.variables?.title : undefined) || `${t('slide', 'Slide')} ${index + 1}`}
                                                </p>
                                            </div>

                                            <div className={cn(
                                                "absolute inset-0 bg-accent/5 transition-opacity duration-200 pointer-events-none",
                                                isCurrent ? "opacity-100" : "opacity-0"
                                            )} />
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Audio Lane */}
                            <div className="flex relative h-14 bg-purple-500/5 rounded-2xl border border-purple-500/5 mt-1">
                                {allScopes.map(({ scope, startIdx, endIdx }) => (
                                    <ModalAudioScope
                                        key={scope.id}
                                        scope={scope}
                                        startIdx={startIdx}
                                        endIdx={endIdx}
                                        visualTimeline={visualTimeline}
                                    />
                                ))}
                                {allScopes.length === 0 && (
                                    <div className="absolute inset-0 flex items-center justify-center opacity-30">
                                        <span className="text-[9px] text-stone-500 font-bold uppercase tracking-widest">
                                            {t('no_audio_tracks', 'No Audio Tracks')}
                                        </span>
                                    </div>
                                )}
                            </div>
                        </div>
                    </TrackContainer>
                </div>
            </div>
        </div>
    );
};
