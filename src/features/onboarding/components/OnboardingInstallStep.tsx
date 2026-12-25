import React from 'react';
import { useTranslation } from 'react-i18next';
import {
    BookOpen,
    Download,
    ArrowRight,
    Check,
    AlertCircle,
    Circle,
} from 'lucide-react';
import { Button, CustomHymnalIcon } from '@/shared/ui';
import { cn } from '@/core/utils/cn';
import { formatBytesMb } from '@/features/hymns/services/hymnalAudioCatalog';
import '@/core/components/loadingScreen.css';
import './onboardingMotion.css';
import type { InstallQueueItem, OnboardingStep } from '../hooks/useOnboardingFlow';

interface OnboardingInstallStepProps {
    isInstalling: boolean;
    installQueue: InstallQueueItem[];
    overallPercent: number;
    onBack: () => void;
    onContinueToTour: () => void;
}

const stripParenCode = (name: string): string => name.replace(/\s*\([^)]*\)\s*/g, '').trim();

/**
 * Step 4 of the Onboarding Wizard: cohesive Mirato studio design matching LoadingScreen's
 * liquid-gold progress bar, inline icon+title header, and warm accent completion badges.
 */
export const OnboardingInstallStep: React.FC<OnboardingInstallStepProps> = React.memo(({
    isInstalling,
    installQueue,
    overallPercent,
    onBack,
    onContinueToTour,
}) => {
    const { t } = useTranslation();
    const doneCount = installQueue.filter(i => i.status === 'done').length;

    return (
        <div className="space-y-5">
            {/* Inline Icon + Title + Tonal Progress Chips */}
            <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[var(--surface-card)] flex items-center justify-center text-accent shrink-0">
                        <Download className="w-5 h-5" />
                    </div>
                    <h3 className="text-lg font-bold text-white tracking-tight truncate">
                        {isInstalling
                            ? t('onboarding_installing_title', 'Установка материалов')
                            : t('onboarding_install_finished', 'Установка завершена')}
                    </h3>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                    <span className="p-2 rounded-lg bg-[var(--surface-card)] text-xs font-bold leading-none text-stone-300 tabular-nums">
                        {doneCount} / {installQueue.length}
                    </span>
                    <span className="p-2 rounded-lg bg-[var(--surface-card)] text-xs font-bold leading-none text-stone-100 tabular-nums">
                        {overallPercent}%
                    </span>
                </div>
            </div>

            {/* Theme-Adaptive Progress Bar (1:1 match with Mirato LoadingScreen) */}
            <div
                className="w-full h-[12px] rounded-full p-[2.5px] bg-[var(--surface-track)]"
                style={{
                    boxShadow:
                        'inset 0 2px 5px rgba(0, 0, 0, 0.72), 0 1px 0 rgba(255, 255, 255, 0.06)',
                }}
            >
                <div
                    className="relative h-full w-full rounded-full overflow-hidden bg-accent origin-left transition-transform duration-300 ease-out will-change-transform"
                    style={{
                        transform: `scaleX(${Math.max(0.04, Math.min(1, overallPercent / 100))})`,
                        boxShadow: '0 0 14px var(--accent-glow)',
                    }}
                >
                    <div
                        className="absolute inset-x-1 top-[1px] h-[2px] rounded-full opacity-60"
                        style={{
                            background: 'linear-gradient(90deg, rgba(255,255,255,0.2), rgba(255,255,255,0.75), rgba(255,255,255,0.2))',
                        }}
                    />
                    <div
                        className="absolute inset-y-0 w-1/2 pointer-events-none mirato-loader-shimmer"
                        style={{
                            background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.45), transparent)',
                        }}
                    />
                </div>
            </div>

            <div className="space-y-2">
                {installQueue.map((item, idx) => {
                    const active = item.status === 'downloading' || item.status === 'queued' || item.status === 'importing';
                    const pct = Math.max(4, Math.min(100, item.percent));
                    const cleanName = stripParenCode(item.name);
                    const statusLabel =
                        item.status === 'pending'
                            ? (item.sizeBytes > 0 ? formatBytesMb(item.sizeBytes) : '…')
                            : item.status === 'downloading'
                                ? t('onboarding_downloading_item', 'Скачивание…')
                                : item.status === 'queued'
                                    ? t('onboarding_queued_item', 'В очереди на запись…')
                                    : item.status === 'importing'
                                        ? t('extracting_archive', 'Импорт и индексация…')
                                        : item.status === 'done'
                                            ? t('installed', 'Установлено')
                                            : (item.error || 'Error');

                    const renderIcon = () => (
                        <div className="w-12 h-12 rounded-lg bg-[var(--surface-well)] flex items-center justify-center shrink-0">
                            {item.kind === 'bible'
                                ? <BookOpen className="w-5 h-5 text-accent" />
                                : <CustomHymnalIcon className="w-5 h-5 text-accent" />}
                        </div>
                    );

                    const renderTrailing = (onAccent: boolean) => (
                        <div className="w-12 h-12 shrink-0 flex items-center justify-center">
                            {item.status === 'pending' && <Circle className="w-4 h-4 text-stone-600" />}
                            {active && (
                                <span
                                    className={cn(
                                        'text-xs font-bold tabular-nums',
                                        onAccent ? 'text-accent-foreground' : 'text-stone-200'
                                    )}
                                >
                                    {item.percent}%
                                </span>
                            )}
                            {item.status === 'done' && (
                                <span className="w-10 h-10 rounded-lg bg-accent text-accent-foreground inline-flex items-center justify-center">
                                    <Check className="w-4 h-4 stroke-[3]" />
                                </span>
                            )}
                            {item.status === 'error' && (
                                <span className="w-10 h-10 rounded-lg bg-red-600 text-white inline-flex items-center justify-center">
                                    <AlertCircle className="w-4 h-4" />
                                </span>
                            )}
                        </div>
                    );

                    return (
                        <div
                            key={item.id}
                            style={{ animationDelay: `${Math.min(idx, 10) * 68}ms` }}
                            className={cn(
                                'relative overflow-hidden h-16 p-2 rounded-xl flex items-center justify-between gap-2 transition-colors mirato-stagger-item',
                                item.status === 'error'
                                    ? 'bg-red-950/60 text-red-200'
                                    : item.status === 'done'
                                        ? 'bg-[var(--surface-card)] text-stone-200'
                                        : active
                                            ? 'bg-[var(--surface-card)] text-stone-100'
                                            : 'bg-[var(--surface-card)] text-stone-400'
                            )}
                        >
                            {/* Base dark theme-tinted layer */}
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                                {renderIcon()}
                                <div className="min-w-0 flex-1">
                                    <div className="text-sm font-semibold truncate">{cleanName}</div>
                                    <div className="text-xs text-stone-400 mt-0.5 tabular-nums truncate">
                                        {statusLabel}
                                    </div>
                                </div>
                            </div>
                            {renderTrailing(false)}

                            {/* Full-card solid theme-accent progress layer clipped to exact percentage */}
                            {active && (
                                <div
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-0 p-2 flex items-center justify-between gap-2 bg-accent text-accent-foreground transition-[clip-path] duration-200 ease-out"
                                    style={{ clipPath: `inset(0 ${100 - pct}% 0 0)` }}
                                >
                                    <div className="flex items-center gap-3 min-w-0 flex-1">
                                        {renderIcon()}
                                        <div className="min-w-0 flex-1">
                                            <div className="text-sm font-bold truncate text-accent-foreground">{cleanName}</div>
                                            <div className="text-xs text-accent-foreground/80 font-medium mt-0.5 tabular-nums truncate">
                                                {statusLabel}
                                            </div>
                                        </div>
                                    </div>
                                    {renderTrailing(true)}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {!isInstalling && installQueue.some(i => i.status === 'error') && (
                <div className="flex items-center justify-end gap-2 pt-2">
                    <Button size="md" variant="secondary" onClick={onBack} className="h-12 px-4 border-0 bg-[var(--surface-card-hover)] hover:bg-[var(--surface-card-selected)]">
                        {t('onboarding_back', 'Назад')}
                    </Button>
                    <Button size="md" variant="primary" onClick={onContinueToTour} rightIcon={<ArrowRight className="w-4 h-4" />} className="h-12 px-5 border-0">
                        {t('onboarding_start_tour')}
                    </Button>
                </div>
            )}
        </div>
    );
});

OnboardingInstallStep.displayName = 'OnboardingInstallStep';
export type { OnboardingStep };
