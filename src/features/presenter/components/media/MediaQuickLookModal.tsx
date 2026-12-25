import React, { useEffect, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { X, AlertCircle } from 'lucide-react';
import { IMediaItem } from '@/core/types';
import { useMediaUrl } from '@/core/hooks/useMediaUrl';
import { useSetAtom } from 'jotai';
import { isQuickLookOpenAtom } from '@/core/store/uiAtoms';
import { cn } from '@/core/utils/cn';
import { TypeIcon, getTypeAccent } from './MediaItemCard';
import { MediaQuickLookViewport, MediaQuickLookPlaybackBar } from './MediaQuickLookControls';

interface MediaQuickLookModalProps {
  item: IMediaItem | null;
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (direction: 'prev' | 'next') => void;
  currentIndex?: number;
  totalCount?: number;
}

/**
 * High-performance Quick Look modal for inspecting media items (Shift + Space).
 * Fully isolated from global presentation/Live hotkeys.
 */
export const MediaQuickLookModal: React.FC<MediaQuickLookModalProps> = ({
  item,
  isOpen,
  onClose,
  onNavigate,
  currentIndex,
  totalCount
}) => {
  const { t } = useTranslation();
  const setIsQuickLookOpen = useSetAtom(isQuickLookOpenAtom);

  // Cache item for smooth exit animations when parent unsets item
  const cachedItemRef = useRef<IMediaItem | null>(item);
  if (item) {
    cachedItemRef.current = item;
  }
  const displayItem = item || cachedItemRef.current;
  const displayUrl = useMediaUrl(displayItem);

  const [isRendered, setIsRendered] = useState(isOpen);
  const [isVisible, setIsVisible] = useState(isOpen);
  const [slideDirection, setSlideDirection] = useState<'prev' | 'next' | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Sync quicklook open state with Jotai atom to protect Live broadcast
  useEffect(() => {
    setIsQuickLookOpen(isOpen);
    return () => {
      setIsQuickLookOpen(false);
    };
  }, [isOpen, setIsQuickLookOpen]);

  // Handle smooth enter and exit animation lifecycle
  useEffect(() => {
    if (isOpen) {
      setIsRendered(true);
      const raf = requestAnimationFrame(() => {
        setIsVisible(true);
      });
      return () => cancelAnimationFrame(raf);
    } else {
      setIsVisible(false);
      const timer = setTimeout(() => {
        setIsRendered(false);
      }, 200);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  // Reset state when switching items
  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setDimensions(null);
  }, [displayItem?.id]);

  const togglePlay = useCallback(() => {
    if (displayItem?.type === 'video' && videoRef.current) {
      if (videoRef.current.paused) {
        videoRef.current.play().catch(() => {});
        setIsPlaying(true);
      } else {
        videoRef.current.pause();
        setIsPlaying(false);
      }
    } else if (displayItem?.type === 'audio' && audioRef.current) {
      if (audioRef.current.paused) {
        audioRef.current.play().catch(() => {});
        setIsPlaying(true);
      } else {
        audioRef.current.pause();
        setIsPlaying(false);
      }
    }
  }, [displayItem?.type]);

  const toggleMute = useCallback(() => {
    setIsMuted(prev => {
      const next = !prev;
      if (videoRef.current) videoRef.current.muted = next;
      if (audioRef.current) audioRef.current.muted = next;
      return next;
    });
  }, []);

  const handleSeek = (time: number) => {
    setCurrentTime(time);
    if (videoRef.current) videoRef.current.currentTime = time;
    if (audioRef.current) audioRef.current.currentTime = time;
  };

  const handleVolumeChange = (val: number) => {
    setVolume(val);
    if (isMuted && val > 0) setIsMuted(false);
    if (videoRef.current) {
      videoRef.current.volume = val;
      videoRef.current.muted = val === 0;
    }
    if (audioRef.current) {
      audioRef.current.volume = val;
      audioRef.current.muted = val === 0;
    }
  };

  const handleNavigate = useCallback((direction: 'prev' | 'next') => {
    setSlideDirection(direction);
    onNavigate(direction);
  }, [onNavigate]);

  // Keyboard navigation & controls inside Quick Look
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || (e.shiftKey && (e.key === ' ' || e.code === 'Space'))) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        onClose();
        return;
      }

      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        handleNavigate('prev');
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        handleNavigate('next');
        return;
      }

      if (e.key === ' ' || e.code === 'Space') {
        if (displayItem?.type === 'video' || displayItem?.type === 'audio') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          togglePlay();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen, onClose, handleNavigate, displayItem?.type, togglePlay]);

  if (!isRendered || !displayItem) return null;

  const fileExt = displayItem.name.split('.').pop()?.toUpperCase() || displayItem.type.toUpperCase();

  return createPortal(
    <div
      className={cn(
        "fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 md:p-8 bg-stone-950/80 backdrop-blur-xl transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]",
        isVisible ? "opacity-100" : "opacity-0 pointer-events-none"
      )}
      onClick={onClose}
    >
      <div
        className={cn(
          "relative flex flex-col w-full max-w-4xl max-h-[85dvh] bg-stone-900/95 border border-white/10 rounded-2xl shadow-2xl ring-1 ring-white/5 overflow-hidden transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]",
          isVisible ? "opacity-100 scale-100 translate-y-0" : "opacity-0 scale-95 translate-y-2 pointer-events-none"
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/5 bg-stone-950/40 select-none">
          <div className="flex items-center gap-2.5 min-w-0">
            <TypeIcon type={displayItem.type} className={cn("w-4 h-4 shrink-0", getTypeAccent(displayItem.type))} />
            <span className="text-xs font-semibold text-stone-200 truncate" title={displayItem.name}>
              {displayItem.name}
            </span>
            {displayItem.isMissing && (
              <span className="flex items-center gap-1 text-[10px] font-bold text-red-400 bg-red-950/60 px-2 py-0.5 rounded-full border border-red-800/40">
                <AlertCircle className="w-3 h-3" />
                {t('file_missing', 'Missing')}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            {typeof currentIndex === 'number' && typeof totalCount === 'number' && (
              <span className="text-xs font-medium text-stone-400 tabular-nums">
                {currentIndex + 1} / {totalCount}
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 flex items-center justify-center rounded-xl text-stone-400 hover:text-white hover:bg-white/10 transition-colors apple-press cursor-pointer"
              title="Close (Esc)"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <MediaQuickLookViewport
          displayItem={displayItem}
          displayUrl={displayUrl}
          slideDirection={slideDirection}
          isPlaying={isPlaying}
          videoRef={videoRef}
          audioRef={audioRef}
          onNavigate={handleNavigate}
          onSetDimensions={setDimensions}
          onSetDuration={setDuration}
          onSetCurrentTime={setCurrentTime}
          onPlaybackEnded={() => setIsPlaying(false)}
        />

        {!displayItem.isMissing && (displayItem.type === 'video' || displayItem.type === 'audio') && (
          <MediaQuickLookPlaybackBar
            isPlaying={isPlaying}
            currentTime={currentTime}
            duration={duration}
            volume={volume}
            isMuted={isMuted}
            onTogglePlay={togglePlay}
            onSeek={handleSeek}
            onToggleMute={toggleMute}
            onVolumeChange={handleVolumeChange}
          />
        )}

        {/* Metadata Footer */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-stone-950/80 border-t border-white/5 text-[11px] text-stone-400 select-none">
          <div className="flex items-center gap-3">
            <span className="text-[10px] font-bold tracking-wider text-stone-300 uppercase px-2 py-0.5 bg-white/10 rounded-xl border border-white/10">
              {fileExt}
            </span>
            {dimensions && (
              <span className="text-stone-400 font-medium tabular-nums">
                {dimensions.width} × {dimensions.height}
              </span>
            )}
          </div>

          <div className="truncate max-w-[50%] text-stone-500 text-[11px]" title={displayItem.path}>
            {displayItem.path}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
