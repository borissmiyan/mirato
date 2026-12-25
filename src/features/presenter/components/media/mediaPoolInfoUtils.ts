import { IMediaItem, MediaColorTag } from '@/core/types';

export interface MediaPoolStats {
  total: number;
  images: number;
  videos: number;
  audio: number;
  missing: number;
  totalBytes: number;
  tagCounts: Partial<Record<MediaColorTag, number>>;
  imagesPct: number;
  videosPct: number;
  audioPct: number;
}

/** Formats byte counts into human-readable strings (KB, MB, GB). */
export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}

/** Aggregates media counts, storage size, missing assets, and color tag distribution. */
export function computeMediaPoolStats(mediaItems: IMediaItem[]): MediaPoolStats {
  let images = 0;
  let videos = 0;
  let audio = 0;
  let missing = 0;
  let totalBytes = 0;
  const tagCounts: Partial<Record<MediaColorTag, number>> = {};

  mediaItems.forEach(item => {
    if (item.type === 'image') images++;
    else if (item.type === 'video') videos++;
    else if (item.type === 'audio') audio++;

    if (item.isMissing) missing++;
    if (item.fileSize) totalBytes += item.fileSize;
    else if (item.data) totalBytes += item.data.size;

    if (item.colorTag) {
      tagCounts[item.colorTag] = (tagCounts[item.colorTag] || 0) + 1;
    }
  });

  const total = mediaItems.length;
  return {
    total,
    images,
    videos,
    audio,
    missing,
    totalBytes,
    tagCounts,
    imagesPct: total > 0 ? Math.round((images / total) * 100) : 0,
    videosPct: total > 0 ? Math.round((videos / total) * 100) : 0,
    audioPct: total > 0 ? Math.round((audio / total) * 100) : 0,
  };
}
