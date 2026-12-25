import React from 'react';
import { useTranslation } from 'react-i18next';
import { PackagePlus, Check } from 'lucide-react';
import {
    Button, CustomHymnalIcon, CustomHymnStackIcon, CustomVinylMinusIcon, CustomVinylPlusIcon, Tooltip,
} from '@/shared/ui';
import { cn } from '@/core/utils/cn';
import { getHymnalAudioTrackCounts } from '@/features/hymns/services/hymnalAudioCatalog';
import type { RemoteHymnalCatalogEntry } from '@/features/hymns/services/hymnalRemoteCatalog';

interface OnboardingHymnalsStepProps {
    isRu: boolean;
    visibleHymnals: RemoteHymnalCatalogEntry[];
    selectedHymnalIds: string[];
    previewHymnalId: string | null;
    onTriggerFileImport: () => void;
    onToggleAllVisibleHymnals: () => void;
    onPreviewHymnal: (id: string) => void;
    onToggleHymnal: (id: string) => void;
}

export const OnboardingHymnalsStep: React.FC<OnboardingHymnalsStepProps> = React.memo(({
    isRu,
    visibleHymnals,
    selectedHymnalIds,
    previewHymnalId,
    onTriggerFileImport,
    onToggleAllVisibleHymnals,
    onPreviewHymnal,
    onToggleHymnal,
}) => {
    const { t } = useTranslation();

    return (
        <div className="space-y-5">
            <div className="space-y-2.5">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[var(--surface-card)] flex items-center justify-center text-accent shrink-0">
                        <CustomHymnalIcon className="w-5 h-5" />
                    </div>
                    <h3 className="text-lg font-bold text-white tracking-tight">
                        {t('onboarding_choose_hymnals')}
                    </h3>
                </div>
                <p className="text-[13px] text-stone-400 leading-relaxed">
                    {t('onboarding_choose_hymnals_desc')}
                </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
                <Button size="md" variant="secondary" onClick={onTriggerFileImport} leftIcon={<PackagePlus className="w-4 h-4" />} className="h-12 px-4 border-0 bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)]">
                    {t('onboarding_from_file_btn')}
                </Button>
                {visibleHymnals.length > 0 && (
                    <Button size="md" variant="secondary" onClick={onToggleAllVisibleHymnals} className="h-12 px-4 border-0 bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)]">
                        {visibleHymnals.every(h => selectedHymnalIds.includes(h.id))
                            ? (isRu ? 'Снять все' : 'Clear all')
                            : (isRu ? 'Выбрать все' : 'Select all')}
                    </Button>
                )}
            </div>

            {visibleHymnals.length === 0 ? (
                <div className="p-5 rounded-xl bg-[var(--surface-card)] text-center space-y-3">
                    <p className="text-xs text-stone-400 leading-relaxed">
                        {t('onboarding_no_online_hymnals')}
                    </p>
                </div>
            ) : (
                <div className="space-y-2">
                    {visibleHymnals.map((h, idx) => {
                        const checked = selectedHymnalIds.includes(h.id);
                        const isFocused = previewHymnalId === h.id;
                        const { minusCount, plusCount } = getHymnalAudioTrackCounts(h.id, h.audioPacks);

                        return (
                            <div
                                key={h.id}
                                onClick={() => onPreviewHymnal(h.id)}
                                role="button"
                                tabIndex={0}
                                style={{ animationDelay: `${Math.min(idx, 10) * 68}ms` }}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        onPreviewHymnal(h.id);
                                    }
                                }}
                                className={cn(
                                    'w-full h-16 p-2 pr-4 rounded-xl transition-colors flex items-center gap-3 cursor-pointer mirato-stagger-item',
                                    isFocused
                                        ? 'bg-[var(--surface-card-active)] text-white'
                                        : checked
                                            ? 'bg-[var(--surface-card-selected)] text-stone-100 hover:bg-[var(--surface-card-hover)]'
                                            : 'bg-[var(--surface-card)] text-stone-300 hover:bg-[var(--surface-card-hover)]'
                                )}
                            >
                                <button
                                    type="button"
                                    role="checkbox"
                                    aria-checked={checked}
                                    aria-label={h.name}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onToggleHymnal(h.id);
                                    }}
                                    className={cn(
                                        'w-12 h-12 rounded-lg flex items-center justify-center shrink-0 transition-colors cursor-pointer',
                                        checked
                                            ? 'bg-accent text-accent-foreground'
                                            : 'bg-[var(--surface-well)] hover:bg-[var(--surface-card-hover)]'
                                    )}
                                >
                                    {checked && <Check className="w-5 h-5 stroke-[2.75]" />}
                                </button>

                                <div className="min-w-0 flex-1 flex flex-col justify-center gap-1">
                                    <span className="text-sm font-semibold leading-tight truncate">
                                        {h.name}
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                        <span className={cn(
                                            'p-1.5 rounded text-[10px] font-bold uppercase leading-none transition-colors',
                                            isFocused
                                                ? 'bg-[var(--surface-track)] text-stone-200'
                                                : 'bg-[var(--surface-card-selected)] text-stone-300'
                                        )}>
                                            {h.language.toUpperCase()}
                                        </span>
                                        <span className={cn(
                                            'inline-flex items-center gap-1 p-1.5 rounded text-[10px] font-bold leading-none tabular-nums transition-colors',
                                            isFocused
                                                ? 'bg-[var(--surface-track)] text-stone-200'
                                                : 'bg-[var(--surface-card-selected)] text-stone-300'
                                        )}>
                                            <CustomHymnStackIcon className="w-2.5 h-2.5 opacity-80" />
                                            {h.hymnCount}
                                        </span>
                                        {minusCount > 0 && (
                                            <Tooltip
                                                content={isRu ? `Минусовки: ${minusCount} (доступны в Настройках)` : `Instrumental tracks: ${minusCount} (available in Settings)`}
                                                position="top"
                                            >
                                                <span className={cn(
                                                    'inline-flex items-center gap-1 p-1.5 rounded text-[10px] font-bold leading-none tabular-nums transition-colors',
                                                    isFocused
                                                        ? 'bg-[var(--surface-track)] text-stone-200'
                                                        : 'bg-[var(--surface-card-selected)] text-stone-300'
                                                )}>
                                                    <CustomVinylMinusIcon className="w-3 h-3 opacity-85" />
                                                    {minusCount}
                                                </span>
                                            </Tooltip>
                                        )}
                                        {plusCount > 0 && (
                                            <Tooltip
                                                content={isRu ? `Плюсовки: ${plusCount} (доступны в Настройках)` : `Vocal tracks: ${plusCount} (available in Settings)`}
                                                position="top"
                                            >
                                                <span className={cn(
                                                    'inline-flex items-center gap-1 p-1.5 rounded text-[10px] font-bold leading-none tabular-nums transition-colors',
                                                    isFocused
                                                        ? 'bg-[var(--surface-track)] text-stone-200'
                                                        : 'bg-[var(--surface-card-selected)] text-stone-300'
                                                )}>
                                                    <CustomVinylPlusIcon className="w-3 h-3 opacity-85" />
                                                    {plusCount}
                                                </span>
                                            </Tooltip>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
});

OnboardingHymnalsStep.displayName = 'OnboardingHymnalsStep';
