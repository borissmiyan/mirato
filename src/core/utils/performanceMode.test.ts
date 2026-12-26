import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
    applyPerformanceMode,
    detectLowEndDevice,
    getPerformanceModePreference,
    isLowPerformanceMode,
    resolvePerformanceMode,
    setPerformanceModePreference,
    subscribePerformanceMode,
} from './performanceMode';

describe('performanceMode', () => {
    const origHardwareConcurrency = Object.getOwnPropertyDescriptor(navigator, 'hardwareConcurrency');
    const origDeviceMemory = Object.getOwnPropertyDescriptor(navigator, 'deviceMemory');

    beforeEach(() => {
        localStorage.clear();
        delete document.documentElement.dataset.perf;
        Object.defineProperty(navigator, 'hardwareConcurrency', { value: 8, configurable: true });
        Object.defineProperty(navigator, 'deviceMemory', { value: 16, configurable: true });
    });

    afterEach(() => {
        if (origHardwareConcurrency) {
            Object.defineProperty(navigator, 'hardwareConcurrency', origHardwareConcurrency);
        }
        if (origDeviceMemory) {
            Object.defineProperty(navigator, 'deviceMemory', origDeviceMemory);
        } else {
            delete (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
        }
        vi.restoreAllMocks();
    });

    it('defaults to auto preference and resolves high on capable hardware', () => {
        expect(getPerformanceModePreference()).toBe('auto');
        expect(detectLowEndDevice()).toBe(false);
        expect(resolvePerformanceMode('auto')).toBe('high');
    });

    it('auto-detects low performance mode when CPU cores <= 4', () => {
        Object.defineProperty(navigator, 'hardwareConcurrency', { value: 4, configurable: true });
        expect(detectLowEndDevice()).toBe(true);
        expect(resolvePerformanceMode('auto')).toBe('low');
    });

    it('auto-detects low performance mode when deviceMemory <= 4 GB', () => {
        Object.defineProperty(navigator, 'deviceMemory', { value: 4, configurable: true });
        expect(detectLowEndDevice()).toBe(true);
        expect(resolvePerformanceMode('auto')).toBe('low');
    });

    it('respects explicit low and high preferences overriding hardware detection', () => {
        Object.defineProperty(navigator, 'hardwareConcurrency', { value: 2, configurable: true });
        expect(resolvePerformanceMode('high')).toBe('high');

        Object.defineProperty(navigator, 'hardwareConcurrency', { value: 16, configurable: true });
        expect(resolvePerformanceMode('low')).toBe('low');
    });

    it('persists preference, sets data-perf attribute, and notifies subscribers', () => {
        const listener = vi.fn();
        const unsub = subscribePerformanceMode(listener);

        const resolved = setPerformanceModePreference('low');
        expect(resolved).toBe('low');
        expect(document.documentElement.dataset.perf).toBe('low');
        expect(isLowPerformanceMode()).toBe(true);
        expect(listener).toHaveBeenCalledWith('low');

        applyPerformanceMode('high');
        expect(document.documentElement.dataset.perf).toBe('high');
        expect(isLowPerformanceMode()).toBe(false);

        unsub();
    });
});
