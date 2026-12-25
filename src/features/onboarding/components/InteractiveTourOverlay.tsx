import React, { useEffect, useState, useCallback, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useAtom, useSetAtom } from 'jotai';
import { useTranslation } from 'react-i18next';
import { appModeAtom, slideDesignPanelOpenAtom } from '@/core/store/uiAtoms';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { INTERACTIVE_TOUR_STEPS } from '../tourSteps';
import '@/core/components/loadingScreen.css';
import { markTourCompleted, tourActiveAtom, tourStepIndexAtom } from '../store/onboardingAtom';
import { ensureWelcomeService } from '../services/welcomeServiceSeeder';
import { TargetRect, computeTargetRect, computeTooltipPosition } from './tourOverlayGeometry';
import { InteractiveTourCard } from './InteractiveTourCard';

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
        if (!el) return;
        const nextRect = computeTargetRect(el, window.innerWidth, window.innerHeight);
        if (nextRect) setRect(nextRect);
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

    const handleRequestClose = useCallback(() => setConfirmingClose(true), []);
    const handleCancelClose = useCallback(() => setConfirmingClose(false), []);

    if (!isActive || !step) return null;

    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const { top: cardTop, left: cardLeft } = computeTooltipPosition(rect, cardSize, vw, vh);
    const progressPct = Math.round(((stepIndex + 1) / total) * 100);

    return createPortal(
        <div className="fixed inset-0 z-[9980] pointer-events-none select-none">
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

            <div
                ref={cardRef}
                className="fixed w-[380px] max-w-[calc(100vw-32px)] max-h-[calc(100vh-32px)] overflow-y-auto rounded-2xl bg-[var(--surface-panel)] shadow-[0_24px_70px_rgba(0,0,0,0.78)] p-5 pointer-events-auto transition-all duration-300 ease-out"
                style={{ top: cardTop, left: cardLeft }}
            >
                <InteractiveTourCard
                    step={step}
                    stepIndex={stepIndex}
                    total={total}
                    isRu={isRu}
                    confirmingClose={confirmingClose}
                    progressPct={progressPct}
                    onRequestClose={handleRequestClose}
                    onCancelClose={handleCancelClose}
                    onConfirmClose={handleConfirmClose}
                    onBack={handleBack}
                    onNext={handleNext}
                />
            </div>
        </div>,
        document.body
    );
};
