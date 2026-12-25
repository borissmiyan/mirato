import React from 'react';
import { useTranslation } from 'react-i18next';
import { Play, Pause, Volume2, VolumeX, ChevronLeft, ChevronRight, AlertCircle } from 'lucide-react';
import { IMediaItem } from '@/core/types';
import { cn } from '@/core/utils/cn';
import { Slider } from '@/shared/ui/Slider';
import { TypeIcon } from './MediaItemCard';

/** Formats seconds into MM:SS format. */
export const formatQuickLookTime = (seconds: number): string => {
  if (!seconds || !isFinite(seconds)) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
};

interface MediaQuickLookViewportProps {
  displayItem: IMediaItem;
  displayUrl: string | null | undefined;
  slideDirection: 'prev' | 'next' | null;
  isPlaying: boolean;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  audioRef: React.RefObject<HTMLAudioElement | null>;
  onNavigate: (direction: 'prev' | 'next') => void;
  onSetDimensions: (dims: { width: number; height: number }) => void;
  onSetDuration: (duration: number) => void;
  onSetCurrentTime: (time: number) => void;
  onPlaybackEnded: () => void;
}

export const MediaQuickLookViewport: React.FC<MediaQuickLookViewportProps> = ({
  displayItem,
  displayUrl,
  slideDirection,
  isPlaying,
  videoRef,
  audioRef,
  onNavigate,
  onSetDimensions,
  onSetDuration,
  onSetCurrentTime,
  onPlaybackEnded,
}) => {
  const { t } = useTranslation();

  return (
    <div
      key={displayItem.id}
      className={cn(
        "relative flex-1 flex items-center justify-center min-h-[320px] max-h-[65dvh] bg-black/40 overflow-hidden select-none w-full",
        slideDirection === 'next'
          ? "animate-in fade-in slide-in-from-right-4 duration-200"
          : slideDirection === 'prev'
          ? "animate-in fade-in slide-in-from-left-4 duration-200"
          : "animate-in fade-in duration-200"
      )}
    >
      <button
        type="button"
        onClick={() => onNavigate('prev')}
        className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-stone-950 hover:bg-black/85 text-white/80 hover:text-white transition-all flex items-center justify-center apple-press cursor-pointer border border-white/10 shadow-lg"
        title="Previous (←)"
        aria-label="Previous file"
      >
        <ChevronLeft className="w-5 h-5" />
      </button>
      <button
        type="button"
        onClick={() => onNavigate('next')}
        className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-stone-950 hover:bg-black/85 text-white/80 hover:text-white transition-all flex items-center justify-center apple-press cursor-pointer border border-white/10 shadow-lg"
        title="Next (→)"
        aria-label="Next file"
      >
        <ChevronRight className="w-5 h-5" />
      </button>

      {displayItem.isMissing ? (
        <div className="flex flex-col items-center justify-center p-8 text-center text-red-400">
          <AlertCircle className="w-12 h-12 mb-2 text-red-500/80" />
          <p className="text-sm font-semibold">{t('file_not_found', 'File not found on disk')}</p>
          <p className="text-xs text-stone-500 mt-1 max-w-md truncate">{displayItem.path}</p>
        </div>
      ) : (
        <>
          {displayItem.type === 'image' && displayUrl && (
            <img
              src={displayUrl}
              alt={displayItem.name}
              onLoad={(e) => {
                onSetDimensions({
                  width: e.currentTarget.naturalWidth,
                  height: e.currentTarget.naturalHeight
                });
              }}
              className="max-w-full max-h-full object-contain pointer-events-none"
            />
          )}

          {displayItem.type === 'video' && displayUrl && (
            <div className="relative w-full h-full flex items-center justify-center">
              <video
                ref={videoRef}
                src={displayUrl}
                playsInline
                onLoadedMetadata={(e) => {
                  onSetDuration(e.currentTarget.duration);
                  onSetDimensions({
                    width: e.currentTarget.videoWidth,
                    height: e.currentTarget.videoHeight
                  });
                }}
                onTimeUpdate={(e) => onSetCurrentTime(e.currentTarget.currentTime)}
                onEnded={onPlaybackEnded}
                className="max-w-full max-h-full object-contain"
              />
            </div>
          )}

          {displayItem.type === 'audio' && displayUrl && (
            <div className="flex flex-col items-center justify-center gap-4 p-8 w-full max-w-md">
              <div className="w-24 h-24 rounded-2xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 shadow-inner">
                <TypeIcon type="audio" className="w-12 h-12" />
              </div>
              <div className="flex items-center gap-1.5 h-8">
                {[40, 70, 30, 90, 60, 100, 50, 80, 45, 95, 35, 75].map((h, i) => (
                  <div
                    key={i}
                    className={cn(
                      "w-1 rounded-full transition-all duration-150",
                      isPlaying ? "bg-purple-400 animate-pulse" : "bg-purple-500/30"
                    )}
                    style={{ height: `${isPlaying ? h : 20}%` }}
                  />
                ))}
              </div>
              <audio
                ref={audioRef}
                src={displayUrl}
                onLoadedMetadata={(e) => onSetDuration(e.currentTarget.duration)}
                onTimeUpdate={(e) => onSetCurrentTime(e.currentTarget.currentTime)}
                onEnded={onPlaybackEnded}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
};

interface MediaQuickLookPlaybackBarProps {
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onToggleMute: () => void;
  onVolumeChange: (val: number) => void;
}

export const MediaQuickLookPlaybackBar: React.FC<MediaQuickLookPlaybackBarProps> = ({
  isPlaying,
  currentTime,
  duration,
  volume,
  isMuted,
  onTogglePlay,
  onSeek,
  onToggleMute,
  onVolumeChange,
}) => {
  const { t } = useTranslation();

  return (
    <div className="flex items-center gap-3 px-4 py-2.5 bg-stone-950/60 border-t border-white/5 select-none">
      <button
        type="button"
        onClick={onTogglePlay}
        className={cn(
          "w-9 h-9 rounded-full flex items-center justify-center transition-all duration-150 apple-press cursor-pointer shrink-0 shadow-md shadow-accent/20",
          "bg-accent text-accent-foreground hover:brightness-110 active:scale-95"
        )}
        title={isPlaying ? "Pause (Space)" : "Play (Space)"}
        aria-label={isPlaying ? "Pause" : "Play"}
      >
        {isPlaying ? (
          <Pause className="w-4 h-4 fill-current" />
        ) : (
          <Play className="w-4 h-4 fill-current" />
        )}
      </button>

      <span className="text-xs font-medium text-stone-300 tabular-nums min-w-[36px] shrink-0">
        {formatQuickLookTime(currentTime)}
      </span>

      <div className="flex-1 h-8 flex items-center">
        <Slider
          mode="track"
          color="accent"
          min={0}
          max={duration || 1}
          step={0.01}
          value={currentTime}
          onChange={onSeek}
        />
      </div>

      <span className="text-xs font-medium text-stone-400 tabular-nums min-w-[36px] shrink-0">
        {formatQuickLookTime(duration)}
      </span>

      <div className="flex items-center gap-1.5 shrink-0 ml-1">
        <button
          type="button"
          onClick={onToggleMute}
          className="w-8 h-8 flex items-center justify-center rounded-xl text-stone-400 hover:text-white hover:bg-white/10 transition-colors apple-press cursor-pointer"
          title={isMuted || volume === 0 ? t('unmute', 'Unmute') : t('mute', 'Mute')}
          aria-label={isMuted || volume === 0 ? t('unmute', 'Unmute') : t('mute', 'Mute')}
        >
          {isMuted || volume === 0 ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
        </button>
        <div className="w-16 sm:w-20 h-8 flex items-center" title={t('volume', 'Volume')}>
          <Slider
            mode="track"
            color="accent"
            min={0}
            max={1}
            step={0.01}
            value={isMuted ? 0 : volume}
            onChange={onVolumeChange}
          />
        </div>
      </div>
    </div>
  );
};
