import React, { useEffect, useState, useCallback, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useAtom, useSetAtom } from 'jotai';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, X, AlertTriangle, MousePointerClick } from 'lucide-react';
import { Button } from '@/shared/ui';
import { appModeAtom, slideDesignPanelOpenAtom } from '@/core/store/uiAtoms';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { INTERACTIVE_TOUR_STEPS } from '../tourSteps';
import '@/core/components/loadingScreen.css';
import { markTourCompleted, tourActiveAtom, tourStepIndexAtom } from '../store/onboardingAtom';
import { ensureWelcomeService } from '../services/welcomeServiceSeeder';

interface TargetRect {
    top: number;
    left: number;
    width: number;
    height: number;
}

const PAD = 8;

/**
 * Live Interactive Spotlight Tour Overlay.
 * Highlights real DOM elements (`data-tour`), lets the user interact directly inside the spotlight,
 * switches modes/slides automatically, and requires explicit confirmation before closing early.
 */
export const InteractiveTourOverlay: React.FC = () => {
    const { i18n } = useTranslation();
    const isRu = (i18n.language || 'ru').toLowerCase().startsWith('ru');

    const [isActive, setIsActive] = useAtom(tourActiveAtom);
    const [stepIndex, setStepIndex] = useAtom(tourStepIndexAtom);
    const setAppMode = useSetAtom(appModeAtom);
    const setDesignPanelOpen = useSetAtom(slideDesignPanelOpenAtom);

    const setActivePresentation = usePresentationStore(s => s.setActivePresentation);
    const setPreviewSlide = usePresentationStore(s => s.setPreviewSlide);
    const activePresentation = usePresentationStore(s => s.activePresentation);

    const [rect, setRect] = useState<TargetRect | null>(null);
    const [confirmingClose, setConfirmingClose] = useState(false);
    const cardRef = useRef<HTMLDivElement>(null);
    const [cardSize, setCardSize] = useState<{ w: number; h: number }>({ w: 380, h: 320 });

    const step = INTERACTIVE_TOUR_STEPS[stepIndex];
    const total = INTERACTIVE_TOUR_STEPS.length;

    // Measure actual tooltip dimensions so it is mathematically guaranteed never to clip off-screen
    useLayoutEffect(() => {
        if (!isActive || !cardRef.current) return;
        const el = cardRef.current;
        const updateSize = () => {
            const r = el.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) {
                setCardSize(prev =>
                    Math.abs(prev.w - r.width) < 1 && Math.abs(prev.h - r.height) < 1
                        ? prev
                        : { w: Math.ceil(r.width), h: Math.ceil(r.height) }
                );
            }
        };
        updateSize();
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateSize) : null;
        ro?.observe(el);
        return () => ro?.disconnect();
    }, [isActive, stepIndex, confirmingClose]);

    // Prepare workspace mode, welcome presentation, slide selection, and design panel for current step
    useEffect(() => {
        if (!isActive || !step) return;
        let cancelled = false;

        const prepare = async () => {
            if (step.ensureMode) {
                setAppMode(step.ensureMode);
            }
            if (typeof step.ensureDesignPanel === 'boolean') {
                setDesignPanelOpen(step.ensureDesignPanel);
            }
            if (step.ensureWelcomePresentation) {
                const { presentationId } = await ensureWelcomeService(isRu ? 'ru' : 'en', true);
                if (cancelled) return;
                await setActivePresentation(presentationId);
                if (typeof step.selectSlideIndex === 'number') {
                    const pres = usePresentationStore.getState().activePresentation;
                    const targetSlide = pres?.slides?.[step.selectSlideIndex];
                    if (targetSlide) {
                        setPreviewSlide(targetSlide.id);
                    }
                }
            }
        };

        prepare();
        return () => { cancelled = true; };
    }, [
        isActive,
        step,
        isRu,
        setAppMode,
        setDesignPanelOpen,
        setActivePresentation,
        setPreviewSlide,
        activePresentation?.id,
    ]);

    const measureTarget = useCallback(() => {
        if (!isActive || !step) {
            setRect(null);
            return;
        }
        const el = document.querySelector(step.selector);
        if (!el) {
            // Keep previous rect while the next mode's target mounts so the tooltip never flies to center
            return;
        }
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) {
            return;
        }
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        // Symmetrical padding on both axes so top/bottom and left/right margins always match even near viewport edges
        const padX = Math.max(0, Math.min(PAD, r.left - 4, vw - r.right - 4));
        const padY = Math.max(0, Math.min(PAD, r.top - 4, vh - r.bottom - 4));
        const top = r.top - padY;
        const left = r.left - padX;
        const width = Math.max(24, r.width + padX * 2);
        const height = Math.max(24, r.height + padY * 2);
        setRect({ top, left, width, height });
    }, [isActive, step]);

    useLayoutEffect(() => {
        if (!isActive || !step) return;
        measureTarget();
        const raf = requestAnimationFrame(measureTarget);
        const timer0 = setTimeout(measureTarget, 60);
        const timer1 = setTimeout(measureTarget, 180);
        const timer2 = setTimeout(measureTarget, 450);

        const el = document.querySelector(step.selector);
        const ro = typeof ResizeObserver !== 'undefined' && el ? new ResizeObserver(measureTarget) : null;
        if (ro && el) ro.observe(el);

        window.addEventListener('resize', measureTarget);
        window.addEventListener('scroll', measureTarget, true);

        return () => {
            cancelAnimationFrame(raf);
            clearTimeout(timer0);
            clearTimeout(timer1);
            clearTimeout(timer2);
            ro?.disconnect();
            window.removeEventListener('resize', measureTarget);
            window.removeEventListener('scroll', measureTarget, true);
        };
    }, [isActive, step, measureTarget]);

    // Advance automatically when user clicks the target element on interactive click steps
    // Deferred via setTimeout(0) so React's onClick on the target button runs first without double-toggling state
    useEffect(() => {
        if (!isActive || !step?.advanceOnTargetClick) return;
        const el = document.querySelector(step.selector);
        if (!el) return;
        let advanceTimer: ReturnType<typeof setTimeout> | null = null;
        const onClick = () => {
            if (stepIndex < total - 1) {
                advanceTimer = setTimeout(() => {
                    setStepIndex(stepIndex + 1);
                }, 0);
            }
        };
        el.addEventListener('click', onClick);
        return () => {
            if (advanceTimer) clearTimeout(advanceTimer);
            el.removeEventListener('click', onClick);
        };
    }, [isActive, step, stepIndex, total, setStepIndex]);

    const handleNext = useCallback(() => {
        setConfirmingClose(false);
        if (stepIndex < total - 1) {
            setStepIndex(stepIndex + 1);
        } else {
            markTourCompleted();
            setIsActive(false);
        }
    }, [stepIndex, total, setStepIndex, setIsActive]);

    const handleBack = useCallback(() => {
        setConfirmingClose(false);
        if (stepIndex > 0) setStepIndex(stepIndex - 1);
    }, [stepIndex, setStepIndex]);

    const handleConfirmClose = useCallback(() => {
        markTourCompleted();
        setConfirmingClose(false);
        setIsActive(false);
    }, [setIsActive]);

    if (!isActive || !step) return null;

    // Position tooltip intelligently near the spotlighted rect, strictly clamped inside viewport
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const margin = 16;
    const cardW = Math.min(cardSize.w, vw - margin * 2);
    const cardH = Math.min(cardSize.h, vh - margin * 2);

    let cardTop = Math.round((vh - cardH) / 2);
    let cardLeft = Math.round((vw - cardW) / 2);

    if (rect) {
        const spaceRight = vw - (rect.left + rect.width);
        const spaceBottom = vh - (rect.top + rect.height);
        const spaceLeft = rect.left;

        if (spaceRight >= cardW + 24) {
            cardLeft = rect.left + rect.width + 18;
            cardTop = rect.top;
        } else if (spaceLeft >= cardW + 24) {
            cardLeft = rect.left - cardW - 18;
            cardTop = rect.top;
        } else if (spaceBottom >= cardH + 24) {
            cardTop = rect.top + rect.height + 18;
            cardLeft = rect.left;
        } else {
            cardTop = rect.top - cardH - 18;
            cardLeft = rect.left;
        }
    }

    cardTop = Math.max(margin, Math.min(cardTop, vh - cardH - margin));
    cardLeft = Math.max(margin, Math.min(cardLeft, vw - cardW - margin));

    const progressPct = Math.round(((stepIndex + 1) / total) * 100);

    return createPortal(
        <div className="fixed inset-0 z-[9980] pointer-events-none select-none">
            {/* Highlight ring around target — pointer-events-none so user can click & drag real UI inside! */}
            {rect && (
                <div
                    className="fixed rounded-2xl border-2 border-accent shadow-[0_0_0_9999px_rgba(12,10,9,0.72),0_0_24px_var(--accent-glow)] transition-all duration-300 ease-out pointer-events-none"
                    style={{
                        top: rect.top,
                        left: rect.left,
                        width: rect.width,
                        height: rect.height,
                    }}
                />
            )}

            {/* Floating Tooltip Card — borderless solid theme-tinted Mirato studio design */}
            <div
                ref={cardRef}
                className="fixed w-[380px] max-w-[calc(100vw-32px)] max-h-[calc(100vh-32px)] overflow-y-auto rounded-2xl bg-[var(--surface-panel)] shadow-[0_24px_70px_rgba(0,0,0,0.78)] p-5 pointer-events-auto transition-all duration-300 ease-out"
                style={{ top: cardTop, left: cardLeft }}
            >
                {confirmingClose ? (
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
                                onClick={() => setConfirmingClose(false)}
                                className="h-11 px-4 border-0 bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)]"
                            >
                                {isRu ? 'Остаться' : 'Keep going'}
                            </Button>
                            <Button
                                size="sm"
                                variant="danger"
                                onClick={handleConfirmClose}
                                className="h-11 px-4 border-0"
                            >
                                {isRu ? 'Да, закрыть' : 'Yes, close'}
                            </Button>
                        </div>
                    </div>
                ) : (
                    <div className="space-y-4">
                        {/* Top row: 48px step pill + 48px close button */}
                        <div className="flex items-center justify-between gap-3">
                            <span className="h-12 px-4 rounded-xl bg-[var(--surface-card)] inline-flex items-center justify-center text-xs font-bold leading-none text-stone-200 tabular-nums">
                                {stepIndex + 1} / {total}
                            </span>
                            <button
                                type="button"
                                onClick={() => setConfirmingClose(true)}
                                aria-label={isRu ? 'Закрыть гайд' : 'Close tour'}
                                className="w-12 h-12 rounded-xl bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)] text-stone-300 hover:text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Sculpted Theme-Adaptive Progress Bar (1:1 match with LoadingScreen & Install Step) */}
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
                                        onClick={handleBack}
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
                                onClick={handleNext}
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
                )}
            </div>
        </div>,
        document.body
    );
};
