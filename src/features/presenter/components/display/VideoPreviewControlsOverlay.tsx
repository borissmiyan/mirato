import React from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Play, Pause, Volume2, VolumeX, Gauge } from 'lucide-react';
import { cn } from '@/core/utils/cn';
import { Slider } from '@/shared/ui';
import { formatMediaTime } from './mediaTimeFormat';

const SPEED_OPTIONS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 4];

export interface VideoPreviewControlsOverlayProps {
  mediaName?: string | null;
  showControls: boolean;
  isPlaying: boolean;
  isDraggingScrubber: boolean;
  scrubberRef: React.RefObject<HTMLDivElement | null>;
  speedButtonRef: React.RefObject<HTMLButtonElement | null>;
  progressFraction: number;
  bufferedFraction: number;
  displayCurrentTime: number;
  effectiveDuration: number;
  speed: number;
  showSpeedMenu: boolean;
  menuPosition: { bottom: number; right: number };
  localPreviewMuted: boolean;
  localPreviewVolume: number;
  onActivity: () => void;
  onScrubberMouseDown: (e: React.MouseEvent<HTMLDivElement>) => void;
  onTogglePlayPause: () => void;
  onToggleSpeedMenu: () => void;
  onSelectSpeed: (speed: number) => void;
  onToggleMute: () => void;
  onVolumeChange: (val: number) => void;
}

export const VideoPreviewControlsOverlay: React.FC<VideoPreviewControlsOverlayProps> = ({
  mediaName,
  showControls,
  isPlaying,
  isDraggingScrubber,
  scrubberRef,
  speedButtonRef,
  progressFraction,
  bufferedFraction,
  displayCurrentTime,
  effectiveDuration,
  speed,
  showSpeedMenu,
  menuPosition,
  localPreviewMuted,
  localPreviewVolume,
  onActivity,
  onScrubberMouseDown,
  onTogglePlayPause,
  onToggleSpeedMenu,
  onSelectSpeed,
  onToggleMute,
  onVolumeChange,
}) => {
  const { t } = useTranslation();

  return (
    <>
      <div
        className={cn(
          'absolute inset-x-0 bottom-0 z-30 transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] pointer-events-auto flex justify-center px-12 pb-16',
          showControls ? 'translate-y-0 opacity-100' : 'translate-y-8 opacity-0 pointer-events-none'
        )}
        onClick={(e) => {
          e.stopPropagation();
          onActivity();
        }}
      >
        <div className="absolute inset-0 bg-linear-to-t from-black/70 via-black/25 to-transparent pointer-events-none h-80 mt-auto" />

        <div className="relative w-full max-w-5xl flex flex-col gap-8 px-12 py-8 rounded-3xl shadow-2xl bg-stone-900/40 backdrop-blur-2xl border border-white/10 ring-1 ring-white/5">
          {mediaName && (
            <div className="flex items-center gap-4 -mb-2">
              <div className="px-3 py-1 rounded-xl bg-accent/20 border border-accent/30 text-accent text-[12px] font-black uppercase tracking-wider">
                Video
              </div>
              <span className="text-2xl font-bold text-stone-100 truncate flex-1 uppercase tracking-tight font-mono min-w-0">
                {mediaName}
              </span>
            </div>
          )}

          <div
            ref={scrubberRef}
            className={cn(
              'group w-full h-3 bg-white/10 rounded-full cursor-pointer relative overflow-visible transition-all',
              isDraggingScrubber ? 'h-4' : 'hover:h-4'
            )}
            onMouseDown={onScrubberMouseDown}
          >
            <div
              className="absolute inset-0 bg-white/15 rounded-full origin-left transition-transform duration-300 ease-out"
              style={{ transform: `scaleX(${bufferedFraction})` }}
            />
            <div
              className="absolute inset-0 bg-accent rounded-full origin-left transition-transform duration-150 ease-out"
              style={{ transform: `scaleX(${progressFraction})` }}
            />
            <div
              className={cn(
                'absolute top-1/2 -translate-y-1/2 w-6 h-6 bg-accent rounded-full shadow-lg ring-2 ring-black/30 transition-all z-10',
                isDraggingScrubber ? 'opacity-100 scale-110' : 'opacity-0 group-hover:opacity-100 scale-75 group-hover:scale-100'
              )}
              style={{ left: `calc(${progressFraction * 100}% - 12px)` }}
            />
          </div>

          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onTogglePlayPause();
              }}
              className="w-20 h-20 flex items-center justify-center rounded-2xl transition-all active:scale-90 cursor-pointer shrink-0 bg-accent/20 text-accent ring-1 ring-accent/30 hover:bg-accent/30"
              aria-label={isPlaying ? t('pause', 'Pause') : t('play', 'Play')}
            >
              {isPlaying ? <Pause className="w-10 h-10" /> : <Play className="w-10 h-10 ml-1" />}
            </button>

            <div className="font-mono font-bold tabular-nums shrink-0 min-w-[160px]">
              <span className="text-2xl text-stone-100">{formatMediaTime(displayCurrentTime)}</span>
              <span className="text-xl text-stone-600 mx-2">/</span>
              <span className="text-xl text-stone-400">{formatMediaTime(effectiveDuration)}</span>
            </div>

            <div className="flex-1" />

            <div className="relative">
              <button
                ref={speedButtonRef}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleSpeedMenu();
                }}
                className={cn(
                  'h-16 px-6 flex items-center gap-3 rounded-2xl transition-all font-bold cursor-pointer',
                  showSpeedMenu
                    ? 'bg-accent/20 text-accent ring-1 ring-accent/30'
                    : 'text-stone-400 hover:text-stone-100 hover:bg-white/5'
                )}
              >
                <Gauge className="w-7 h-7" />
                <span className="text-lg">{speed}x</span>
              </button>
            </div>

            <div className="w-px h-10 bg-white/10 shrink-0" />

            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleMute();
                }}
                className="w-16 h-16 flex items-center justify-center rounded-2xl text-stone-400 hover:text-stone-100 hover:bg-white/5 transition-all apple-press cursor-pointer"
                aria-label={localPreviewMuted ? t('unmute', 'Unmute') : t('mute', 'Mute')}
              >
                {localPreviewMuted || localPreviewVolume === 0 ? (
                  <VolumeX className="w-8 h-8 text-red-400" />
                ) : (
                  <Volume2 className="w-8 h-8" />
                )}
              </button>
              {/* audit-ignore: event propagation boundary */}
              <div className="w-32" onClick={(e) => e.stopPropagation()}>
                <Slider
                  mode="track"
                  min={0}
                  max={1}
                  step={0.01}
                  value={localPreviewMuted ? 0 : localPreviewVolume}
                  onChange={onVolumeChange}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {showSpeedMenu &&
        createPortal(
          <div
            className="fixed bg-stone-900/95 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl py-2 min-w-[140px] z-9999 animate-in fade-in zoom-in-95 duration-150"
            style={{ bottom: menuPosition.bottom, right: menuPosition.right }}
          >
            <div className="px-4 py-2 border-b border-white/5 mb-1">
              <span className="text-[10px] font-bold uppercase tracking-widest text-stone-500">
                {t('playback_speed', 'Speed')}
              </span>
            </div>
            {SPEED_OPTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onSelectSpeed(s)}
                className={cn(
                  'w-full px-4 py-2 text-left text-sm font-medium transition-colors cursor-pointer block',
                  s === speed ? 'text-accent bg-accent/10' : 'text-stone-400 hover:text-white hover:bg-white/5'
                )}
              >
                {s}x
              </button>
            ))}
          </div>,
          document.body
        )}
    </>
  );
};
