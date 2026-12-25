import { useState, useEffect, useMemo, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db';
import { IMediaItem, MediaType, MediaColorTag } from '@/core/types';
import { getLocalResourceUrl } from '@/core/hooks/useMediaUrl';
import { IpcService } from '@/core/services/ipcService';
import {
  MediaSortOrder,
  UseMediaPoolDataReturn,
  isRealDiskPath,
  computeBinPath,
  filterAndSortMediaItems,
  probeAudioDuration,
} from './mediaPoolDataUtils';

export type { MediaSortOrder, UseMediaPoolDataReturn };

/**
 * Hook to manage media pool data: bins, media items, nested folders, tag filtering, and duration preloading.
 */
export function useMediaPoolData(
  filter: MediaType | 'all',
  activeBinId: string | null,
  searchQuery: string = '',
  sortBy: MediaSortOrder = 'date-desc',
  tagFilter: MediaColorTag | 'all' = 'all'
): UseMediaPoolDataReturn {
  const [mediaTimes, setMediaTimes] = useState<Record<string, { current: number; duration: number }>>({});
  const mediaTimesRef = useRef(mediaTimes);
  mediaTimesRef.current = mediaTimes;

  const rawBins = useLiveQuery(() => db.mediaBins.orderBy('createdAt').toArray(), []);
  const allBins = useMemo(() => rawBins || [], [rawBins]);

  // Sub-bins: show root bins if activeBinId is null, or children of activeBinId
  const bins = useMemo(
    () => (activeBinId ? allBins.filter(b => b.parentId === activeBinId) : allBins.filter(b => !b.parentId)),
    [allBins, activeBinId]
  );

  const activeBin = useMemo(
    () => (activeBinId ? (allBins.find(b => b.id === activeBinId) ?? null) : null),
    [allBins, activeBinId]
  );

  const binPath = useMemo(() => computeBinPath(activeBin, allBins), [activeBin, allBins]);

  const mediaItems = useLiveQuery(
    async () => {
      const collection = filter === 'all'
        ? db.mediaPool.orderBy('createdAt').reverse()
        : db.mediaPool.where('type').equals(filter).reverse();

      const items = await collection.toArray();
      // Drop raw binary blobs from the in-memory array to save V8 heap and prevent memory bloat
      return items.map(({ data, ...item }) => item as IMediaItem);
    },
    [filter]
  );

  const visibleItems = useMemo(
    () => filterAndSortMediaItems(mediaItems, activeBinId, tagFilter, searchQuery, sortBy),
    [mediaItems, activeBinId, searchQuery, sortBy, tagFilter]
  );

  // File integrity check: Verify that local files still exist on disk (debounced and guarded)
  useEffect(() => {
    if (!IpcService.isElectron()) return;

    const itemsToCheck = visibleItems.filter(i => !i.data && isRealDiskPath(i.path));
    if (itemsToCheck.length === 0) return;

    let isCancelled = false;
    const checkTimer = setTimeout(async () => {
      for (const item of itemsToCheck) {
        if (isCancelled) return;
        try {
          const stats = await IpcService.invoke('get-file-stats', item.path);
          if (isCancelled) return;
          const isMissing = !stats;
          if (item.isMissing !== isMissing) {
            await db.mediaPool.update(item.id, { isMissing });
          }
        } catch {
          if (isCancelled) return;
          if (!item.isMissing) {
            await db.mediaPool.update(item.id, { isMissing: true });
          }
        }
      }
    }, 500);

    return () => {
      isCancelled = true;
      clearTimeout(checkTimer);
    };
  }, [visibleItems, activeBinId]);

  // Preload audio durations for disk-backed audio items sequentially using a single Audio element
  useEffect(() => {
    const audioOnly = visibleItems.filter(i =>
      i.type === 'audio' &&
      !i.duration &&
      !mediaTimesRef.current[i.id] &&
      !i.isMissing &&
      isRealDiskPath(i.path)
    );
    if (audioOnly.length === 0) return;

    let isCancelled = false;
    const probeAudio = new Audio();
    probeAudio.preload = 'metadata';

    const probeSequentially = async () => {
      for (const item of audioOnly) {
        if (isCancelled) break;
        const url = getLocalResourceUrl(item.path);
        if (!url) continue;

        const dur = await probeAudioDuration(probeAudio, url);
        if (isCancelled) break;
        if (dur && isFinite(dur) && dur > 0) {
          setMediaTimes(prev => ({
            ...prev,
            [item.id]: prev[item.id] ?? { current: 0, duration: dur }
          }));
          db.mediaPool.update(item.id, { duration: Math.round(dur) }).catch(() => {});
        }
      }
    };

    probeSequentially();

    return () => {
      isCancelled = true;
      probeAudio.src = '';
      probeAudio.load();
    };
  }, [visibleItems]);

  const stableMediaItems = useMemo(() => mediaItems || [], [mediaItems]);

  return {
    bins,
    allBins,
    binPath,
    mediaItems: stableMediaItems,
    visibleItems,
    activeBin,
    mediaTimes,
    setMediaTimes
  };
}
