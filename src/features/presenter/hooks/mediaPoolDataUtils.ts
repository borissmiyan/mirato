import { IMediaItem, IMediaBin, MediaColorTag } from '@/core/types';

export type MediaSortOrder = 'date-desc' | 'date-asc' | 'name-asc' | 'name-desc' | 'type';

export interface UseMediaPoolDataReturn {
  bins: IMediaBin[];
  allBins: IMediaBin[];
  binPath: IMediaBin[];
  mediaItems: IMediaItem[];
  visibleItems: IMediaItem[];
  activeBin: IMediaBin | null;
  mediaTimes: Record<string, { current: number; duration: number }>;
  setMediaTimes: React.Dispatch<React.SetStateAction<Record<string, { current: number; duration: number }>>>;
}

export function isRealDiskPath(p?: string): boolean {
  return Boolean(p && (p.startsWith('/') || p.includes(':\\') || p.startsWith('local-resource:')));
}

export function computeBinPath(activeBin: IMediaBin | null, allBins: IMediaBin[]): IMediaBin[] {
  if (!activeBin) return [];
  const path: IMediaBin[] = [];
  let cur: IMediaBin | null = activeBin;
  const visited = new Set<string>();
  while (cur && !visited.has(cur.id)) {
    visited.add(cur.id);
    path.unshift(cur);
    const pid: string | null | undefined = cur.parentId;
    cur = pid ? (allBins.find(b => b.id === pid) ?? null) : null;
  }
  return path;
}

export function filterAndSortMediaItems(
  mediaItems: IMediaItem[] | undefined,
  activeBinId: string | null,
  tagFilter: MediaColorTag | 'all',
  searchQuery: string,
  sortBy: MediaSortOrder
): IMediaItem[] {
  const base = mediaItems || [];
  let items = activeBinId
    ? base.filter(i => i.binId === activeBinId)
    : base.filter(i => !i.binId);

  if (tagFilter !== 'all') {
    items = items.filter(i => i.colorTag === tagFilter);
  }

  if (searchQuery.trim()) {
    const q = searchQuery.trim().toLowerCase();
    items = items.filter(i => i.name.toLowerCase().includes(q));
  }

  return [...items].sort((a, b) => {
    switch (sortBy) {
      case 'date-asc':
        return (a.createdAt || 0) - (b.createdAt || 0);
      case 'date-desc':
        return (b.createdAt || 0) - (a.createdAt || 0);
      case 'name-asc':
        return a.name.localeCompare(b.name, undefined, { numeric: true });
      case 'name-desc':
        return b.name.localeCompare(a.name, undefined, { numeric: true });
      case 'type':
        return a.type.localeCompare(b.type) || a.name.localeCompare(b.name);
      default:
        return (b.createdAt || 0) - (a.createdAt || 0);
    }
  });
}

export function probeAudioDuration(probeAudio: HTMLAudioElement, url: string): Promise<number | null> {
  return new Promise<number | null>((resolve) => {
    const onLoaded = () => {
      cleanup();
      resolve(probeAudio.duration);
    };
    const onError = () => {
      cleanup();
      resolve(null);
    };
    const cleanup = () => {
      probeAudio.removeEventListener('loadedmetadata', onLoaded);
      probeAudio.removeEventListener('error', onError);
    };
    probeAudio.addEventListener('loadedmetadata', onLoaded);
    probeAudio.addEventListener('error', onError);
    probeAudio.src = url;
  });
}
