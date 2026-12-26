import { ISlide, ICanvasSlide, IVideoSlide } from '@/core/types';
import { ThumbnailService } from './ThumbnailService';

export const THUMBNAIL_BAKE_DELAY_MS = 5000;
const MAX_CACHE_ENTRIES = 160;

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
        delayMs = THUMBNAIL_BAKE_DELAY_MS
    ): () => void {
        const cached = this.get(slide.id, contentHash);
        if (cached) {
            onReady(cached);
            return () => {};
        }

        this.cancelBake(slide.id);

        let cancelled = false;
        const timer = setTimeout(async () => {
            this.pendingTimers.delete(slide.id);
            if (cancelled) return;
            try {
                const blob = await ThumbnailService.generateForSlide(slide, 256, 144);
                if (cancelled || !blob) return;
                const url = this.set(slide.id, contentHash, blob);
                onReady(url);
            } catch {
                // Fallback to live SlideContentRenderer
            }
        }, delayMs);

        this.pendingTimers.set(slide.id, timer);

        return () => {
            cancelled = true;
            this.cancelBake(slide.id);
        };
    }

    cancelBake(slideId: string): void {
        const timer = this.pendingTimers.get(slideId);
        if (timer !== undefined) {
            clearTimeout(timer);
            this.pendingTimers.delete(slideId);
        }
    }

    clear(): void {
        this.pendingTimers.forEach((timer) => clearTimeout(timer));
        this.pendingTimers.clear();
        this.cache.forEach((entry) => URL.revokeObjectURL(entry.url));
        this.cache.clear();
    }
}

export const slideThumbnailCache = new SlideThumbnailCache();
