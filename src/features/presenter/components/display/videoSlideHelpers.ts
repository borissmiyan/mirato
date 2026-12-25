import { IVideoSettings } from '@/core/types';
import { LiveSyncService } from '@/core/services/liveSyncService';

export interface VideoCommandPayload {
  slideId: string;
  command: string;
  value?: unknown;
}

const VIDEO_STATUS_EVENTS = ['play', 'pause', 'seeked', 'loadedmetadata', 'durationchange', 'canplay'] as const;

export const attachVideoHeartbeat = (
  video: HTMLVideoElement,
  slideId: string,
  sendStatus: () => void
): (() => void) => {
  VIDEO_STATUS_EVENTS.forEach((evt) => video.addEventListener(evt, sendStatus));
  const interval = setInterval(sendStatus, 150);
  const unsubRequest = LiveSyncService.onVideoStatusRequest(() => { sendStatus(); });
  if (video.readyState >= 1) sendStatus();

  return () => {
    VIDEO_STATUS_EVENTS.forEach((evt) => video.removeEventListener(evt, sendStatus));
    clearInterval(interval);
    unsubRequest();
    LiveSyncService.sendVideoStatus(slideId, video.currentTime, false, video.duration || 0);
  };
};

export const applyProjectorVideoCommand = (
  video: HTMLVideoElement,
  data: VideoCommandPayload,
  trimStart: number,
  trimEnd: number,
  onOverride: (updater: (prev: Partial<IVideoSettings>) => Partial<IVideoSettings>) => void
): void => {
  const effectiveEnd = trimEnd > 0 ? trimEnd : video.duration;

  switch (data.command) {
    case 'play':
      if (typeof data.value === 'number') {
        const clamped = Math.max(trimStart, Math.min(data.value, effectiveEnd));
        if (Math.abs(video.currentTime - clamped) > 0.2) video.currentTime = clamped;
      }
      video.play().catch(() => {});
      break;
    case 'pause':
      if (typeof data.value === 'number') {
        const clamped = Math.max(trimStart, Math.min(data.value, effectiveEnd));
        if (Math.abs(video.currentTime - clamped) > 0.2) video.currentTime = clamped;
      }
      video.pause();
      break;
    case 'toggle':
      if (video.paused) {
        if (video.ended || (trimEnd > 0 && video.currentTime >= trimEnd - 0.1)) {
          video.currentTime = trimStart;
        }
        video.play().catch(() => {});
      } else {
        video.pause();
      }
      break;
    case 'seek':
      if (typeof data.value === 'number') {
        video.currentTime = Math.max(trimStart, Math.min(data.value, effectiveEnd));
      }
      break;
    case 'speed':
      if (typeof data.value === 'number') {
        video.playbackRate = data.value;
        onOverride((prev) => ({ ...prev, speed: data.value as number }));
      }
      break;
    case 'volume':
      if (typeof data.value === 'number') {
        video.volume = data.value;
        onOverride((prev) => ({ ...prev, volume: data.value as number }));
      }
      break;
    case 'mute':
      if (typeof data.value === 'boolean') {
        video.muted = data.value;
        onOverride((prev) => ({ ...prev, muted: data.value as boolean }));
      }
      break;
  }
};
