import React from 'react';
import { useTranslation } from 'react-i18next';
import { Play, Pause, Monitor, Music, SkipBack, SkipForward, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/core/utils/cn';
import { Slider, Tooltip } from '@/shared/ui';
import ContextMenu, { ContextMenuItem } from '@/shared/ui/ContextMenu';
import { formatMediaTime } from './mediaTimeFormat';

export interface LiveMediaPlaybackControlsProps {
  liveSlideId: string | null;
  isAudioMode: boolean;
  hasMedia: boolean;
  hasPlaylist: boolean;
  hasBothVideoAndAudio: boolean;
  isPlaying: boolean;
  isVideoPlaying: boolean;
  isAudioPlaying: boolean;
  displayCurrentTime: number;
  effectiveDuration: number;
  effectiveTrimStart: number;
  bufferedFraction: number;
  playContextMenu: { x: number; y: number } | null;
  onSetPlayContextMenu: (pos: { x: number; y: number } | null) => void;
  onLiveStep: (direction: 'prev' | 'next') => void;
  onPlaylistPrev: () => void;
  onPlaylistNext: () => void;
  onTogglePlayPause: () => void;
  onTargetedMediaAction: (target: 'video' | 'audio' | 'all', forceAction?: 'play' | 'pause') => void;
  onSeek: (time: number) => void;
}

export const LiveMediaPlaybackControls: React.FC<LiveMediaPlaybackControlsProps> = ({
  liveSlideId,
  isAudioMode,
  hasMedia,
  hasPlaylist,
  hasBothVideoAndAudio,
  isPlaying,
  isVideoPlaying,
  isAudioPlaying,
  displayCurrentTime,
  effectiveDuration,
  effectiveTrimStart,
  bufferedFraction,
  playContextMenu,
  onSetPlayContextMenu,
  onLiveStep,
  onPlaylistPrev,
  onPlaylistNext,
  onTogglePlayPause,
  onTargetedMediaAction,
  onSeek,
}) => {
  const { t } = useTranslation();
  const isAnyPlaying = isVideoPlaying || isAudioPlaying;

  return (
    <>
      {/* Track Header (Aligned with main timeline tracks) */}
      <div className={cn(
        'w-20 shrink-0 flex flex-col items-center justify-center gap-0.5 border-r border-white/5 bg-stone-950 transition-colors',
        isAudioMode ? 'text-amber-500/80' : 'text-accent/80'
      )}>
        {isAudioMode ? <Music className="w-3.5 h-3.5" /> : <Monitor className="w-3.5 h-3.5" />}
        <span className="text-[9px] font-bold uppercase tracking-[0.05em] opacity-80">
          {t('media', 'Media')}
        </span>
      </div>

      {/* Live-only Slide Navigation (works even while typing in preview editor) */}
      {liveSlideId && (
        <div className="flex items-center gap-0.5 px-1.5 border-r border-white/5 shrink-0">
          <Tooltip content={t('prev_live_slide', 'Previous Live Slide (Alt+←)')} position="top">
            <button
              type="button"
              onClick={() => onLiveStep('prev')}
              className="w-7 h-7 flex items-center justify-center rounded-xl hover:bg-white/10 text-stone-400 hover:text-white transition-colors cursor-pointer apple-press"
              aria-label={t('prev_live_slide', 'Previous Live Slide')}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </Tooltip>
          <Tooltip content={t('next_live_slide', 'Next Live Slide (Alt+→)')} position="top">
            <button
              type="button"
              onClick={() => onLiveStep('next')}
              className="w-7 h-7 flex items-center justify-center rounded-xl hover:bg-white/10 text-stone-400 hover:text-white transition-colors cursor-pointer apple-press"
              aria-label={t('next_live_slide', 'Next Live Slide')}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </Tooltip>
        </div>
      )}

      <div className={cn(
        'flex-1 flex items-center gap-4 px-4 transition-all duration-500',
        hasMedia ? 'text-stone-300 opacity-100' : 'text-stone-600 opacity-40 grayscale pointer-events-none'
      )}>
        {/* Play/Pause Group */}
        <div className="flex items-center gap-0.5 shrink-0">
          {hasPlaylist && (
            <Tooltip content={t('prev_track', 'Previous Track')} position="top">
              <button
                type="button"
                onClick={onPlaylistPrev}
                aria-label={t('prev_track', 'Previous Track')}
                className="w-7 h-7 flex items-center justify-center rounded-xl hover:bg-white/10 text-stone-400 hover:text-white transition-colors cursor-pointer apple-press"
              >
                <SkipBack className="w-3.5 h-3.5 fill-current" />
              </button>
            </Tooltip>
          )}
          <Tooltip
            content={
              hasBothVideoAndAudio
                ? t('play_context_hint', 'Right-click for Video / Audio / All')
                : (isPlaying ? t('pause', 'Pause') : t('play', 'Play'))
            }
            position="top"
          >
            <button
              type="button"
              onClick={onTogglePlayPause}
              onContextMenu={(e) => {
                if (!hasBothVideoAndAudio) return;
                e.preventDefault();
                e.stopPropagation();
                onSetPlayContextMenu({ x: e.clientX, y: e.clientY });
              }}
              className={cn(
                'w-8 h-8 flex items-center justify-center rounded-xl hover:bg-white/10 transition-colors cursor-pointer apple-press',
                isPlaying ? 'text-accent' : 'text-stone-300 hover:text-white'
              )}
              aria-label={isPlaying ? t('pause', 'Pause') : t('play', 'Play')}
            >
              {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 ml-0.5 fill-current" />}
            </button>
          </Tooltip>
          {hasPlaylist && (
            <Tooltip content={t('next_track', 'Next Track')} position="top">
              <button
                type="button"
                onClick={onPlaylistNext}
                aria-label={t('next_track', 'Next Track')}
                className="w-7 h-7 flex items-center justify-center rounded-xl hover:bg-white/10 text-stone-400 hover:text-white transition-colors cursor-pointer apple-press"
              >
                <SkipForward className="w-3.5 h-3.5 fill-current" />
              </button>
            </Tooltip>
          )}
        </div>

        {/* Time display */}
        <div className="text-[11px] font-mono font-bold tabular-nums shrink-0 mt-0.5 min-w-[70px]">
          <span className="text-stone-100">{formatMediaTime(displayCurrentTime)}</span>
          <span className="text-stone-600 mx-1">/</span>
          <span className="text-stone-400">{formatMediaTime(effectiveDuration)}</span>
        </div>

        {/* Scrubber */}
        <div className="flex-1 h-8 flex items-center">
          <Slider
            mode="track"
            color={isAudioMode ? 'amber' : 'accent'}
            min={0}
            max={effectiveDuration || 1}
            step={0.01}
            value={displayCurrentTime}
            bufferedFraction={bufferedFraction}
            onChange={(val) => {
              if (isAudioMode) {
                onSeek(val);
              } else {
                onSeek(effectiveTrimStart + val);
              }
            }}
          />
        </div>
      </div>

      {/* Contextual Video / Audio / All Right-Click Menu */}
      {playContextMenu && hasBothVideoAndAudio && (
        <ContextMenu x={playContextMenu.x} y={playContextMenu.y} onClose={() => onSetPlayContextMenu(null)}>
          <ContextMenuItem
            icon={isVideoPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            label={isVideoPlaying ? t('pause_video', 'Pause Video') : t('resume_video', 'Resume Video')}
            onClick={() => onTargetedMediaAction('video', isVideoPlaying ? 'pause' : 'play')}
          />
          <ContextMenuItem
            icon={isAudioPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            label={isAudioPlaying ? t('pause_audio', 'Pause Audio') : t('resume_audio', 'Resume Audio')}
            onClick={() => onTargetedMediaAction('audio', isAudioPlaying ? 'pause' : 'play')}
          />
          <div className="h-px bg-white/5 my-1" />
          <ContextMenuItem
            icon={isAnyPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            label={isAnyPlaying ? t('pause_all', 'Pause All') : t('resume_all', 'Resume All')}
            onClick={() => onTargetedMediaAction('all', isAnyPlaying ? 'pause' : 'play')}
          />
        </ContextMenu>
      )}
    </>
  );
};
