import React from 'react';
import { useTranslation } from 'react-i18next';
import { usePresenterStore, DEFAULT_SETTINGS } from '@/features/presenter/store/presenterStore';
import { useShallow } from 'zustand/react/shallow';
import { cn } from '@/core/utils/cn';
import { Monitor, Tv, LayoutGrid, Eye, EyeOff, Minus, Plus } from 'lucide-react';
import { StageCardId } from '@/core/types';
import { IpcService } from '@/core/services/ipcService';
import { Switch, Slider, IconButton, Button } from '@/shared/ui';

const StageSettings: React.FC = () => {
    const { t } = useTranslation();
    const { settings, updateStageSettings } = usePresenterStore(useShallow((state) => ({
        settings: state.settings,
        updateStageSettings: state.updateStageSettings,
    })));

    const stage = settings.stage ?? DEFAULT_SETTINGS.stage;
    const isStageEnabled = stage.enabled ?? false;

    const handleToggleStageEnabled = async (nextEnabled: boolean) => {
        updateStageSettings({ enabled: nextEnabled });

        if (IpcService.isElectron()) {
            if (!nextEnabled) {
                await IpcService.invoke('close-stage');
            } else if (settings.display.stageDisplayId !== undefined) {
                await IpcService.invoke('open-stage', settings.display);
            }
        }
    };

    const toggleVisibility = (id: StageCardId) => {
        const newLayout = stage.layout.map((card) =>
            card.id === id ? { ...card, visible: !card.visible } : card,
        );
        updateStageSettings({ layout: newLayout });
    };

    const updateSpan = (id: StageCardId, w: number, h: number) => {
        const newLayout = stage.layout.map((card) =>
            card.id === id ? { ...card, w: Math.max(1, Math.min(12, w)), h: Math.max(1, Math.min(12, h)) } : card,
        );
        updateStageSettings({ layout: newLayout });
    };

    const getCardLabel = (id: StageCardId) => {
        switch (id) {
            case 'current': return t('stage_current_slide', 'Current Slide');
            case 'next': return t('stage_next_slide', 'Next Slide');
            case 'prev': return t('stage_prev_slide', 'Previous Slide');
            case 'sound': return t('stage_sound_card', 'Sound Card');
            default: return id;
        }
    };

    return (
        <div className="space-y-4">
            {/* Master Stage Display Toggle */}
            <section className="bg-[var(--surface-card)] rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className={cn(
                            'w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors',
                            isStageEnabled ? 'bg-accent text-accent-foreground' : 'bg-[var(--surface-well)] text-stone-400',
                        )}>
                            <Tv className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-sm font-bold text-stone-100 leading-tight">
                                {t('stage_enable_title', 'Stage Display')}
                            </h3>
                            <p className="text-xs text-stone-400 mt-0.5">
                                {t('stage_enable_desc', 'Enable dedicated confidence monitor / stage display for musicians and speakers')}
                            </p>
                        </div>
                    </div>

                    <Switch checked={isStageEnabled} onChange={handleToggleStageEnabled} size="md" />
                </div>

                {!isStageEnabled && (
                    <div className="p-3 rounded-lg bg-[var(--surface-well)] text-xs text-stone-400">
                        {t('stage_disabled_notice', 'Экран сцены отключён и не будет открываться во время эфира.')}
                    </div>
                )}

                {isStageEnabled && settings.display.stageDisplayId === undefined && (
                    <div className="p-3 rounded-lg bg-[var(--surface-well)] text-xs text-amber-400">
                        {t('stage_no_display_warning', 'Монитор для сцены не выбран. Выберите дисплей в разделе «Экраны».')}
                    </div>
                )}
            </section>

            {/* Grid Spacing & Radius */}
            <section className="bg-[var(--surface-card)] rounded-xl p-5 space-y-5">
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-[var(--surface-well)] flex items-center justify-center text-accent shrink-0">
                        <Monitor className="w-4 h-4" />
                    </div>
                    <h3 className="text-sm font-bold text-stone-100 leading-tight">
                        {t('stage_appearance', 'Appearance & Grid')}
                    </h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <Slider
                        label={t('grid_gap', 'Card Spacing')}
                        value={stage.gap}
                        min={0}
                        max={64}
                        step={4}
                        unit="px"
                        onChange={(val) => updateStageSettings({ gap: val })}
                    />
                    <Slider
                        label={t('corner_radius', 'Corner Radius')}
                        value={stage.cornerRadius}
                        min={0}
                        max={48}
                        step={4}
                        unit="px"
                        onChange={(val) => updateStageSettings({ cornerRadius: val })}
                    />
                </div>
            </section>

            {/* Layout Customizer */}
            <section className="bg-[var(--surface-card)] rounded-xl p-5 space-y-4">
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-[var(--surface-well)] flex items-center justify-center text-accent shrink-0">
                        <LayoutGrid className="w-4 h-4" />
                    </div>
                    <div>
                        <h3 className="text-sm font-bold text-stone-100 leading-tight">
                            {t('stage_layout', 'Bento Cards Configuration')}
                        </h3>
                        <p className="text-xs text-stone-400 mt-0.5">
                            {t('stage_layout_desc', 'Adjust the size and visibility of cards on the stage screen. The layout uses a 12x12 grid system.')}
                        </p>
                    </div>
                </div>

                <div className="space-y-2">
                    {stage.layout.map((card) => (
                        <div
                            key={card.id}
                            className={cn(
                                'flex flex-col md:flex-row md:items-center justify-between p-3.5 rounded-xl transition-colors',
                                card.visible ? 'bg-[var(--surface-well)]' : 'bg-[var(--surface-well)] opacity-50',
                            )}
                        >
                            <div className="flex items-center gap-3 mb-3 md:mb-0">
                                <IconButton
                                    icon={card.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                                    label={card.visible ? 'Hide Card' : 'Show Card'}
                                    variant={card.visible ? 'accent' : 'surface'}
                                    size="xs"
                                    onClick={() => toggleVisibility(card.id)}
                                />
                                <span className="text-sm font-semibold text-stone-200">{getCardLabel(card.id)}</span>
                            </div>

                            <div className="flex items-center gap-4">
                                <div className="flex items-center gap-2">
                                    <span className="text-[10px] text-stone-500 uppercase font-bold">W</span>
                                    <div className="flex items-center bg-[var(--surface-card)] rounded-lg p-1 gap-1">
                                        <Button
                                            variant="secondary"
                                            size="xs"
                                            square
                                            onClick={() => updateSpan(card.id, card.w - 1, card.h)}
                                            disabled={!card.visible || card.w <= 1}
                                            className="border-0 shadow-none bg-[var(--surface-well)] hover:bg-[var(--surface-card-hover)] text-stone-200"
                                        >
                                            <Minus className="w-3.5 h-3.5" />
                                        </Button>
                                        <span className="w-6 text-center text-xs font-semibold text-stone-100 tabular-nums">
                                            {card.w}
                                        </span>
                                        <Button
                                            variant="secondary"
                                            size="xs"
                                            square
                                            onClick={() => updateSpan(card.id, card.w + 1, card.h)}
                                            disabled={!card.visible || card.w >= 12}
                                            className="border-0 shadow-none bg-[var(--surface-well)] hover:bg-[var(--surface-card-hover)] text-stone-200"
                                        >
                                            <Plus className="w-3.5 h-3.5" />
                                        </Button>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="text-[10px] text-stone-500 uppercase font-bold">H</span>
                                    <div className="flex items-center bg-[var(--surface-card)] rounded-lg p-1 gap-1">
                                        <Button
                                            variant="secondary"
                                            size="xs"
                                            square
                                            onClick={() => updateSpan(card.id, card.w, card.h - 1)}
                                            disabled={!card.visible || card.h <= 1}
                                            className="border-0 shadow-none bg-[var(--surface-well)] hover:bg-[var(--surface-card-hover)] text-stone-200"
                                        >
                                            <Minus className="w-3.5 h-3.5" />
                                        </Button>
                                        <span className="w-6 text-center text-xs font-semibold text-stone-100 tabular-nums">
                                            {card.h}
                                        </span>
                                        <Button
                                            variant="secondary"
                                            size="xs"
                                            square
                                            onClick={() => updateSpan(card.id, card.w, card.h + 1)}
                                            disabled={!card.visible || card.h >= 12}
                                            className="border-0 shadow-none bg-[var(--surface-well)] hover:bg-[var(--surface-card-hover)] text-stone-200"
                                        >
                                            <Plus className="w-3.5 h-3.5" />
                                        </Button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Grid Preview Simulation */}
                <div className="pt-4 border-t border-stone-800/80 space-y-2.5">
                    <h4 className="text-[11px] font-bold text-stone-400 uppercase tracking-wider">
                        {t('preview_layout', 'Layout Preview')}
                    </h4>
                    <div
                        className="bg-[var(--surface-well)] rounded-xl p-3 aspect-video grid overflow-hidden"
                        style={{
                            gridTemplateColumns: 'repeat(12, 1fr)',
                            gridAutoRows: 'minmax(20px, auto)',
                            gap: `${Math.min(8, stage.gap / 4)}px`,
                        }}
                    >
                        {stage.layout.filter((c) => c.visible).map((card) => (
                            <div
                                key={`preview-${card.id}`}
                                className="bg-[var(--surface-card-hover)] flex items-center justify-center text-[10px] font-semibold text-stone-300 transition-colors"
                                style={{
                                    gridColumn: `span ${card.w}`,
                                    gridRow: `span ${card.h}`,
                                    borderRadius: `${Math.min(8, stage.cornerRadius / 4)}px`,
                                }}
                            >
                                {getCardLabel(card.id)}
                            </div>
                        ))}
                    </div>
                </div>
            </section>
        </div>
    );
};

export default StageSettings;
