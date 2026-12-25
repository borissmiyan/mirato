import React from 'react';
import { ISlide, ICanvasSlide } from '@/core/types/presentation';
import { ICanvasItem } from '@/core/types/canvas';
import { PresenterSettings } from '@/core/types/settings';
import { Verse } from '@/core/types/bible';
import { VerseDisplay } from '@/features/presenter/components/bible/VerseDisplay';
import { ParallelVerseDisplay } from '@/features/presenter/components/bible/ParallelVerseDisplay';
import CanvasItemView from './CanvasItemView';
import { MaskGroupRenderer } from './renderers/MaskGroupRenderer';
import { BooleanGroupRenderer } from './renderers/BooleanGroupRenderer';
import { partitionMaskedItems } from '@/core/utils/canvasMasks';
import { partitionBooleanGroups } from '@/core/utils/canvasBooleanGroups';

interface SlideBibleOverlayProps {
    slide?: ISlide | null;
    slideId?: string;
    variables: Record<string, string | number>;
    settings: PresenterSettings;
}

export const SlideBibleOverlay: React.FC<SlideBibleOverlayProps> = ({
    slide,
    slideId,
    variables,
    settings,
}) => {
    const slideVars = slide?.type === 'normal' ? (slide as ICanvasSlide).content?.variables : undefined;
    const hasParallel = !!variables.secondTranslationId && !!variables.secondVerseText;
    const primaryVerse: Verse = {
        id: Number(slideId || slide?.id || 0),
        bookId: (variables.bookId as string) || (slideVars?.bookId as string) || 'GEN',
        chapter: Number(variables.chapter || slideVars?.chapter || 1),
        verseNumber: Number(variables.verseStart || slideVars?.verseStart || 1),
        text: (variables.content as string) || (slideVars?.content as string) || '',
        translationId: (variables.translationId as string) || (slideVars?.translationId as string) || 'KJV',
    };

    return (
        <div className="absolute inset-0 z-10 w-full h-full pointer-events-none overflow-hidden">
            {hasParallel ? (
                <ParallelVerseDisplay
                    verse1={primaryVerse}
                    verse2={{
                        ...primaryVerse,
                        translationId: variables.secondTranslationId as string,
                        text: variables.secondVerseText as string,
                    }}
                    autoFit={true}
                    settings={settings}
                    className="w-full h-full"
                />
            ) : (
                <VerseDisplay
                    verse={primaryVerse}
                    autoFit={true}
                    settings={settings}
                    className="w-full h-full"
                    showReference={true}
                />
            )}
        </div>
    );
};

interface SlideCanvasItemsOverlayProps {
    items: ICanvasItem[];
    isPreview: boolean;
}

export const SlideCanvasItemsOverlay: React.FC<SlideCanvasItemsOverlayProps> = ({ items, isPreview }) => {
    const sortedItems = [...items].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
    const { regularItems: unmasked, maskGroups } = partitionMaskedItems(sortedItems.filter((ci) => ci.visible !== false));
    const { regularItems, booleanGroups } = partitionBooleanGroups(unmasked);

    return (
        <div className="absolute inset-0 z-20 pointer-events-none overflow-visible">
            <MaskGroupRenderer maskGroups={maskGroups} isPreview={isPreview} />
            <BooleanGroupRenderer booleanGroups={booleanGroups} isPreview={isPreview} />
            {regularItems.map((item) => {
                const isAutoWidth = item.type === 'text' && item.text?.resizingMode === 'auto-width';
                const isAutoHeight = item.type === 'text' && item.text?.resizingMode === 'auto-height';

                return (
                    <div
                        key={item.id}
                        className="absolute overflow-visible"
                        style={{
                            left: `${item.x}%`,
                            top: `${item.y}%`,
                            width: isAutoWidth ? 'max-content' : `${item.width}%`,
                            height: (isAutoWidth || isAutoHeight) ? 'max-content' : `${item.height}%`,
                            zIndex: item.zIndex,
                            transform: `translate(-${item.pivotX ?? 50}%, -${item.pivotY ?? 50}%) rotate(${item.rotation || 0}deg) scale(${item.scale || 1})`,
                            transformOrigin: `${item.pivotX ?? 50}% ${item.pivotY ?? 50}%`,
                        }}
                    >
                        <CanvasItemView item={item} isPreview={isPreview} />
                    </div>
                );
            })}
        </div>
    );
};
