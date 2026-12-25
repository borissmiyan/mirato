import { db } from '@/core/db';
import { ISlide } from '@/core/types/presentation';
import { usePresentationStore } from '../../store/presentationStore';
import { audioService } from '../../services/AudioService';

export interface LiveAudioStatus {
  scopeId: string;
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  fileId: string;
  speed: number;
}

export const resolveLiveSlideData = async (
  liveSlideId: string | null,
  propLiveSlide?: ISlide,
  propPresentationId?: string
): Promise<{ slide: ISlide; presentationId: string } | null> => {
  if (propLiveSlide && propPresentationId) {
    return { slide: propLiveSlide, presentationId: propPresentationId };
  }
  if (!liveSlideId) return null;

  const storeState = usePresentationStore.getState();
  const candidateIds = [
    storeState.liveRootPresentationId,
    storeState.activePresentationId,
    storeState.selectedPresentationId,
  ].filter((id): id is string => Boolean(id));

  for (const presId of new Set(candidateIds)) {
    const pres = await db.presentationFiles.get(presId);
    const slide = pres?.slides?.find((s) => s.id === liveSlideId);
    if (slide && pres) return { slide, presentationId: pres.id };
  }
  return null;
};

export const readNextAudioStatus = (prev: LiveAudioStatus | null): LiveAudioStatus | null => {
  const activeId = audioService.targetScopeId;
  if (!activeId) return prev === null ? prev : null;

  const progress = audioService.getTrackProgress(activeId);
  const track = audioService.activeTracks.get(activeId);
  if (!progress || !track) return prev;

  const nextSpeed = track.scope.speed ?? 1;
  if (
    prev &&
    prev.scopeId === activeId &&
    prev.isPlaying === progress.isPlaying &&
    prev.fileId === track.scope.fileId &&
    prev.speed === nextSpeed &&
    Math.abs(prev.currentTime - progress.currentTime) < 0.05 &&
    Math.abs(prev.duration - progress.duration) < 0.05
  ) {
    return prev;
  }

  return {
    scopeId: activeId,
    currentTime: progress.currentTime,
    duration: progress.duration,
    isPlaying: progress.isPlaying,
    fileId: track.scope.fileId,
    speed: nextSpeed,
  };
};
