import { useEffect } from 'react';
import { useSetAtom } from 'jotai';
import {
    onboardingOpenAtom,
    tourActiveAtom,
    tourStepIndexAtom,
    readDevOnboardingQuery,
    resetOnboardingFlags,
    shouldAutoLaunchOnboarding,
} from '../store/onboardingAtom';

declare global {
    interface Window {
        __miratoOnboarding?: {
            open: () => void;
            reset: () => void;
        };
        __miratoTour?: {
            start: (stepIndex?: number) => void;
            stop: () => void;
        };
    }
}

/**
 * Bootstraps first-run onboarding check (protecting existing users) and exposes
 * localhost/dev triggers (`?onboarding=1`, `?tour=1`, `window.__miratoOnboarding`, `window.__miratoTour`).
 */
export function useOnboardingBootstrap(): void {
    const setOnboardingOpen = useSetAtom(onboardingOpenAtom);
    const setTourActive = useSetAtom(tourActiveAtom);
    const setTourStepIndex = useSetAtom(tourStepIndexAtom);

    useEffect(() => {
        window.__miratoOnboarding = {
            open: () => setOnboardingOpen(true),
            reset: () => {
                resetOnboardingFlags();
                setOnboardingOpen(true);
            },
        };
        window.__miratoTour = {
            start: (stepIndex = 0) => {
                setTourStepIndex(stepIndex);
                setTourActive(true);
            },
            stop: () => setTourActive(false),
        };

        let cancelled = false;
        const init = async () => {
            const devQuery = readDevOnboardingQuery();
            if (devQuery.openTour) {
                setTourStepIndex(0);
                setTourActive(true);
                return;
            }
            const shouldOpen = await shouldAutoLaunchOnboarding();
            if (!cancelled && shouldOpen) {
                setOnboardingOpen(true);
            }
        };
        init();

        return () => {
            cancelled = true;
            delete window.__miratoOnboarding;
            delete window.__miratoTour;
        };
    }, [setOnboardingOpen, setTourActive, setTourStepIndex]);
}
