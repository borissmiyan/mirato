import { useEffect } from 'react';
import { startDevPerfMonitor } from '@/core/utils/devPerfMonitor';

interface PerfWindow extends Window {
    __miratoPerfStart?: () => () => void;
}

function isPerfQueryEnabled(): boolean {
    if (typeof window === 'undefined') return false;
    if (new URLSearchParams(window.location.search).get('perf') === '1') return true;
    const hashQueryIdx = window.location.hash.indexOf('?');
    if (hashQueryIdx !== -1) {
        return new URLSearchParams(window.location.hash.slice(hashQueryIdx + 1)).get('perf') === '1';
    }
    return false;
}

/**
 * PerformanceMonitor Component
 * Opt-in DEV-only localhost performance & leak telemetry (`?perf=1` or `window.__miratoPerfStart()`).
 */
export const PerformanceMonitor = () => {
    useEffect(() => {
        if (!import.meta.env.DEV) return;

        const w = window as PerfWindow;
        w.__miratoPerfStart = () => startDevPerfMonitor();

        let stop: (() => void) | undefined;
        if (isPerfQueryEnabled()) {
            stop = startDevPerfMonitor();
        }

        return () => {
            stop?.();
            delete w.__miratoPerfStart;
        };
    }, []);

    return null;
};
