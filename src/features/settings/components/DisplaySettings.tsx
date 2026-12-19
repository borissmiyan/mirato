// @harness-ignore: silent-catch-ui (non-blocking background/best-effort fallback logged to console)
import React, { useEffect, useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Monitor, Cpu, ScreenShare } from 'lucide-react';
import { usePresenterStore } from '@/features/presenter/store/presenterStore';
import { useShallow } from 'zustand/react/shallow';
import { IpcService } from '@/core/services/ipcService';
import { Switch, Button } from '@/shared/ui';
import { cn } from '@/core/utils/cn';

interface IDisplayInfo {
    id: number;
    label: string;
    bounds: { x: number; y: number; width: number; height: number };
    size: { width: number; height: number };
    scaleFactor: number;
}

interface DisplayCardItemProps {
    display: IDisplayInfo;
    isPresenter: boolean;
    isPreview: boolean;
    isStage: boolean;
    disabled: boolean;
    onSetPresenter: (id: number) => void;
    onSetPreview: (id: number) => void;
    onSetStage: (id: number) => void;
}

const DisplayCardItem: React.FC<DisplayCardItemProps> = React.memo(({
    display,
    isPresenter,
    isPreview,
    isStage,
    disabled,
    onSetPresenter,
    onSetPreview,
    onSetStage,
}) => {
    const { t } = useTranslation();
    const isMain = display.bounds.x === 0 && display.bounds.y === 0;
    const isAssigned = isPresenter || isPreview || isStage;

    const handlePresenter = useCallback(() => onSetPresenter(display.id), [onSetPresenter, display.id]);
    const handlePreview = useCallback(() => onSetPreview(display.id), [onSetPreview, display.id]);
    const handleStage = useCallback(() => onSetStage(display.id), [onSetStage, display.id]);

    return (
        <div
            className={cn(
                'rounded-xl p-5 space-y-4 transition-colors',
                isAssigned ? 'bg-[var(--surface-card-active)]' : 'bg-[var(--surface-card)]',
            )}
        >
            <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                    <div
                        className={cn(
                            'w-9 h-9 rounded-lg flex items-center justify-center shrink-0',
                            isAssigned ? 'bg-accent text-accent-foreground' : 'bg-[var(--surface-well)] text-accent',
                        )}
                    >
                        <Monitor className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                        <h4 className="text-sm font-bold text-stone-100 truncate">
                            {display.label || `${t('display')} ${display.id}`}
                        </h4>
                        <p className="text-xs text-stone-400 mt-0.5">
                            {isMain ? t('display_card_main') : t('display_card_external')}
                        </p>
                    </div>
                </div>
                <span className="px-2 py-1 rounded-lg bg-[var(--surface-well)] text-[11px] font-semibold text-stone-300 tabular-nums shrink-0">
                    {display.size.width}×{display.size.height}
                </span>
            </div>

            <div className="flex flex-col gap-2">
                <Button
                    size="sm"
                    variant={isPresenter ? 'primary' : 'secondary'}
                    disabled={disabled}
                    onClick={handlePresenter}
                    leftIcon={<ScreenShare className="w-3.5 h-3.5" />}
                    className={cn(
                        'w-full h-9 border-0',
                        !isPresenter && 'bg-[var(--surface-card-hover)] hover:bg-[var(--surface-card-active)]',
                    )}
                >
                    {t('presenter_display')}
                </Button>

                <Button
                    size="sm"
                    variant={isPreview ? 'primary' : 'secondary'}
                    disabled={disabled}
                    onClick={handlePreview}
                    leftIcon={<Monitor className="w-3.5 h-3.5" />}
                    className={cn(
                        'w-full h-9 border-0',
                        !isPreview && 'bg-[var(--surface-card-hover)] hover:bg-[var(--surface-card-active)]',
                    )}
                >
                    {t('preview_display')}
                </Button>

                <Button
                    size="sm"
                    variant={isStage ? 'primary' : 'secondary'}
                    disabled={disabled}
                    onClick={handleStage}
                    leftIcon={<Monitor className="w-3.5 h-3.5" />}
                    className={cn(
                        'w-full h-9 border-0',
                        !isStage && 'bg-[var(--surface-card-hover)] hover:bg-[var(--surface-card-active)]',
                    )}
                >
                    {t('stage_display', 'Stage Display')}
                </Button>
            </div>
        </div>
    );
});
DisplayCardItem.displayName = 'DisplayCardItem';

const DisplaySettings: React.FC = () => {
    const { t } = useTranslation();
    const { settings, updateDisplay } = usePresenterStore(useShallow((state) => ({
        settings: state.settings,
        updateDisplay: state.updateDisplay,
    })));
    const [displays, setDisplays] = useState<IDisplayInfo[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;
        const fetchDisplays = async () => {
            if (IpcService.isElectron()) {
                try {
                    const data = await IpcService.invoke<IDisplayInfo[]>('get-displays');
                    if (cancelled) return;
                    setDisplays(data);

                    if (settings.display.autoDefine && data.length > 0) {
                        const externalDisplay = data.find((d: IDisplayInfo) => d.bounds.x !== 0 || d.bounds.y !== 0);
                        const display = externalDisplay || data[0];
                        const ratio = display.size.width / display.size.height;
                        if (settings.display.aspectRatio !== ratio) {
                            updateDisplay({ aspectRatio: ratio });
                        }
                    }
                } catch (error) {
                    console.error('Failed to fetch displays:', error);
                } finally {
                    if (!cancelled) setIsLoading(false);
                }
            } else {
                if (!cancelled) setIsLoading(false);
            }
        };

        fetchDisplays();
        return () => { cancelled = true; };
    }, [settings.display.autoDefine, updateDisplay, settings.display.aspectRatio]);

    const toggleAutoDefine = (nextVal: boolean) => {
        updateDisplay({ autoDefine: nextVal });
    };

    const setPresenterDisplay = (id: number) => {
        if (settings.display.autoDefine) return;
        const currentId = settings.display.presenterDisplayId;
        const display = displays.find((d) => d.id === id);
        const ratio = display ? display.size.width / display.size.height : 16 / 9;

        updateDisplay({
            presenterDisplayId: currentId === id ? undefined : id,
            aspectRatio: currentId === id ? 16 / 9 : ratio,
        });
    };

    const setPreviewDisplay = (id: number) => {
        if (settings.display.autoDefine) return;
        const currentId = settings.display.previewDisplayId;
        updateDisplay({ previewDisplayId: currentId === id ? undefined : id });
    };

    const setStageDisplay = (id: number) => {
        if (settings.display.autoDefine) return;
        const currentId = settings.display.stageDisplayId;
        updateDisplay({ stageDisplayId: currentId === id ? undefined : id });
    };

    return (
        <div className="space-y-4">
            {/* Auto Detection Row */}
            <section className="bg-[var(--surface-card)] rounded-xl p-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-[var(--surface-well)] flex items-center justify-center text-accent shrink-0">
                        <Cpu className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                        <h3 className="text-sm font-bold text-stone-100 leading-tight">{t('auto_define_displays')}</h3>
                        <p className="text-xs text-stone-400 mt-0.5">{t('auto_define_desc')}</p>
                    </div>
                </div>

                <Switch checked={settings.display.autoDefine} onChange={toggleAutoDefine} size="md" />
            </section>

            {/* Display List */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {isLoading ? (
                    Array.from({ length: 2 }).map((_, i) => (
                        <div key={i} className="h-44 bg-[var(--surface-card)] rounded-xl animate-pulse" />
                    ))
                ) : (
                    displays.map((display) => (
                        <DisplayCardItem
                            key={display.id}
                            display={display}
                            isPresenter={settings.display.presenterDisplayId === display.id}
                            isPreview={settings.display.previewDisplayId === display.id}
                            isStage={settings.display.stageDisplayId === display.id}
                            disabled={settings.display.autoDefine}
                            onSetPresenter={setPresenterDisplay}
                            onSetPreview={setPreviewDisplay}
                            onSetStage={setStageDisplay}
                        />
                    ))
                )}
            </div>

            {settings.display.autoDefine && (
                <div className="p-4 bg-[var(--surface-card)] rounded-xl">
                    <p className="text-xs text-stone-300 leading-relaxed text-center">
                        {t(
                            'auto_define_active_notice',
                            'Автоматическое определение активно. Дополнительный монитор будет использован для презентации по умолчанию.',
                        )}
                    </p>
                </div>
            )}
        </div>
    );
};

export default DisplaySettings;
