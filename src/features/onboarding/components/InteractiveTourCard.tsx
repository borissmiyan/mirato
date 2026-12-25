import React from 'react';
import { ArrowLeft, ArrowRight, X, AlertTriangle, MousePointerClick } from 'lucide-react';
import { Button } from '@/shared/ui';
import type { TourStep } from '../tourSteps';

interface InteractiveTourCardProps {
    step: TourStep;
    stepIndex: number;
    total: number;
    isRu: boolean;
    confirmingClose: boolean;
    progressPct: number;
    onRequestClose: () => void;
    onCancelClose: () => void;
    onConfirmClose: () => void;
    onBack: () => void;
    onNext: () => void;
}

export const InteractiveTourCard: React.FC<InteractiveTourCardProps> = React.memo(({
    step,
    stepIndex,
    total,
    isRu,
    confirmingClose,
    progressPct,
    onRequestClose,
    onCancelClose,
    onConfirmClose,
    onBack,
    onNext,
}) => {
    if (confirmingClose) {
        return (
            <div className="space-y-4">
                <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[var(--surface-card)] text-accent flex items-center justify-center shrink-0">
                        <AlertTriangle className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                        <h4 className="text-base font-bold text-white tracking-tight">
                            {isRu ? 'Закрыть интерактивный гайд?' : 'Close interactive tour?'}
                        </h4>
                        <p className="text-[13px] text-stone-400 mt-1 leading-relaxed">
                            {isRu
                                ? 'Вы всегда сможете запустить обучение снова в Настройках.'
                                : 'You can always replay this interactive tour later from Settings.'}
                        </p>
                    </div>
                </div>
                <div className="flex items-center justify-end gap-2 pt-1">
                    <Button
                        size="sm"
                        variant="secondary"
                        onClick={onCancelClose}
                        className="h-11 px-4 border-0 bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)]"
                    >
                        {isRu ? 'Остаться' : 'Keep going'}
                    </Button>
                    <Button
                        size="sm"
                        variant="danger"
                        onClick={onConfirmClose}
                        className="h-11 px-4 border-0"
                    >
                        {isRu ? 'Да, закрыть' : 'Yes, close'}
                    </Button>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-4">
            {/* Top row: 48px step pill + 48px close button */}
            <div className="flex items-center justify-between gap-3">
                <span className="h-12 px-4 rounded-xl bg-[var(--surface-card)] inline-flex items-center justify-center text-xs font-bold leading-none text-stone-200 tabular-nums">
                    {stepIndex + 1} / {total}
                </span>
                <button
                    type="button"
                    onClick={onRequestClose}
                    aria-label={isRu ? 'Закрыть гайд' : 'Close tour'}
                    className="w-12 h-12 rounded-xl bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)] text-stone-300 hover:text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                >
                    <X className="w-5 h-5" />
                </button>
            </div>

            {/* Sculpted Theme-Adaptive Progress Bar */}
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
                        transform: `scaleX(${Math.max(0.04, Math.min(1, progressPct / 100))})`,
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
                <h4 className="text-base font-bold text-white tracking-tight leading-snug">
                    {isRu ? step.titleRu : step.titleEn}
                </h4>
                <p className="text-[13px] text-stone-300 leading-relaxed">
                    {isRu ? step.bodyRu : step.bodyEn}
                </p>
            </div>

            {(step.actionHintRu || step.actionHintEn) && (
                <div className="flex items-center gap-2 text-xs font-semibold text-stone-100 bg-[var(--surface-card)] rounded-xl p-3">
                    <MousePointerClick className="w-4 h-4 text-accent shrink-0" />
                    <span>{isRu ? step.actionHintRu : step.actionHintEn}</span>
                </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
                <div>
                    {stepIndex > 0 && (
                        <Button
                            size="sm"
                            variant="secondary"
                            onClick={onBack}
                            leftIcon={<ArrowLeft className="w-4 h-4" />}
                            className="h-12 px-4 border-0 bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)]"
                        >
                            {isRu ? 'Назад' : 'Back'}
                        </Button>
                    )}
                </div>
                <Button
                    size="sm"
                    variant="primary"
                    onClick={onNext}
                    className="h-12 px-5 border-0"
                    rightIcon={stepIndex === total - 1
                        ? undefined
                        : <ArrowRight className="w-4 h-4" />}
                >
                    {stepIndex === total - 1
                        ? (isRu ? 'Готово' : 'Finish')
                        : (isRu ? 'Далее' : 'Next')}
                </Button>
            </div>
        </div>
    );
});

InteractiveTourCard.displayName = 'InteractiveTourCard';
