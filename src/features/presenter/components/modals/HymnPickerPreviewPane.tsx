import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Palette } from 'lucide-react';
import { ISlide, IHymnSlide, IPresentationFile, IHymnTheme } from '@/core/types';
import { SOURCE_THEME_ID } from '@/core/types/hymn';
import { DEFAULT_HYMN_THEME } from '@/features/hymns/services/hymnThemeService';
import { getHymnThemeSwatchBackground } from '@/features/hymns/services/hymnThemeConstants';
import { useContainFit } from '@/core/hooks/useContainFit';
import { HymnSlideRenderer } from '@/features/presenter/components/display/HymnSlideRenderer';
import { DropdownOption } from '@/shared/ui/DropdownSelector';
import { CustomHymnStackIcon } from '@/shared/ui';
import { cn } from '@/core/utils/cn';

export function buildHymnThemeDropdownOptions(
    rawThemes: IHymnTheme[] | undefined,
    isRu: boolean,
    t: (key: string, defaultValue: string) => string
): DropdownOption[] {
    const dbDefault = (rawThemes || []).find(th => !!th.isDefault) || DEFAULT_HYMN_THEME;
    const renderSwatch = (bg: string, color: string, fontFamily?: string) => (
        <span
            className="w-5 h-5 rounded-md border border-white/15 flex items-center justify-center text-[10px] font-bold shrink-0 leading-none"
            style={{ background: bg, color, fontFamily }}
        >
            {t('font_preview_char', 'A')}
        </span>
    );

    const list: DropdownOption[] = [
        {
            value: 'default',
            label: (isRu && dbDefault.nameRu ? dbDefault.nameRu : dbDefault.name) || t('default_theme', 'По умолчанию'),
            icon: renderSwatch(
                getHymnThemeSwatchBackground(dbDefault),
                dbDefault.textStyle?.color || '#FFFFFF',
                dbDefault.textStyle?.fontFamily
            )
        },
        {
            value: SOURCE_THEME_ID,
            label: t('source_theme', 'Оригинал'),
            icon: <Palette className="w-4 h-4 text-purple-400" />
        }
    ];

    (rawThemes || []).forEach(th => {
        if (th.isDefault) return;
        list.push({
            value: th.id,
            label: isRu && th.nameRu ? th.nameRu : th.name,
            keywords: `${th.name} ${th.nameRu || ''} ${th.textStyle?.fontFamily || ''}`,
            icon: renderSwatch(
                getHymnThemeSwatchBackground(th),
                th.textStyle?.color || '#FFFFFF',
                th.textStyle?.fontFamily
            )
        });
    });

    return list;
}

interface HymnPickerPreviewProps {
    activeHymnPres: IPresentationFile | null;
    previewHymnSlide: IHymnSlide | null;
    resolvedPreviewTheme: IHymnTheme | null;
}

export const HymnPickerPreview: React.FC<HymnPickerPreviewProps> = ({
    activeHymnPres,
    previewHymnSlide,
    resolvedPreviewTheme,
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
            {!activeHymnPres || !previewHymnSlide ? (
                <div className="text-stone-600 flex flex-col items-center gap-4">
                    <div className="w-16 h-16 rounded-2xl bg-white/[0.03] flex items-center justify-center border border-white/5">
                        <CustomHymnStackIcon className="w-8 h-8 opacity-30" />
                    </div>
                    <p className="text-xs font-semibold uppercase tracking-widest opacity-40">
                        {t('select_hymn_to_preview', 'Выберите гимн для просмотра')}
                    </p>
                </div>
            ) : (
                <div
                    className="relative shadow-[0_24px_70px_rgba(0,0,0,0.75)] rounded-xl overflow-hidden border border-white/10 shrink-0"
                    style={{ width: w, height: h }}
                >
                    <HymnSlideRenderer
                        slide={previewHymnSlide}
                        scale={w / 1920}
                        sourcePresentation={activeHymnPres}
                        themeOverride={resolvedPreviewTheme}
                    />
                </div>
            )}
        </div>
    );
};

interface HymnPickerSlideTrayProps {
    verses: ISlide[];
    activeHymnPres: IPresentationFile;
    selectedVerseIndex: number;
    selectedThemeId: string;
    resolvedPreviewTheme: IHymnTheme | null;
    onSelectVerseIndex: (index: number) => void;
}

export const HymnPickerSlideTray: React.FC<HymnPickerSlideTrayProps> = ({
    verses,
    activeHymnPres,
    selectedVerseIndex,
    selectedThemeId,
    resolvedPreviewTheme,
    onSelectVerseIndex,
}) => {
    const trayRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const container = trayRef.current;
        if (!container) return;
        const activeEl = container.querySelector<HTMLElement>(`[data-tray-slide-index="${selectedVerseIndex}"]`);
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
    }, [selectedVerseIndex, activeHymnPres.id]);

    return (
        <div
            ref={trayRef}
            className="h-[100px] shrink-0 bg-[var(--surface-panel)] border-t border-white/[0.06] flex items-center px-6 gap-2.5 overflow-x-auto no-scrollbar"
        >
            {verses.map((verse, index) => {
                const isCurrent = selectedVerseIndex === index;
                const miniSlide: IHymnSlide = {
                    id: verse.id,
                    type: 'hymn',
                    order: index,
                    blockId: 'default',
                    templateId: '',
                    hymnPresentationId: activeHymnPres.id,
                    sourceSlideId: verse.id,
                    themeId: selectedThemeId || 'default',
                    duration: 0,
                    transition: { type: 'none', duration: 0.5 }
                };
                return (
                    <button
                        key={verse.id}
                        type="button"
                        data-tray-slide-index={index}
                        onClick={() => onSelectVerseIndex(index)}
                        className={cn(
                            "relative h-[68px] aspect-video rounded-lg border overflow-hidden shrink-0 transition-all cursor-pointer group apple-press",
                            isCurrent
                                ? "border-accent ring-2 ring-accent/30 shadow-lg shadow-black/50"
                                : "border-white/10 hover:border-white/25 opacity-65 hover:opacity-100 bg-black"
                        )}
                    >
                        <div className="absolute inset-0 pointer-events-none overflow-hidden">
                            <HymnSlideRenderer
                                slide={miniSlide}
                                scale={121 / 1920}
                                sourcePresentation={activeHymnPres}
                                themeOverride={resolvedPreviewTheme}
                            />
                        </div>
                        <div className={cn(
                            "absolute top-1 right-1 px-1.5 py-0.5 rounded text-[9px] font-bold z-10 tabular-nums leading-none",
                            isCurrent ? "bg-accent text-stone-950" : "bg-black/70 text-stone-300 border border-white/10"
                        )}>
                            {index + 1}
                        </div>
                    </button>
                );
            })}
        </div>
    );
};
