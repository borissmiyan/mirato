import React from 'react';
import { useTranslation } from 'react-i18next';
import { BookOpen, PackagePlus, WifiOff, Check, RefreshCw } from 'lucide-react';
import { Button, MiratoSpinner } from '@/shared/ui';
import { cn } from '@/core/utils/cn';
import type { RemoteBibleCatalogEntry } from '@/features/hymns/services/hymnalRemoteCatalog';

const stripParenCode = (name: string): string => name.replace(/\s*\([^)]*\)\s*/g, '').trim();

interface OnboardingBiblesStepProps {
    isRu: boolean;
    visibleBibles: RemoteBibleCatalogEntry[];
    selectedBibleIds: string[];
    previewBibleId: string | null;
    isCatalogLoading: boolean;
    showOtherLanguages: boolean;
    onTriggerFileImport: () => void;
    onToggleShowOtherLanguages: () => void;
    onToggleAllVisibleBibles: () => void;
    onRetryCatalog: () => void;
    onPreviewBible: (id: string) => void;
    onToggleBible: (id: string) => void;
}

export const OnboardingBiblesStep: React.FC<OnboardingBiblesStepProps> = React.memo(({
    isRu,
    visibleBibles,
    selectedBibleIds,
    previewBibleId,
    isCatalogLoading,
    showOtherLanguages,
    onTriggerFileImport,
    onToggleShowOtherLanguages,
    onToggleAllVisibleBibles,
    onRetryCatalog,
    onPreviewBible,
    onToggleBible,
}) => {
    const { t } = useTranslation();

    return (
        <div className="space-y-5">
            <div className="space-y-2.5">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[var(--surface-card)] flex items-center justify-center text-accent shrink-0">
                        <BookOpen className="w-5 h-5" />
                    </div>
                    <h3 className="text-lg font-bold text-white tracking-tight">
                        {t('onboarding_choose_bibles')}
                    </h3>
                </div>
                <p className="text-[13px] text-stone-400 leading-relaxed">
                    {t('onboarding_choose_bibles_desc')}
                </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
                <Button size="md" variant="secondary" onClick={onTriggerFileImport} leftIcon={<PackagePlus className="w-4 h-4" />} className="h-12 px-4 border-0 bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)]">
                    {t('onboarding_from_file_btn')}
                </Button>
                <Button size="md" variant="secondary" onClick={onToggleShowOtherLanguages} className="h-12 px-4 border-0 bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)]">
                    {showOtherLanguages ? t('onboarding_only_my_lang') : t('onboarding_all_langs')}
                </Button>
                {visibleBibles.length > 0 && (
                    <Button size="md" variant="secondary" onClick={onToggleAllVisibleBibles} className="h-12 px-4 border-0 bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)]">
                        {visibleBibles.every(b => selectedBibleIds.includes(b.id))
                            ? (isRu ? 'Снять все' : 'Clear all')
                            : (isRu ? 'Выбрать все' : 'Select all')}
                    </Button>
                )}
            </div>

            {isCatalogLoading ? (
                <div className="py-10 flex items-center justify-center gap-2.5 text-xs text-stone-400">
                    <MiratoSpinner size="md" />
                    {t('onboarding_loading_catalog')}
                </div>
            ) : visibleBibles.length === 0 ? (
                <div className="p-5 rounded-xl bg-[var(--surface-card)] space-y-3 text-center">
                    <WifiOff className="w-5 h-5 text-stone-500 mx-auto" />
                    <p className="text-xs text-stone-400 leading-relaxed">
                        {t('onboarding_no_online_bibles')}
                    </p>
                    <Button size="md" variant="secondary" onClick={onRetryCatalog} leftIcon={<RefreshCw className="w-4 h-4" />} className="h-12 px-4 border-0 bg-[var(--surface-card-selected)] hover:bg-[var(--surface-card-active)]">
                        {t('retry', 'Retry')}
                    </Button>
                </div>
            ) : (
                <div className="space-y-2">
                    {visibleBibles.map((bible, idx) => {
                        const checked = selectedBibleIds.includes(bible.id);
                        const isFocused = previewBibleId === bible.id;
                        const cleanName = stripParenCode(bible.name);
                        const code = (bible.shortName || bible.id.split('-')[0] || '').toUpperCase();

                        return (
                            <div
                                key={bible.id}
                                onClick={() => onPreviewBible(bible.id)}
                                role="button"
                                tabIndex={0}
                                style={{ animationDelay: `${Math.min(idx, 10) * 68}ms` }}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        onPreviewBible(bible.id);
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
                                    aria-label={cleanName}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onToggleBible(bible.id);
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
                                        {cleanName}
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                        <span className={cn(
                                            'p-1.5 rounded text-[10px] font-bold uppercase leading-none transition-colors',
                                            isFocused
                                                ? 'bg-[var(--surface-well)] text-stone-200'
                                                : 'bg-[var(--surface-card-hover)] text-stone-300'
                                        )}>
                                            {bible.language.toUpperCase()}
                                        </span>
                                        {code && (
                                            <span className={cn(
                                                'p-1.5 rounded text-[10px] font-bold uppercase leading-none transition-colors',
                                                isFocused
                                                    ? 'bg-[var(--surface-well)] text-stone-200'
                                                    : 'bg-[var(--surface-card-hover)] text-stone-300'
                                            )}>
                                                {code}
                                            </span>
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

OnboardingBiblesStep.displayName = 'OnboardingBiblesStep';
