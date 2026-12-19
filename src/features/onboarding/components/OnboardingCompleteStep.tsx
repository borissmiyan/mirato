import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, BookOpen, Check } from 'lucide-react';
import { Button, CustomHymnalIcon } from '@/shared/ui';
import type { InstallQueueItem } from '../hooks/useOnboardingFlow';
import { playCompletionChime, triggerHapticFeedback } from '../utils/onboardingFeedback';
import './onboardingMotion.css';

interface OnboardingCompleteStepProps {
    installQueue: InstallQueueItem[];
    onStartTour: () => void;
    onOpenApp: () => void;
}

const stripParenCode = (name: string): string => name.replace(/\s*\([^)]*\)\s*/g, '').trim();

/**
 * Savored multi-phase Setup Complete choreography:
 * 1. (0..960ms) Real installed cards smoothly glide from their natural rows into the center
 * 2. (660..1440ms) Central rounded square shakes Forager-style while filling bottom-to-top with accent color
 * 3. (1480..2240ms) Checkmark badge rises into centered hero stack, snaps cleanly to final size (zero glow)
 * 4. (~2020ms) Plays soft studio chime + triggers trackpad haptic right on lock-in
 * 5. Title & subtitle rise from beneath clip masks, then bottom buttons fade in gently
 */
export const OnboardingCompleteStep: React.FC<OnboardingCompleteStepProps> = React.memo(({
    installQueue,
    onStartTour,
    onOpenApp,
}) => {
    const { i18n } = useTranslation();
    const lang = (i18n.language || 'ru').toLowerCase();
    const isRu = lang.startsWith('ru');
    const isDe = lang.startsWith('de');

    const [phase, setPhase] = useState<'converging' | 'revealed'>('converging');

    useEffect(() => {
        const revealTimer = setTimeout(() => {
            setPhase('revealed');
        }, 1480);

        // Chime + trackpad haptic exactly when the badge completes its eased lock-in
        const chimeTimer = setTimeout(() => {
            playCompletionChime();
            triggerHapticFeedback();
        }, 2020);

        return () => {
            clearTimeout(revealTimer);
            clearTimeout(chimeTimer);
        };
    }, []);

    const visibleItems = installQueue.slice(0, 6);
    const mid = (visibleItems.length - 1) / 2;

    const title = isRu
        ? 'Настройка завершена!'
        : isDe
            ? 'Einrichtung abgeschlossen!'
            : 'Setup Complete!';

    const subtitle = isRu
        ? 'Mirato. Church Edition настроен и готов к вашему следующему богослужению.'
        : isDe
            ? 'Mirato. Church Edition ist eingerichtet und bereit für Ihren nächsten Gottesdienst.'
            : 'Mirato. Church Edition is configured and ready for your next service.';

    return (
        <div className="h-full flex flex-col justify-between">
            {/* Vertically centered stage */}
            <div className="flex-1 flex flex-col items-center justify-center text-center relative px-1 overflow-hidden min-w-0">
                {phase === 'converging' ? (
                    <div className="relative flex items-center justify-center w-full h-full min-h-[340px]">
                        {/* Real installed cards smoothly converging from their row positions into center */}
                        {visibleItems.map((item, idx) => {
                            const startY = Math.round((idx - mid) * 72);
                            return (
                                <div
                                    key={item.id}
                                    className="absolute inset-x-0 h-16 p-2 rounded-xl bg-[var(--surface-card)] flex items-center justify-between gap-2 pointer-events-none mirato-real-card-converge"
                                    style={{
                                        animationDelay: `${idx * 45}ms`,
                                        ['--start-y' as string]: `${startY}px`,
                                    }}
                                >
                                    <div className="flex items-center gap-3 min-w-0 flex-1 text-left">
                                        <div className="w-12 h-12 rounded-lg bg-[var(--surface-well)] flex items-center justify-center shrink-0">
                                            {item.kind === 'bible'
                                                ? <BookOpen className="w-5 h-5 text-accent" />
                                                : <CustomHymnalIcon className="w-5 h-5 text-accent" />}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div className="text-sm font-semibold text-stone-100 truncate">
                                                {stripParenCode(item.name)}
                                            </div>
                                            <div className="text-xs text-stone-400 mt-0.5 truncate">
                                                {isRu ? 'Установлено' : isDe ? 'Installiert' : 'Installed'}
                                            </div>
                                        </div>
                                    </div>
                                    <span className="w-10 h-10 rounded-lg bg-accent text-accent-foreground inline-flex items-center justify-center shrink-0 mr-1">
                                        <Check className="w-4 h-4 stroke-[3]" />
                                    </span>
                                </div>
                            );
                        })}

                        {/* Central rounded square shaking & filling Forager-style (zero glow) */}
                        <div className="relative z-10 w-20 h-20 rounded-2xl overflow-hidden bg-[var(--surface-card)] mirato-forager-charge flex items-center justify-center">
                            <div className="absolute inset-0 bg-accent mirato-forager-fill" />
                            <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                className="relative z-10 w-10 h-10 text-accent-foreground"
                                aria-hidden="true"
                            >
                                <path
                                    d="M5 13l4.5 4.5L19 7.5"
                                    stroke="currentColor"
                                    strokeWidth="3"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    className="mirato-check-path"
                                />
                            </svg>
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-col items-center space-y-5">
                        {/* Final locked rounded-square checkmark badge — zero glow */}
                        <div className="w-16 h-16 rounded-2xl bg-accent text-accent-foreground flex items-center justify-center mirato-badge-lock">
                            <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                className="w-8 h-8"
                                aria-hidden="true"
                            >
                                <path
                                    d="M5 13l4.5 4.5L19 7.5"
                                    stroke="currentColor"
                                    strokeWidth="3"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                />
                            </svg>
                        </div>

                        {/* Masked upward reveals for title & subtitle */}
                        <div className="space-y-2.5 max-w-xs">
                            <div className="overflow-hidden">
                                <h3 className="text-2xl font-bold text-white tracking-tight mirato-mask-rise-title">
                                    {title}
                                </h3>
                            </div>
                            <div className="overflow-hidden">
                                <p className="text-[13px] text-stone-400 leading-relaxed mirato-mask-rise-sub">
                                    {subtitle}
                                </p>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Bottom action buttons smoothly fading in after text reveal */}
            <div
                className={
                    phase === 'revealed'
                        ? 'space-y-2.5 pt-2 mirato-buttons-fade'
                        : 'space-y-2.5 pt-2 opacity-0 pointer-events-none'
                }
            >
                <Button
                    size="md"
                    variant="primary"
                    onClick={onStartTour}
                    rightIcon={<ArrowRight className="w-4 h-4" />}
                    className="w-full h-12 px-5 border-0"
                >
                    {isRu ? 'Пройти краткий гайд' : isDe ? 'Kurze Tour starten' : 'Start Interactive Tour'}
                </Button>
                <Button
                    size="md"
                    variant="secondary"
                    onClick={onOpenApp}
                    className="w-full h-12 px-5 border-0 bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)] text-stone-200"
                >
                    {isRu ? 'Открыть приложение' : isDe ? 'App öffnen' : 'Open App'}
                </Button>
            </div>
        </div>
    );
});

OnboardingCompleteStep.displayName = 'OnboardingCompleteStep';
