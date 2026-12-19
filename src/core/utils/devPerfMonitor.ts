import { db } from '@/core/db';
import { ipcService } from '@/core/services/ipcService';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { useBibleStore } from '@/features/bible-browser/store/bibleStore';
import { usePresenterStore } from '@/features/presenter/store/presenterStore';

interface MemoryInfo {
    usedJSHeapSize: number;
    totalJSHeapSize: number;
    jsHeapSizeLimit: number;
}

interface PerfWindow extends Window {
    __miratoPerf?: () => void;
    __miratoPerfStop?: () => void;
}

const REPORT_INTERVAL_MS = 5000;
const JANK_FRAME_MS = 20;
const FREEZE_FRAME_MS = 50;

let activeStopper: (() => void) | null = null;

function isLocalhostDev(): boolean {
    if (!import.meta.env.DEV || import.meta.env.MODE === 'test') return false;
    if (typeof window === 'undefined') return false;
    const host = window.location?.hostname || '';
    return host === 'localhost' || host === '127.0.0.1';
}

function getHeapMB(): { used: number; total: number } | null {
    const mem = (performance as Performance & { memory?: MemoryInfo }).memory;
    if (!mem) return null;
    return {
        used: +(mem.usedJSHeapSize / (1024 * 1024)).toFixed(1),
        total: +(mem.totalJSHeapSize / (1024 * 1024)).toFixed(1),
    };
}

function topEntries(map: Map<string, number>, limit = 5): string {
    if (map.size === 0) return 'none';
    return [...map.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([k, v]) => `${k}:${v}`)
        .join(', ');
}

/**
 * Starts comprehensive DEV-only localhost performance & leak telemetry in the console.
 * Measures: FPS / jank / long tasks, JS heap growth, DOM node count, active intervals,
 * active Blob URLs, IPC traffic by channel, Zustand store updates, and Dexie ops by table.
 */
export function startDevPerfMonitor(): () => void {
    if (!isLocalhostDev()) return () => {};
    if (activeStopper) return activeStopper;

    // 1. Frame timing / FPS / Jank tracker
    let frameCount = 0;
    let jankFrames = 0;
    let freezeFrames = 0;
    let maxFrameMs = 0;
    let lastFrameTs = performance.now();
    let rafId = 0;
    let stopped = false;

    const tick = (now: number) => {
        if (stopped) return;
        const dt = now - lastFrameTs;
        lastFrameTs = now;
        // Ignore background/occluded window rAF pauses (> 1s or document hidden)
        if (!document.hidden && dt < 1000) {
            frameCount++;
            if (dt > maxFrameMs) maxFrameMs = dt;
            if (dt > JANK_FRAME_MS) jankFrames++;
            if (dt > FREEZE_FRAME_MS) {
                freezeFrames++;
                console.warn(`[PerfMonitor] Freeze frame: ${dt.toFixed(1)}ms`);
            }
        }
        rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    // 2. Long Tasks observer (> 50ms main-thread blocks)
    let longTaskCount = 0;
    let longTaskTotalMs = 0;
    let longTaskObserver: PerformanceObserver | null = null;
    if (typeof PerformanceObserver !== 'undefined') {
        try {
            longTaskObserver = new PerformanceObserver((list) => {
                for (const entry of list.getEntries()) {
                    longTaskCount++;
                    longTaskTotalMs += entry.duration;
                    if (entry.duration >= 80) {
                        console.warn(`[PerfMonitor] LongTask: ${entry.duration.toFixed(1)}ms (${entry.name})`);
                    }
                }
            });
            longTaskObserver.observe({ entryTypes: ['longtask'] });
        } catch {
            longTaskObserver = null;
        }
    }

    // 3. Memory baseline
    const startHeap = getHeapMB();
    let prevHeapUsed = startHeap?.used ?? 0;
    let prevDomCount = document.getElementsByTagName('*').length;

    // 4. Active Blob URL tracker (non-intrusive wrapper preserving existing debugger)
    let activeBlobUrls = 0;
    let blobsCreatedWindow = 0;
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = function (obj: Blob | MediaSource) {
        activeBlobUrls++;
        blobsCreatedWindow++;
        return origCreateObjectURL.call(URL, obj);
    };
    URL.revokeObjectURL = function (url: string) {
        if (activeBlobUrls > 0) activeBlobUrls--;
        return origRevokeObjectURL.call(URL, url);
    };

    // 5. Active setInterval leak tracker
    const activeIntervals = new Set<number>();
    const origSetInterval = window.setInterval;
    const origClearInterval = window.clearInterval;
    window.setInterval = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) => {
        const id = origSetInterval.call(window, handler, timeout, ...args);
        activeIntervals.add(id);
        return id;
    }) as typeof window.setInterval;
    window.clearInterval = ((id?: number) => {
        if (typeof id === 'number') activeIntervals.delete(id);
        return origClearInterval.call(window, id);
    }) as typeof window.clearInterval;

    // 6. IPC traffic counter (wraps mutable ipcService instead of frozen contextBridge object)
    const ipcCounts = new Map<string, number>();
    const origIpcSend = ipcService.send.bind(ipcService);
    const origIpcInvoke = ipcService.invoke.bind(ipcService);
    try {
        ipcService.send = (channel: string, ...args: unknown[]) => {
            const sub = typeof args[0] === 'string' ? `:${args[0]}` : '';
            const key = `send:${channel}${sub}`;
            ipcCounts.set(key, (ipcCounts.get(key) || 0) + 1);
            return origIpcSend(channel, ...args);
        };
        ipcService.invoke = <T = unknown>(channel: string, ...args: unknown[]): Promise<T> => {
            const key = `invoke:${channel}`;
            ipcCounts.set(key, (ipcCounts.get(key) || 0) + 1);
            return origIpcInvoke(channel, ...args) as Promise<T>;
        };
    } catch {
        // Safe fallback if ipcService is frozen
    }

    // 7. Zustand store mutation counters
    const storeUpdates = new Map<string, number>();
    const unsubPres = usePresentationStore.subscribe(() => {
        storeUpdates.set('presentation', (storeUpdates.get('presentation') || 0) + 1);
    });
    const unsubBible = useBibleStore.subscribe(() => {
        storeUpdates.set('bible', (storeUpdates.get('bible') || 0) + 1);
    });
    const unsubSettings = usePresenterStore.subscribe(() => {
        storeUpdates.set('presenter', (storeUpdates.get('presenter') || 0) + 1);
    });

    // 8. Dexie DB operation counter by table & op
    const dbCounts = new Map<string, number>();
    try {
        db.use({
            stack: 'dbcore',
            name: 'devPerfMonitor',
            create(downlevelDatabase) {
                return {
                    ...downlevelDatabase,
                    table(tableName: string) {
                        const downlevelTable = downlevelDatabase.table(tableName);
                        const bump = (op: string) => {
                            const key = `${tableName}.${op}`;
                            dbCounts.set(key, (dbCounts.get(key) || 0) + 1);
                        };
                        return {
                            ...downlevelTable,
                            get(req) { bump('get'); return downlevelTable.get(req); },
                            getMany(req) { bump('getMany'); return downlevelTable.getMany(req); },
                            query(req) { bump('query'); return downlevelTable.query(req); },
                            count(req) { bump('count'); return downlevelTable.count(req); },
                            openCursor(req) { bump('cursor'); return downlevelTable.openCursor(req); },
                            mutate(req) { bump(`mutate:${req.type}`); return downlevelTable.mutate(req); },
                        };
                    },
                };
            },
        });
    } catch {
        // Ignore if Dexie already initialized in a non-middleware state
    }

    // 9. Periodic 5-second diagnostic report
    let lastReportTs = performance.now();
    const emitReport = (manual = false) => {
        const now = performance.now();
        const elapsedSec = Math.max(0.1, (now - lastReportTs) / 1000);
        const fps = Math.round(frameCount / elapsedSec);
        const heap = getHeapMB();
        const heapDelta = heap ? +(heap.used - prevHeapUsed).toFixed(1) : 0;
        const heapSinceStart = heap && startHeap ? +(heap.used - startHeap.used).toFixed(1) : 0;
        const domCount = document.getElementsByTagName('*').length;
        const domDelta = domCount - prevDomCount;
        const mediaEls = {
            video: document.getElementsByTagName('video').length,
            img: document.getElementsByTagName('img').length,
            canvas: document.getElementsByTagName('canvas').length,
        };
        const totalDbOps = [...dbCounts.values()].reduce((a, b) => a + b, 0);
        const totalIpcOps = [...ipcCounts.values()].reduce((a, b) => a + b, 0);
        const totalStoreOps = [...storeUpdates.values()].reduce((a, b) => a + b, 0);
        const isAlert = freezeFrames > 0 || longTaskCount > 0 || heapDelta > 20 || totalDbOps > 100 || totalIpcOps > 80 || totalStoreOps > 50;

        const summary = {
            fps,
            maxFrameMs: +maxFrameMs.toFixed(1),
            jankFrames,
            freezeFrames,
            longTasks: `${longTaskCount} (${Math.round(longTaskTotalMs)}ms)`,
            heapMB: heap ? `${heap.used}/${heap.total} (Δ${heapDelta >= 0 ? '+' : ''}${heapDelta}MB, total ${heapSinceStart >= 0 ? '+' : ''}${heapSinceStart}MB)` : 'n/a',
            dom: `${domCount} (Δ${domDelta >= 0 ? '+' : ''}${domDelta}) [v:${mediaEls.video} i:${mediaEls.img} c:${mediaEls.canvas}]`,
            intervals: activeIntervals.size,
            blobs: `${activeBlobUrls} active (+${blobsCreatedWindow})`,
            stores: `${totalStoreOps} [${topEntries(storeUpdates)}]`,
            dexie: `${totalDbOps} [${topEntries(dbCounts)}]`,
            ipc: `${totalIpcOps} [${topEntries(ipcCounts)}]`,
        };

        const logger = isAlert ? console.warn : console.info;
        logger(
            `%c[PerfMonitor${manual ? ' SNAPSHOT' : ''}]%c ${fps}fps | max:${summary.maxFrameMs}ms | heap:${summary.heapMB} | dom:${domCount} | db:${totalDbOps} | ipc:${totalIpcOps} | stores:${totalStoreOps}`,
            isAlert ? 'color:#f59e0b;font-weight:700' : 'color:#34d399;font-weight:700',
            'color:inherit',
            summary
        );

        // Reset window counters
        if (heap) prevHeapUsed = heap.used;
        prevDomCount = domCount;
        lastReportTs = now;
        frameCount = 0;
        jankFrames = 0;
        freezeFrames = 0;
        maxFrameMs = 0;
        longTaskCount = 0;
        longTaskTotalMs = 0;
        blobsCreatedWindow = 0;
        ipcCounts.clear();
        storeUpdates.clear();
        dbCounts.clear();
    };

    const reportTimer = origSetInterval.call(window, () => emitReport(false), REPORT_INTERVAL_MS);

    const stop = () => {
        if (stopped) return;
        stopped = true;
        cancelAnimationFrame(rafId);
        origClearInterval.call(window, reportTimer);
        longTaskObserver?.disconnect();
        unsubPres();
        unsubBible();
        unsubSettings();
        URL.createObjectURL = origCreateObjectURL;
        URL.revokeObjectURL = origRevokeObjectURL;
        window.setInterval = origSetInterval;
        window.clearInterval = origClearInterval;
        try {
            ipcService.send = origIpcSend;
            ipcService.invoke = origIpcInvoke;
        } catch {
            // Safe no-op
        }
        delete (window as PerfWindow).__miratoPerf;
        delete (window as PerfWindow).__miratoPerfStop;
        activeStopper = null;
        console.info('[PerfMonitor] Stopped.');
    };

    (window as PerfWindow).__miratoPerf = () => emitReport(true);
    (window as PerfWindow).__miratoPerfStop = stop;
    activeStopper = stop;

    console.info(
        '%c[PerfMonitor]%c Active on localhost (5s reports). Call window.__miratoPerf() for instant snapshot or window.__miratoPerfStop() to mute.',
        'color:#34d399;font-weight:700',
        'color:inherit'
    );

    return stop;
}
