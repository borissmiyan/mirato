export type PerformanceModePreference = 'auto' | 'high' | 'low';
export type ResolvedPerformanceMode = 'high' | 'low';

const STORAGE_KEY = 'mirato_performance_mode';

interface NavigatorWithDeviceMemory extends Navigator {
    deviceMemory?: number;
}

const listeners = new Set<(mode: ResolvedPerformanceMode) => void>();

/**
 * Reads user preference from localStorage safely.
 */
export function getPerformanceModePreference(): PerformanceModePreference {
    if (typeof localStorage === 'undefined') return 'auto';
    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored === 'high' || stored === 'low' || stored === 'auto') {
            return stored;
        }
    } catch {
        // Ignore storage errors in restricted contexts
    }
    return 'auto';
}

/**
 * Detects whether the current host is a low-end device or running in reduced-motion / safe mode.
 */
export function detectLowEndDevice(): boolean {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;

    const cores = typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : 8;
    const mem = (navigator as NavigatorWithDeviceMemory).deviceMemory;
    const prefersReducedMotion = Boolean(
        window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
    );

    if (prefersReducedMotion) return true;
    if (cores > 0 && cores <= 4) return true;
    if (typeof mem === 'number' && mem > 0 && mem <= 4) return true;

    return false;
}

/**
 * Resolves effective performance mode ('high' | 'low') from preference + hardware detection.
 */
export function resolvePerformanceMode(
    preference: PerformanceModePreference = getPerformanceModePreference()
): ResolvedPerformanceMode {
    if (preference === 'low') return 'low';
    if (preference === 'high') return 'high';
    return detectLowEndDevice() ? 'low' : 'high';
}

/**
 * Returns true if the app is currently running in low-end / lite performance mode.
 */
export function isLowPerformanceMode(): boolean {
    if (typeof document !== 'undefined' && document.documentElement.dataset.perf) {
        return document.documentElement.dataset.perf === 'low';
    }
    return resolvePerformanceMode() === 'low';
}

/**
 * Applies the resolved performance mode to `<html data-perf="high|low">` and notifies subscribers.
 */
export function applyPerformanceMode(
    preference: PerformanceModePreference = getPerformanceModePreference()
): ResolvedPerformanceMode {
    const resolved = resolvePerformanceMode(preference);
    if (typeof document !== 'undefined') {
        document.documentElement.dataset.perf = resolved;
    }
    listeners.forEach((cb) => cb(resolved));
    return resolved;
}

/**
 * Persists preference and immediately applies it to the DOM.
 */
export function setPerformanceModePreference(preference: PerformanceModePreference): ResolvedPerformanceMode {
    if (typeof localStorage !== 'undefined') {
        try {
            localStorage.setItem(STORAGE_KEY, preference);
        } catch {
            // Ignore storage errors
        }
    }
    return applyPerformanceMode(preference);
}

/**
 * Subscribes to performance mode changes. Returns an unsubscribe function.
 */
export function subscribePerformanceMode(cb: (mode: ResolvedPerformanceMode) => void): () => void {
    listeners.add(cb);
    return () => {
        listeners.delete(cb);
    };
}
