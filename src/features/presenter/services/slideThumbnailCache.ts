import { ISlide, ICanvasSlide, IVideoSlide, ITemplate } from '@/core/types';
import { ThumbnailService } from './ThumbnailService';

export const THUMBNAIL_BAKE_DELAY_MS = 5000;
export const INITIAL_THUMBNAIL_BAKE_DELAY_MS = 350;
const MAX_CACHE_ENTRIES = 240;

interface CachedThumbEntry {
    hash: string;
    url: string;
}

/**
 * Fast deterministic string hash (FNV-1a 32-bit) for slide visual content.
 */
function fnv1aHash(input: string): string {
    let hash = 0x811c9dc5;
    for (let i = 0; i < input.length; i++) {
        hash ^= input.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(36);
}

/**
 * Computes a lightweight content hash for a slide so static previews are
 * re-baked strictly when visual properties change.
 */
export function computeSlideContentHash(slide: ISlide): string {
    if (slide.type === 'video') {
        const v = slide as IVideoSlide;
        return fnv1aHash(JSON.stringify({
            t: slide.type,
            m: v.videoSettings?.mediaId ?? '',
            p: v.videoSettings?.posterFrame ? v.videoSettings.posterFrame.slice(0, 64) : '',
            s: v.videoSettings?.scaling ?? '',
        }));
    }
    if (slide.type === 'normal') {
        const c = slide as ICanvasSlide;
        return fnv1aHash(JSON.stringify({
            t: slide.type,
            tpl: slide.templateId ?? '',
            blk: slide.blockId ?? '',
            bg: c.backgroundOverride ?? null,
            vars: c.content?.variables ?? null,
            items: c.content?.canvasItems ?? null,
            tmr: c.timerSettings ?? null,
        }));
    }
    return fnv1aHash(JSON.stringify({
        t: slide.type,
        tpl: slide.templateId ?? '',
        blk: slide.blockId ?? '',
    }));
}

/**
 * Lazy 5-second debounced static thumbnail cache for timeline slides.
 * - While a slide is actively edited, live preview updates in real time.
 * - 5 seconds after the last change, bakes a static WebP thumbnail once and caches it by contentHash.
 * - If contentHash is unchanged, serves the cached ObjectURL with zero DOM re-rendering.
 * - Revokes evicted ObjectURLs to guarantee zero memory leaks.
 */
class SlideThumbnailCache {
    private cache = new Map<string, CachedThumbEntry>();
    private pendingTimers = new Map<string, ReturnType<typeof setTimeout>>();

    get(slideId: string, contentHash: string): string | null {
        const entry = this.cache.get(slideId);
        if (!entry || entry.hash !== contentHash) return null;
        // Refresh LRU position
        this.cache.delete(slideId);
        this.cache.set(slideId, entry);
        return entry.url;
    }

    /**
     * O(1) non-mutating peek by slideId for ultra-cheap virtualized placeholders
     * without recomputing content hashes on every scroll frame.
     */
    peek(slideId: string): string | null {
        return this.cache.get(slideId)?.url ?? null;
    }

    set(slideId: string, contentHash: string, blob: Blob): string {
        const existing = this.cache.get(slideId);
        if (existing) {
            URL.revokeObjectURL(existing.url);
            this.cache.delete(slideId);
        }

        while (this.cache.size >= MAX_CACHE_ENTRIES) {
            const oldestKey = this.cache.keys().next().value;
            if (!oldestKey) break;
            const oldest = this.cache.get(oldestKey);
            if (oldest) URL.revokeObjectURL(oldest.url);
            this.cache.delete(oldestKey);
        }

        const url = URL.createObjectURL(blob);
        this.cache.set(slideId, { hash: contentHash, url });
        return url;
    }

    scheduleBake(
        slide: ISlide,
        contentHash: string,
        onReady: (url: string) => void,
        delayMs = THUMBNAIL_BAKE_DELAY_MS,
        cacheKey: string = slide.id,
        template?: ITemplate
    ): () => void {
        const cached = this.get(cacheKey, contentHash);
        if (cached) {
            onReady(cached);
            return () => {};
        }

        this.cancelBake(cacheKey);

        let cancelled = false;
        const timer = setTimeout(async () => {
            this.pendingTimers.delete(cacheKey);
            if (cancelled) return;
            try {
                const blob = template
                    ? await ThumbnailService.generateForSlide(slide, 256, 144, template)
                    : await ThumbnailService.generateForSlide(slide, 256, 144);
                if (cancelled || !blob) return;
                const url = this.set(cacheKey, contentHash, blob);
                onReady(url);
            } catch {
                // Fallback to live SlideContentRenderer
            }
        }, delayMs);

        this.pendingTimers.set(cacheKey, timer);

        return () => {
            cancelled = true;
            this.cancelBake(cacheKey);
        };
    }

    cancelBake(slideId: string): void {
        const timer = this.pendingTimers.get(slideId);
        if (timer !== undefined) {
            clearTimeout(timer);
            this.pendingTimers.delete(slideId);
        }
    }

    /**
     * Background idle pre-baking of static WebP thumbnails (1 slide per idle slice)
     * so scrolling through large timelines hits cached <img> thumbnails immediately.
     * Cancels cleanly when scrolling starts, presentation changes, or component unmounts.
     */
    prewarmIdle(
        slides: ISlide[],
        options: { maxCount?: number; stepDelayMs?: number; startIndex?: number } = {}
    ): () => void {
        const maxCount = options.maxCount ?? 120;
        const stepDelayMs = options.stepDelayMs ?? 120;
        const clampedStart = Math.max(0, Math.min(slides.length - 1, options.startIndex ?? 0));
        // Build spiral order radiating outward from the current viewport index
        const order: number[] = [];
        if (slides.length > 0) {
            order.push(clampedStart);
            for (let offset = 1; order.length < slides.length; offset++) {
                if (clampedStart + offset < slides.length) order.push(clampedStart + offset);
                if (clampedStart - offset >= 0) order.push(clampedStart - offset);
            }
        }

        let cancelled = false;
        let idleId: number | null = null;
        let timerId: ReturnType<typeof setTimeout> | null = null;
        let cursor = 0;
        let bakedCount = 0;
        const failedIds = new Set<string>();

        const hasRic = typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function';

        const scheduleNext = () => {
            if (cancelled || bakedCount >= maxCount || cursor >= order.length) return;
            timerId = setTimeout(() => {
                timerId = null;
                if (cancelled) return;
                if (hasRic) {
                    idleId = window.requestIdleCallback(() => {
                        idleId = null;
                        void runStep();
                    }, { timeout: 2000 });
                } else {
                    void runStep();
                }
            }, stepDelayMs);
        };

        const runStep = async () => {
            if (cancelled || bakedCount >= maxCount) return;
            while (cursor < order.length) {
                const idx = order[cursor++];
                const slide = idx !== undefined ? slides[idx] : undefined;
                if (!slide || slide.type !== 'normal' || slide.thumbnailUrl || failedIds.has(slide.id)) {
                    continue;
                }
                const hash = computeSlideContentHash(slide);
                if (this.get(slide.id, hash)) {
                    continue;
                }
                try {
                    const blob = await ThumbnailService.generateForSlide(slide, 256, 144);
                    if (cancelled) return;
                    if (blob) {
                        this.set(slide.id, hash, blob);
                        bakedCount++;
                    } else {
                        failedIds.add(slide.id);
                    }
                } catch {
                    failedIds.add(slide.id);
                }
                break;
            }
            scheduleNext();
        };

        scheduleNext();

        return () => {
            cancelled = true;
            if (timerId !== null) {
                clearTimeout(timerId);
                timerId = null;
            }
            if (idleId !== null && typeof window !== 'undefined' && typeof window.cancelIdleCallback === 'function') {
                window.cancelIdleCallback(idleId);
                idleId = null;
            }
        };
    }

    clear(): void {
        this.pendingTimers.forEach((timer) => clearTimeout(timer));
        this.pendingTimers.clear();
        this.cache.forEach((entry) => URL.revokeObjectURL(entry.url));
        this.cache.clear();
    }
}

export const slideThumbnailCache = new SlideThumbnailCache();
