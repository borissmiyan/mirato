import React, { useEffect, useRef, useState, useCallback } from 'react';
import { usePresentationStore } from '../../store/presentationStore';
import { IVideoSlide, ISlide, ITimerSlide, ICanvasSlide } from '@/core/types/presentation';
import { LiveSyncService } from '@/core/services/liveSyncService';
import { useLiveQuery } from 'dexie-react-hooks';
import { audioService } from '../../services/AudioService';
import { presentationService } from '@/core/services/presentationService';
import { LiveMediaSpeedVolumeControls } from './LiveMediaSpeedVolumeControls';
import { LiveMediaPlaybackControls } from './LiveMediaPlaybackControls';
import {
  LiveAudioStatus,
  resolveLiveSlideData,
  readNextAudioStatus,
} from './liveMediaToolbarHelpers';

/**
 * LiveMediaToolbar — a control strip at the bottom of the timeline for the
 * Currently-live video slide. It does NOT own its own <video> element.
 * Instead, it reads state ONLY from the projector's periodic heartbeat.
 */
export interface LiveMediaToolbarProps {
  liveSlide?: ISlide;
  presentationId?: string;
}

export const LiveMediaToolbar: React.FC<LiveMediaToolbarProps> = ({
  liveSlide: propLiveSlide,
  presentationId: propPresentationId,
}) => {
  const liveSlideId = usePresentationStore((s) => s.liveSlideId);
  const [playContextMenu, setPlayContextMenu] = useState<{ x: number; y: number } | null>(null);
  const [currentVolume, setCurrentVolume] = useState(() => audioService.globalVolume);
  const [isMuted, setIsMuted] = useState(() => audioService.globalMuted);
  const [currentSpeed, setCurrentSpeed] = useState(() => audioService.globalPlaybackSpeed);
  const currentVolumeRef = useRef(audioService.globalVolume);
  const isMutedRef = useRef(audioService.globalMuted);
  const lastInteractionRef = useRef(0);
  const lastVolumeInteractionRef = useRef(0);
  const lastInitializedSlideIdRef = useRef<string | null>(null);
  const prevSlideIdRef = useRef<string | null>(null);

  const [playState, setPlayState] = useState<{
    isPlaying: boolean; currentTime: number; duration: number; buffered: number; timestampAtPlay?: number;
  }>({ isPlaying: false, currentTime: 0, duration: 0, buffered: 0 });

  const [audioStatus, setAudioStatus] = useState<LiveAudioStatus | null>(null);

  const liveSlideData = useLiveQuery(
    () => resolveLiveSlideData(liveSlideId, propLiveSlide, propPresentationId),
    [liveSlideId, propLiveSlide?.id, propPresentationId]
  );

  const liveSlideInfo = liveSlideData?.slide || propLiveSlide;
  const presentationId = liveSlideData?.presentationId || propPresentationId;
  const settings = liveSlideInfo?.type === 'video' ? (liveSlideInfo as IVideoSlide).videoSettings : null;

  const settingsRef = useRef(settings);
  useEffect(() => { settingsRef.current = settings; }, [settings]);

  const trimStart = settings?.trimStart;
  const trimEnd = settings?.trimEnd;
  useEffect(() => {
    if (!settings) return;
    const start = trimStart || 0;
    setPlayState((prev) => {
      const end = trimEnd || prev.duration || 0;
      if (prev.currentTime < start || (end > 0 && prev.currentTime > end)) {
        return { ...prev, currentTime: start };
      }
      return prev;
    });
  }, [trimStart, trimEnd, liveSlideId, settings]);

  useEffect(() => {
    if (liveSlideId && liveSlideId !== prevSlideIdRef.current) {
      prevSlideIdRef.current = liveSlideId;
      setPlayState({
        isPlaying: false,
        currentTime: settingsRef.current?.trimStart || 0,
        duration: 0,
        buffered: 0,
      });
    }
  }, [liveSlideId]);

  useEffect(() => {
    if (liveSlideId && settings && lastInitializedSlideIdRef.current !== liveSlideId) {
      lastInitializedSlideIdRef.current = liveSlideId;
      const vol = typeof settings.volume === 'number' ? settings.volume : 1;
      currentVolumeRef.current = vol;
      setCurrentVolume(vol);
      const muted = Boolean(settings.muted);
      isMutedRef.current = muted;
      setIsMuted(muted);
    }
  }, [liveSlideId, settings]);

  const volume = settings?.volume;
  const muted = settings?.muted;
  useEffect(() => {
    if (!settings) return;
    if (performance.now() - lastVolumeInteractionRef.current < 2000) return;
    if (typeof volume === 'number' && Math.abs(volume - currentVolumeRef.current) > 0.02) {
      currentVolumeRef.current = volume;
      setCurrentVolume(volume);
    }
    if (typeof muted === 'boolean' && muted !== isMutedRef.current) {
      isMutedRef.current = muted;
      setIsMuted(muted);
    }
  }, [volume, muted, settings]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (performance.now() - lastInteractionRef.current < 1000) return;
      setAudioStatus((prev) => readNextAudioStatus(prev));
    }, 200);
    return () => clearInterval(interval);
  }, []);

  const isAudioMode = !settings && !!audioStatus;
  const hasBothVideoAndAudio = Boolean(settings) && Boolean(audioStatus);
  const activePlayState = (isAudioMode && audioStatus)
    ? {
        isPlaying: audioStatus.isPlaying,
        currentTime: audioStatus.currentTime,
        duration: audioStatus.duration,
        buffered: 0,
      }
    : playState;

  const handleTogglePlayPause = useCallback(() => {
    lastInteractionRef.current = performance.now();
    if (isAudioMode && audioStatus) {
      setAudioStatus((prev) => (prev ? { ...prev, isPlaying: !prev.isPlaying } : null));
    } else if (settings) {
      setPlayState((prev) => ({ ...prev, isPlaying: !prev.isPlaying }));
    }
    presentationService.toggleLiveMedia('auto');
  }, [isAudioMode, audioStatus, settings]);

  const handleTargetedMediaAction = useCallback((target: 'video' | 'audio' | 'all', forceAction?: 'play' | 'pause') => {
    lastInteractionRef.current = performance.now();
    if (target === 'video' || target === 'all') {
      setPlayState((prev) => ({ ...prev, isPlaying: forceAction ? forceAction === 'play' : !prev.isPlaying }));
    }
    if ((target === 'audio' || target === 'all') && audioStatus) {
      setAudioStatus((prev) => (prev ? { ...prev, isPlaying: forceAction ? forceAction === 'play' : !prev.isPlaying } : null));
    }
    presentationService.toggleLiveMedia(target, forceAction);
    setPlayContextMenu(null);
  }, [audioStatus]);

  const handleLiveStep = useCallback((direction: 'prev' | 'next') => {
    if (!liveSlideId) return;
    if (direction === 'next') {
      presentationService.navigateNext('presentation', true, true).catch(console.error);
    } else {
      presentationService.navigatePrev('presentation', true, true).catch(console.error);
    }
  }, [liveSlideId]);

  const hasSettings = Boolean(settings);
  useEffect(() => {
    if (!liveSlideId) return;
    const unsubStatus = LiveSyncService.onVideoStatus((data) => {
      if (performance.now() - lastInteractionRef.current < 1000) return;
      if (data.slideId && liveSlideId && data.slideId !== liveSlideId) {
        if (String(data.slideId).substring(0, 8) !== String(liveSlideId).substring(0, 8)) return;
      }
      setPlayState((prev) => ({
        ...prev,
        isPlaying: data.isPlaying,
        currentTime: data.currentTime,
        duration: (data.duration && isFinite(data.duration) && data.duration > 0) ? data.duration : prev.duration,
      }));
    });
    LiveSyncService.requestVideoStatus();
    return () => { unsubStatus?.(); };
  }, [hasSettings, liveSlideId]);

  const updateVideoSettings = usePresentationStore((s) => s.updateVideoSettings);

  useEffect(() => {
    if (!liveSlideId || !settings) return;
    LiveSyncService.sendVideoCommand(liveSlideId, 'speed', currentSpeed);
    LiveSyncService.sendVideoCommand(liveSlideId, 'volume', currentVolumeRef.current);
    LiveSyncService.sendVideoCommand(liveSlideId, 'mute', isMutedRef.current);
  }, [liveSlideId, hasSettings, currentSpeed, settings]);

  const handleSeek = useCallback((time: number) => {
    lastInteractionRef.current = performance.now();

    if (isAudioMode && audioStatus) {
      setAudioStatus((prev) => (prev ? { ...prev, currentTime: time } : null));
      audioService.seekTrack(audioStatus.scopeId, time);
      LiveSyncService.sendAudioCommand(audioStatus.scopeId, 'seek', time);
      return;
    }

    if (!liveSlideId || !settings) return;

    setPlayState((prev) => {
      const duration = prev.duration || settings.trimEnd || 1;
      const clampedTime = Math.max(
        settings.trimStart || 0,
        Math.min(time, settings.trimEnd || duration)
      );
      LiveSyncService.sendVideoCommand(liveSlideId, 'seek', clampedTime);
      return { ...prev, currentTime: clampedTime, timestampAtPlay: performance.now() };
    });
  }, [liveSlideId, settings, isAudioMode, audioStatus]);

  const hasPlaylist = (liveSlideInfo?.type === 'timer' && !!(liveSlideInfo as ITimerSlide).playlist?.length) ||
    (liveSlideInfo?.type === 'normal' && !!(liveSlideInfo as ICanvasSlide).timerSettings?.playlist?.length);
  const hasMedia = !!settings || isAudioMode || hasPlaylist || liveSlideInfo?.type === 'timer';
  const handlePlaylistNext = useCallback(() => { if (liveSlideId) LiveSyncService.sendPlaylistCommand(liveSlideId, 'next'); }, [liveSlideId]);
  const handlePlaylistPrev = useCallback(() => { if (liveSlideId) LiveSyncService.sendPlaylistCommand(liveSlideId, 'prev'); }, [liveSlideId]);

  const effectiveTrimStart = settings?.trimStart || 0;
  const effectiveTrimEnd = (isAudioMode ? audioStatus?.duration : (settings?.trimEnd && settings.trimEnd > 0 ? settings.trimEnd : (playState.duration || 0))) || 0;
  const effectiveDuration = Math.max(0, effectiveTrimEnd - effectiveTrimStart);
  const displayCurrentTime = hasMedia ? Math.max(0, (activePlayState.currentTime || 0) - effectiveTrimStart) : 0;
  const bufferedFraction = activePlayState.buffered / (isAudioMode ? (audioStatus?.duration || 1) : (playState.duration || 1));

  const handleSpeedChange = useCallback((s: number) => {
    setCurrentSpeed(s);
    audioService.setGlobalPlaybackSpeed(s);
    if (liveSlideId && settings) LiveSyncService.sendVideoCommand(liveSlideId, 'speed', s);
    if (audioStatus) {
      setAudioStatus((prev) => (prev ? { ...prev, speed: s } : null));
      LiveSyncService.sendAudioCommand(audioStatus.scopeId, 'speed', s);
    }
  }, [liveSlideId, settings, audioStatus]);

  const handleMuteToggle = useCallback(() => {
    lastVolumeInteractionRef.current = performance.now();
    const nextMuted = !isMutedRef.current;
    isMutedRef.current = nextMuted;
    setIsMuted(nextMuted);
    audioService.setGlobalMuted(nextMuted);
    if (liveSlideId && settings) {
      LiveSyncService.sendVideoCommand(liveSlideId, 'mute', nextMuted);
      if (presentationId) updateVideoSettings(liveSlideId, { muted: nextMuted }, presentationId);
    }
  }, [liveSlideId, settings, presentationId, updateVideoSettings]);

  const handleVolumeChange = useCallback((val: number) => {
    lastVolumeInteractionRef.current = performance.now();
    currentVolumeRef.current = val;
    setCurrentVolume(val);
    if (isMutedRef.current && val > 0) {
      isMutedRef.current = false;
      setIsMuted(false);
      audioService.setGlobalMuted(false);
      if (liveSlideId && settings) LiveSyncService.sendVideoCommand(liveSlideId, 'mute', false);
    }
    audioService.setGlobalVolume(val);
    if (liveSlideId && settings) LiveSyncService.sendVideoCommand(liveSlideId, 'volume', val);
  }, [liveSlideId, settings]);

  const handleVolumeChangeEnd = useCallback((val: number) => {
    lastVolumeInteractionRef.current = performance.now();
    if (liveSlideId && settings && presentationId) {
      updateVideoSettings(liveSlideId, { volume: val, muted: val === 0 }, presentationId);
    }
  }, [liveSlideId, settings, presentationId, updateVideoSettings]);

  return (
    <div className="w-full flex h-12 bg-stone-900 border-t border-white/5 relative z-20 shrink-0 select-none">
      <LiveMediaPlaybackControls
        liveSlideId={liveSlideId}
        isAudioMode={isAudioMode}
        hasMedia={hasMedia}
        hasPlaylist={hasPlaylist}
        hasBothVideoAndAudio={hasBothVideoAndAudio}
        isPlaying={activePlayState.isPlaying}
        isVideoPlaying={playState.isPlaying}
        isAudioPlaying={Boolean(audioStatus?.isPlaying)}
        displayCurrentTime={displayCurrentTime}
        effectiveDuration={effectiveDuration}
        effectiveTrimStart={effectiveTrimStart}
        bufferedFraction={bufferedFraction}
        playContextMenu={playContextMenu}
        onSetPlayContextMenu={setPlayContextMenu}
        onLiveStep={handleLiveStep}
        onPlaylistPrev={handlePlaylistPrev}
        onPlaylistNext={handlePlaylistNext}
        onTogglePlayPause={handleTogglePlayPause}
        onTargetedMediaAction={handleTargetedMediaAction}
        onSeek={handleSeek}
      />

      {/* Independent Global Speed & Volume Controls — always interactive even when idle */}
      <div className="flex items-center pr-3 shrink-0">
        <LiveMediaSpeedVolumeControls
          isAudioMode={isAudioMode}
          currentSpeed={currentSpeed}
          currentVolume={currentVolume}
          isMuted={isMuted}
          onSpeedChange={handleSpeedChange}
          onMuteToggle={handleMuteToggle}
          onVolumeChange={handleVolumeChange}
          onVolumeChangeEnd={handleVolumeChangeEnd}
        />
      </div>
    </div>
  );
};
