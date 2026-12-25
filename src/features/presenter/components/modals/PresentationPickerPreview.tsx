import React from 'react';
import { useTranslation } from 'react-i18next';
import { Monitor } from 'lucide-react';
import { ISlide, ICanvasSlide, IPresentationFile, IAudioScope, ITemplate, IBlock } from '@/core/types';
import { cn } from '@/core/utils/cn';
import SlideContentRenderer from '../slide-editor/SlideContentRenderer';
import { useContainFit } from '@/core/hooks/useContainFit';
import TrackContainer from '../timeline/TrackContainer';
import { CustomSlideStackIcon } from '@/shared/ui';
import { ModalAudioScope } from './ModalAudioScope';

export interface PickerTimelineItem {
    id: string;
    width: number;
    x: number;
    type: 'slide';
    slide: ISlide;
}

interface PresentationPickerPreviewProps {
    activePresentation: IPresentationFile | null;
    currentPreviewSlide: ISlide | undefined;
    templatesMap: Map<string, ITemplate>;
    blocksMap: Map<string, IBlock>;
    lang: string;
}

export const PresentationPickerPreview: React.FC<PresentationPickerPreviewProps> = ({
    activePresentation,
    currentPreviewSlide,
    templatesMap,
    blocksMap,
    lang,
}) => {
    const { t } = useTranslation();
    const { width: fitWidth, height: fitHeight, containerRef } = useContainFit(16 / 9, 32);

    const w = fitWidth || 800;
    const h = fitHeight || Math.round(w / (16 / 9));

    return (
        <div
            ref={containerRef}
            className="flex-1 min-w-0 flex flex-col items-center justify-center relative overflow-hidden group/main-preview p-6 min-h-0"
        >
            {!activePresentation ? (
                <div className="text-stone-600 flex flex-col items-center gap-4">
                    <div className="w-16 h-16 rounded-2xl bg-white/[0.03] flex items-center justify-center border border-white/5">
                        <CustomSlideStackIcon className="w-8 h-8 opacity-30" />
                    </div>
                    <p className="text-xs font-semibold uppercase tracking-widest opacity-40">
                        {t('select_to_preview', 'Выберите презентацию')}
                    </p>
                </div>
            ) : currentPreviewSlide ? (
                <div
                    className="relative shadow-[0_24px_70px_rgba(0,0,0,0.75)] rounded-xl overflow-hidden border border-white/10 shrink-0 pointer-events-none"
                    style={{ width: w, height: h }}
                >
                    <SlideContentRenderer
                        template={templatesMap.get(currentPreviewSlide.templateId)}
                        block={blocksMap.get(currentPreviewSlide.blockId)}
                        variables={currentPreviewSlide.type === 'normal' ? (currentPreviewSlide as ICanvasSlide).content?.variables : undefined}
                        lang={lang}
                        backgroundOverride={currentPreviewSlide.type === 'normal' ? (currentPreviewSlide as ICanvasSlide).backgroundOverride : undefined}
                        canvasItems={currentPreviewSlide.type === 'normal' ? (currentPreviewSlide as ICanvasSlide).content?.canvasItems : []}
                        slide={currentPreviewSlide}
                        scale={w / 1920}
                    />
                </div>
            ) : (
                <div className="text-stone-600 flex flex-col items-center gap-4 animate-pulse">
                    <div className="w-16 h-16 rounded-2xl bg-white/[0.03] flex items-center justify-center border border-white/5">
                        <Monitor className="w-8 h-8 opacity-30" />
                    </div>
                    <p className="text-xs font-semibold uppercase tracking-widest opacity-40">
                        {t('preparing_preview', 'Подготовка превью...')}
                    </p>
                </div>
            )}
        </div>
    );
};

interface PresentationPickerTrayProps {
    visualTimeline: PickerTimelineItem[];
    allScopes: Array<{ scope: IAudioScope; startIdx: number; endIdx: number }>;
    templatesMap: Map<string, ITemplate>;
    blocksMap: Map<string, IBlock>;
    previewSlideId: string | null;
    lang: string;
    onSelectPreviewSlide: (id: string) => void;
}

export const PresentationPickerTray: React.FC<PresentationPickerTrayProps> = ({
    visualTimeline,
    allScopes,
    templatesMap,
    blocksMap,
    previewSlideId,
    lang,
    onSelectPreviewSlide,
}) => (
    <div className="shrink-0 bg-[var(--surface-panel)] border-t border-white/[0.06] flex flex-col">
        <TrackContainer className="px-6">
            <div className="flex flex-col min-w-full py-3.5 gap-2">
                <div className="flex gap-2.5 relative h-[68px]">
                    {visualTimeline.map((item, index) => {
                        const slide = item.slide;
                        const template = templatesMap.get(slide.templateId);
                        const block = blocksMap.get(slide.blockId);
                        const isCurrent = previewSlideId === slide.id;

                        return (
                            <button
                                type="button"
                                key={slide.id}
                                data-slide-id={slide.id}
                                onClick={() => onSelectPreviewSlide(slide.id)}
                                className={cn(
                                    'relative h-[68px] aspect-video rounded-lg border overflow-hidden shrink-0 transition-all cursor-pointer group apple-press',
                                    isCurrent
                                        ? 'border-accent ring-2 ring-accent/30 shadow-lg shadow-black/50'
                                        : 'border-white/10 hover:border-white/25 opacity-65 hover:opacity-100 bg-black'
                                )}
                                style={{ width: item.width }}
                            >
                                <div className="absolute inset-0 pointer-events-none overflow-hidden">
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

                                <div className={cn(
                                    'absolute top-1 right-1 px-1.5 py-0.5 rounded text-[9px] font-bold z-10 tabular-nums leading-none',
                                    isCurrent
                                        ? 'bg-accent text-stone-950'
                                        : 'bg-black/70 text-stone-300 border border-white/10'
                                )}>
                                    {(slide.order || index) + 1}
                                </div>
                            </button>
                        );
                    })}
                </div>

                {allScopes.length > 0 && (
                    <div className="flex relative h-10 bg-purple-500/[0.06] rounded-lg border border-purple-500/15">
                        {allScopes.map(({ scope, startIdx, endIdx }) => (
                            <ModalAudioScope
                                key={scope.id}
                                scope={scope}
                                startIdx={startIdx}
                                endIdx={endIdx}
                                visualTimeline={visualTimeline}
                            />
                        ))}
                    </div>
                )}
            </div>
        </TrackContainer>
    </div>
);
