import { atom } from 'jotai';
import { db } from '@/core/db';

const ONBOARDING_COMPLETED_KEY = 'mirato_onboarding_completed_v1';
const TOUR_COMPLETED_KEY = 'mirato_tour_completed_v1';

export const onboardingOpenAtom = atom<boolean>(false);
export const tourActiveAtom = atom<boolean>(false);
export const tourStepIndexAtom = atom<number>(0);

export function isOnboardingCompleted(): boolean {
    try {
        return localStorage.getItem(ONBOARDING_COMPLETED_KEY) === 'true';
    } catch {
        return false;
    }
}

export function markOnboardingCompleted(): void {
    try {
        localStorage.setItem(ONBOARDING_COMPLETED_KEY, 'true');
    } catch { /* ignore */ }
}

export function resetOnboardingFlags(): void {
    try {
        localStorage.removeItem(ONBOARDING_COMPLETED_KEY);
        localStorage.removeItem(TOUR_COMPLETED_KEY);
    } catch { /* ignore */ }
}

export function markTourCompleted(): void {
    try {
        localStorage.setItem(TOUR_COMPLETED_KEY, 'true');
    } catch { /* ignore */ }
}

/**
 * Checks URL query parameters for localhost/dev testing:
 *   `?onboarding=1` -> opens Onboarding Wizard immediately
 *   `?tour=1`       -> opens Interactive Spotlight Tour immediately
 */
export function readDevOnboardingQuery(): { openOnboarding: boolean; openTour: boolean } {
    try {
        const search = window.location.search || (window.location.hash.includes('?')
            ? window.location.hash.slice(window.location.hash.indexOf('?'))
            : '');
        const params = new URLSearchParams(search);
        return {
            openOnboarding: params.get('onboarding') === '1',
            openTour: params.get('tour') === '1',
        };
    } catch {
        return { openOnboarding: false, openTour: false };
    }
}

/**
 * Protects existing users (v2.4.4 -> v2.5.0):
 * Auto-launches Onboarding ONLY on a truly fresh install with zero translations,
 * zero hymnals, and zero user services. Existing users are marked completed automatically.
 */
export async function shouldAutoLaunchOnboarding(): Promise<boolean> {
    const devQuery = readDevOnboardingQuery();
    if (devQuery.openOnboarding) return true;
    if (isOnboardingCompleted()) return false;

    const [transCount, hymnalsCount, servicesCount] = await Promise.all([
        db.translations.count(),
        db.hymnals.count(),
        db.serviceFiles.count(),
    ]);

    if (transCount > 0 || hymnalsCount > 0 || servicesCount > 0) {
        markOnboardingCompleted();
        return false;
    }

    return true;
}
