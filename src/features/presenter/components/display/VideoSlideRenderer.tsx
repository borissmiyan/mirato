import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useAtomValue } from 'jotai';
import { Play } from 'lucide-react';
import { IVideoSettings } from '@/core/types';
import { canvasResolutionAtom } from '@/core/store/uiAtoms';
import { useVideoPlayback } from '@/features/presenter/hooks/useVideoPlayback';
import { mediaCache } from '@/core/utils/mediaCache';
import { cn } from '@/core/utils/cn';
import { LiveSyncService } from '@/core/services/liveSyncService';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db';
import { applyProjectorVideoCommand, attachVideoHeartbeat } from './videoSlideHelpers';
import { VideoPreviewControlsOverlay } from './VideoPreviewControlsOverlay';
import { isLowPerformanceMode } from '@/core/utils/performanceMode';

interface VideoSlideRendererProps {
  slideId: string;
  settings: IVideoSettings;
  isPreview?: boolean;
  isLive?: boolean;
  isPreloading?: boolean;
  isRemote?: boolean;
  isMuted?: boolean;
}

/**
 * VideoSlideRenderer – Full-screen video player for video slides.
 * Shows floating overlay controls on hover in preview mode only.
 * On the projector, renders a clean, frameless video.
 */
const VideoSlideRenderer: React.FC<VideoSlideRendererProps> = ({
  slideId,
  settings,
  isPreview = false,
  isLive = false,
  isPreloading = false,
  isRemote = false,
  isMuted = false,
}) => {
  const { t } = useTranslation();
  const canvasResolution = useAtomValue(canvasResolutionAtom);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [showControls, setShowControls] = useState(false);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const speedButtonRef = useRef<HTMLButtonElement>(null);
  const [menuPosition, setMenuPosition] = useState({ bottom: 0, right: 0 });
  const scrubberRef = useRef<HTMLDivElement>(null);
  const [isDraggingScrubber, setIsDraggingScrubber] = useState(false);

  const [localPlaying, setLocalPlaying] = useState(false);
  const [localCurrentTime, setLocalCurrentTime] = useState(0);
  const [localDuration, setLocalDuration] = useState(0);
  const [localPreviewMuted, setLocalPreviewMuted] = useState<boolean>(Boolean(settings.muted));
  const [localPreviewVolume, setLocalPreviewVolume] = useState<number>(settings.volume ?? 1);

  useEffect(() => {
    setLocalPreviewMuted(Boolean(settings.muted));
    setLocalPreviewVolume(settings.volume ?? 1);
  }, [settings.muted, settings.volume, slideId]);

  const [projectorOverrides, setProjectorOverrides] = useState<Partial<typeof settings>>({});
  const effectiveSettings = isPreview
    ? { ...settings, muted: localPreviewMuted, volume: localPreviewVolume }
    : { ...settings, ...projectorOverrides };

  const { videoRef, state, actions } = useVideoPlayback({
    settings: effectiveSettings,
    isPreview,
    isLive,
    isPreloading,
    slideId,
    videoUrl,
    isRemote,
    isMuted,
  });

  const mediaMetadata = useLiveQuery(async () => {
    if (isRemote || !settings.mediaId) return null;
    const item = await db.mediaPool.get(settings.mediaId);
    if (item) return { name: item.name };
    const bg = await db.backgrounds.get(settings.mediaId);
    if (bg) return { name: bg.name };
    return null;
  }, [settings.mediaId, isRemote]);

  useEffect(() => {
    if (!isPreview) return;
    const interval = setInterval(() => {
      const video = videoRef.current;
      if (!video) return;
      setLocalPlaying(!video.paused && !video.ended);
      setLocalCurrentTime(video.currentTime);
      if (video.duration && isFinite(video.duration)) {
        setLocalDuration(video.duration);
      }
    }, 100);
    return () => clearInterval(interval);
  }, [isPreview, videoRef]);

  const handleActivity = useCallback(() => {
    if (!isPreview) return;
    setShowControls(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setShowControls(false);
      setShowSpeedMenu(false);
    }, 3000);
  }, [isPreview]);

  useEffect(() => {
    if (!isPreview) return;
    window.addEventListener('mousemove', handleActivity);
    return () => {
      window.removeEventListener('mousemove', handleActivity);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [isPreview, handleActivity]);

  useEffect(() => {
    if (!settings.mediaId) {
      setVideoUrl(null);
      return;
    }
    let cancelled = false;
    mediaCache.getBackgroundUrl(settings.mediaId, {
      resolution: isPreview ? canvasResolution : 'full',
      isProjector: !isPreview,
    }).then((url) => {
      if (!cancelled) setVideoUrl(url);
    });
    return () => { cancelled = true; };
  }, [settings.mediaId, isPreview, canvasResolution]);

  useEffect(() => {
    if (isPreview) return;
    const unsub = LiveSyncService.onVideoCommand((data) => {
      if (data.slideId !== slideId) return;
      const video = videoRef.current;
      if (!video) return;
      const trimStartVal = settings.trimStart || 0;
      const trimEndVal = settings.trimEnd || video.duration || 0;
      applyProjectorVideoCommand(video, data, trimStartVal, trimEndVal, setProjectorOverrides);
    });
    return () => { unsub?.(); };
  }, [isPreview, slideId, videoRef, settings.trimStart, settings.trimEnd]);

  const sendStatus = useCallback(() => {
    const video = videoRef.current;
    if (!video || !isLive) return;
    LiveSyncService.sendVideoStatus(
      slideId,
      video.currentTime,
      !video.paused,
      (isFinite(video.duration) && video.duration > 0) ? video.duration : 0
    );
  }, [slideId, isLive, videoRef]);

  useEffect(() => {
    if (isPreview || !isLive || isPreloading) return;
    const video = videoRef.current;
    if (!video) return;
    return attachVideoHeartbeat(video, slideId, sendStatus);
  }, [isPreview, isLive, isPreloading, slideId, videoRef, sendStatus, videoUrl]);

  const seekFromScrubber = useCallback((clientX: number) => {
    const el = scrubberRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const fraction = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const trimStartVal = settings.trimStart || 0;
    const dur = localDuration || state.duration;
    const trimEndVal = settings.trimEnd || dur;
    actions.seek(trimStartVal + fraction * (trimEndVal - trimStartVal));
  }, [settings.trimStart, settings.trimEnd, localDuration, state.duration, actions]);

  const handleScrubberMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingScrubber(true);
    seekFromScrubber(e.clientX);
  }, [seekFromScrubber]);

  useEffect(() => {
    if (!isDraggingScrubber) return;
    const handleMouseMove = (e: MouseEvent) => seekFromScrubber(e.clientX);
    const handleMouseUp = () => setIsDraggingScrubber(false);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDraggingScrubber, seekFromScrubber]);

  const isPlaying = localPlaying || state.isPlaying;
  const currentTime = localCurrentTime || state.currentTime;
  const duration = localDuration || state.duration;

  const trimStart = settings.trimStart || 0;
  const trimEnd = settings.trimEnd && settings.trimEnd > 0 ? settings.trimEnd : duration;
  const effectiveDuration = Math.max(0, trimEnd - trimStart);
  const displayCurrentTime = Math.max(0, currentTime - trimStart);

  const progressFraction = useMemo(() => {
    if (effectiveDuration <= 0) return 0;
    return Math.max(0, Math.min(1, (currentTime - trimStart) / effectiveDuration));
  }, [currentTime, trimStart, effectiveDuration]);

  const bufferedFraction = useMemo(() => {
    const dur = duration || 1;
    return Math.max(0, Math.min(1, (state.buffered || 0) / dur));
  }, [state.buffered, duration]);

  const hasVideoSource = !!settings.mediaId && !!videoUrl;

  useEffect(() => {
    if (!showSpeedMenu) return;
    const handler = (e: MouseEvent) => {
      if (speedButtonRef.current?.contains(e.target as Node)) return;
      setShowSpeedMenu(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showSpeedMenu]);

  if (!hasVideoSource) {
    return (
      <div className={cn(
        'w-full h-full flex items-center justify-center bg-transparent',
        isPreloading && 'opacity-0 pointer-events-none invisible'
      )}>
        <div className="flex flex-col items-center gap-3 text-stone-600">
          <Play className="w-16 h-16 opacity-20" />
          <p className="text-sm font-medium">{t('video_no_source', 'No video selected')}</p>
          {isPreview && (
            <p className="text-xs text-stone-700">{t('video_select_hint', 'Open the Design Panel → Video tab to select a source')}</p>
          )}
        </div>
      </div>
    );
  }

  if (isRemote) {
    return (
      <div className="relative w-full h-full bg-black flex items-center justify-center overflow-hidden">
        {settings.posterFrame ? (
          <img
            src={settings.posterFrame}
            alt=""
            decoding="async"
            className={cn('w-full h-full', settings.scaling === 'contain' ? 'object-contain' : 'object-cover')}
          />
        ) : (
          <div className="flex flex-col items-center gap-3 text-stone-400">
            <Play className="w-16 h-16" />
            {mediaMetadata?.name && <p className="text-sm font-medium">{mediaMetadata.name}</p>}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className="relative w-full h-full bg-black group/video overflow-hidden pointer-events-auto"
      onMouseEnter={handleActivity}
      onMouseMove={handleActivity}
    >
      <video
        ref={videoRef}
        src={videoUrl}
        data-preview-slide-id={slideId}
        className={cn('w-full h-full', settings.scaling === 'contain' ? 'object-contain' : 'object-cover')}
        playsInline
        preload={isPreview && isLowPerformanceMode() ? 'metadata' : 'auto'}
        onClick={() => isPreview && !isRemote && actions.togglePlayPause()}
        style={{ cursor: isPreview && !isRemote ? 'pointer' : 'default' }}
      />

      {isPreview && !isRemote && (
        <VideoPreviewControlsOverlay
          mediaName={mediaMetadata?.name}
          showControls={showControls}
          isPlaying={isPlaying}
          isDraggingScrubber={isDraggingScrubber}
          scrubberRef={scrubberRef}
          speedButtonRef={speedButtonRef}
          progressFraction={progressFraction}
          bufferedFraction={bufferedFraction}
          displayCurrentTime={displayCurrentTime}
          effectiveDuration={effectiveDuration}
          speed={settings.speed}
          showSpeedMenu={showSpeedMenu}
          menuPosition={menuPosition}
          localPreviewMuted={localPreviewMuted}
          localPreviewVolume={localPreviewVolume}
          onActivity={handleActivity}
          onScrubberMouseDown={handleScrubberMouseDown}
          onTogglePlayPause={actions.togglePlayPause}
          onToggleSpeedMenu={() => {
            const rect = speedButtonRef.current?.getBoundingClientRect();
            if (rect) setMenuPosition({ bottom: window.innerHeight - rect.top + 8, right: window.innerWidth - rect.right });
            setShowSpeedMenu((prev) => !prev);
            handleActivity();
          }}
          onSelectSpeed={(s) => {
            actions.setSpeed(s);
            setShowSpeedMenu(false);
          }}
          onToggleMute={() => {
            const nextMuted = !localPreviewMuted;
            setLocalPreviewMuted(nextMuted);
            actions.setMuted(nextMuted);
          }}
          onVolumeChange={(val) => {
            setLocalPreviewVolume(val);
            if (val > 0 && localPreviewMuted) {
              setLocalPreviewMuted(false);
              actions.setMuted(false);
            }
            actions.setVolume(val);
          }}
        />
      )}

      {isPreview && (isRemote || (!isPlaying && !showControls)) && videoUrl && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20 animate-in fade-in duration-500">
          <div className="w-40 h-40 rounded-3xl bg-stone-900/40 border border-white/10 ring-1 ring-white/5 flex items-center justify-center shadow-2xl">
            <Play className="w-16 h-16 text-accent ml-2" />
          </div>
        </div>
      )}
    </div>
  );
};

export default React.memo(VideoSlideRenderer);
