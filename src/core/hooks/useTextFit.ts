import { useState, useLayoutEffect, useCallback, useRef, useEffect } from 'react';

interface UseTextFitOptions {
    text: string;
    containerRef: React.RefObject<HTMLDivElement | null>;
    minFontSize?: number; // in px
    maxFontSize?: number; // in px
    precision?: number;
    safetyMargin?: number; // in pixels
    enabled?: boolean;
}

/**
 * Hook for calculating the largest font size that fits within a container using binary search.
 * Includes a debounce mechanism to prevent layout thrashing during window resize.
 */
export function useTextFit({
    text,
    containerRef,
    minFontSize = 8,      // 0.5rem * 16
    maxFontSize = 1600,   // 100rem * 16
    precision = 0.5,      // 0.5px is enough for visual smoothness
    safetyMargin = 8,
    enabled = true,
}: UseTextFitOptions) {
    const [fontSize, setFontSize] = useState(maxFontSize);
    const [isReady, setIsReady] = useState(false);
    const isReadyRef = useRef(false);
    const contentRef = useRef<HTMLDivElement>(null);

    const calculateFit = useCallback(() => {
        if (!enabled) return;
        const container = containerRef.current;
        const content = contentRef.current;
        if (!container || !content) return;

        const availableHeight = container.clientHeight - safetyMargin;
        const availableWidth = container.clientWidth - safetyMargin;

        // Защита от монтирования в скрытом превью (размеры 0х0)
        if (availableHeight <= 0 || availableWidth <= 0) {
            isReadyRef.current = false;
            setIsReady(false);
            return;
        }

        let lo = minFontSize;
        let hi = maxFontSize;

        // Сохраняем оригинальные стили перед мутациями
        const originalFontSize = content.style.fontSize;
        const originalMaxWidth = content.style.maxWidth;
        const originalWidth = content.style.width;

        // Форсируем ширину для корректного замера переносов
        content.style.width = `${availableWidth}px`;
        content.style.maxWidth = `${availableWidth}px`;

        // Бинарный поиск оптимального размера
        while (hi - lo > precision) {
            const mid = (lo + hi) / 2;
            content.style.fontSize = `${mid}px`;

            const maxAllowedWidth = Math.max(availableWidth, content.clientWidth) + 1;
            const fits = content.scrollHeight <= availableHeight && content.scrollWidth <= maxAllowedWidth;

            if (fits) {
                lo = mid; // Текст влез, пробуем сделать больше
            } else {
                hi = mid; // Текст не влез, нужно уменьшать
            }
        }

        // Возвращать стили на место, чтобы не ломать поток рендеринга React
        content.style.fontSize = originalFontSize;
        content.style.width = originalWidth;
        content.style.maxWidth = originalMaxWidth;

        setFontSize(lo);
        isReadyRef.current = true;
        setIsReady(true);
    }, [containerRef, minFontSize, maxFontSize, precision, safetyMargin, enabled]);

    useLayoutEffect(() => {
        if (!enabled) return;
        calculateFit();
    }, [calculateFit, text, enabled]);

    // Реактивный расчет: следит за физическим размером контейнера и показом скрытого prewarm-окна проектора
    useEffect(() => {
        if (!enabled) return;
        const container = containerRef.current;
        if (!container) return;

        let timeoutId: ReturnType<typeof setTimeout> | undefined;
        let rafId: number | undefined;
        let lastWidth = container.clientWidth;
        let lastHeight = container.clientHeight;

        if (!isReadyRef.current && lastWidth > 0 && lastHeight > 0) {
            calculateFit();
        }

        const observer = new ResizeObserver((entries) => {
            const entry = entries[0];
            if (!entry) return;

            const { width, height } = entry.contentRect;
            if (width <= 0 || height <= 0) return;

            // If initial layout measured 0x0 (e.g. hidden prewarmed projector), fit immediately with 0ms delay
            if (!isReadyRef.current) {
                lastWidth = width;
                lastHeight = height;
                rafId = requestAnimationFrame(() => calculateFit());
                return;
            }

            // AI Performance Optimization: Only recalculate if size has changed meaningfully (> 2px)
            if (Math.abs(width - lastWidth) < 2 && Math.abs(height - lastHeight) < 2) return;

            lastWidth = width;
            lastHeight = height;

            if (timeoutId) clearTimeout(timeoutId);

            // Increase delay slightly for better batching
            timeoutId = setTimeout(() => {
                rafId = requestAnimationFrame(() => calculateFit());
            }, 200);
        });

        observer.observe(container);

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible' && !isReadyRef.current) {
                rafId = requestAnimationFrame(() => calculateFit());
            }
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);

        return () => {
            observer.disconnect();
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            if (timeoutId) clearTimeout(timeoutId);
            if (rafId !== undefined) cancelAnimationFrame(rafId);
        };
    }, [calculateFit, containerRef, enabled]);


    return { fontSize, isReady, contentRef };
}
