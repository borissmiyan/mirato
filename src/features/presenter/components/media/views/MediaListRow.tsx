// @harness-ignore: touch-target (desktop-only compact toolbar/panel control)
import React from 'react';
import { Play, Pause, Eye, MoreVertical } from 'lucide-react';
import { IMediaItem } from '@/core/types';
import { cn } from '@/core/utils/cn';
import { TypeIcon, getTypeAccent } from '../MediaItemCard';
import { TAG_COLORS } from '../MediaPoolContextMenu';
import { useMediaUrl } from '@/core/hooks/useMediaUrl';

const formatDuration = (seconds?: number): string => {
  if (!seconds || !isFinite(seconds)) return '—';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
};

const formatDate = (timestamp?: number): string => {
  if (!timestamp) return '—';
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'numeric',
    day: 'numeric',
    year: '2-digit'
  });
};

export interface MediaListRowProps {
  item: IMediaItem;
  isSelected: boolean;
  isPlaying: boolean;
  mediaTime?: { current: number; duration: number };
  onClick: (e: React.MouseEvent) => void;
  onDoubleClick: () => void;
  onDragStart: (e: React.DragEvent) => void;
  onContextMenu: (e: React.MouseEvent) => void;
  onTogglePlayback: (e: React.MouseEvent) => void;
}

export const MediaListRow: React.FC<MediaListRowProps> = React.memo(({
  item,
  isSelected,
  isPlaying,
  mediaTime,
  onClick,
  onDoubleClick,
  onDragStart,
  onContextMenu,
  onTogglePlayback
}) => {
  const displayUrl = useMediaUrl(item.type === 'image' ? item : null);

  return (
    <div
      draggable
      onClick={onClick}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onDoubleClick();
      }}
      onDragStart={onDragStart}
      onContextMenu={onContextMenu}
      className={cn(
        "group flex items-center gap-2 px-2 py-1.5 rounded-xl border transition-all cursor-pointer select-none text-xs",
        isSelected
          ? "bg-accent/15 border-accent/30 text-white"
          : "bg-stone-900/40 hover:bg-stone-800/60 border-white/5 hover:border-white/10 text-stone-300",
        item.isMissing && "border-red-500/30 bg-red-950/20"
      )}
    >
      {/* Thumbnail or Type Icon */}
      <div className="w-8 h-8 rounded-xl overflow-hidden bg-stone-950 shrink-0 flex items-center justify-center border border-white/5 relative">
        {item.type === 'image' && displayUrl && !item.isMissing ? (
          <img src={displayUrl} alt="" className="w-full h-full object-cover" />
        ) : item.type === 'video' && item.thumbnailUrl ? (
          <img src={item.thumbnailUrl} alt="" className="w-full h-full object-cover" />
        ) : (
          <TypeIcon type={item.type} className={cn("w-4 h-4", getTypeAccent(item.type))} />
        )}

        {item.type === 'audio' && !item.isMissing && (
          <button
            type="button"
            onClick={onTogglePlayback}
            className={cn(
              "absolute inset-0 flex items-center justify-center bg-black/60 transition-opacity",
              isPlaying ? "opacity-100" : "opacity-0 group-hover:opacity-100"
            )}
          >
            {isPlaying ? <Pause className="w-3 h-3 text-white" /> : <Play className="w-3 h-3 text-white translate-x-px" />}
          </button>
        )}
      </div>

      {/* Name and path */}
      <div className="flex-1 min-w-0 flex flex-col justify-center">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className={cn("font-medium truncate", isSelected ? "text-accent" : "text-stone-200")}>
            {item.name}
          </span>
          {item.isMissing && (
            <span className="text-[9px] px-1 py-0.2 rounded bg-red-500/20 text-red-400 font-bold uppercase shrink-0">
              Missing
            </span>
          )}
        </div>
        <span className="text-[10px] text-stone-500 truncate block">
          {item.path || item.id}
        </span>
      </div>

      {/* Tag Dot */}
      <div className="w-4 shrink-0 flex items-center justify-center">
        {item.colorTag && TAG_COLORS[item.colorTag] && (
          <div
            className={cn("w-2 h-2 rounded-full", TAG_COLORS[item.colorTag].bg)}
            title={TAG_COLORS[item.colorTag].name}
          />
        )}
      </div>

      {/* Type badge */}
      <span className="text-[10px] text-stone-500 uppercase tracking-wider font-sans tabular-nums shrink-0 w-12 text-center">
        {item.type}
      </span>

      {/* Duration */}
      <span className="text-[10px] text-stone-400 font-sans tabular-nums shrink-0 w-12 text-right">
        {formatDuration(mediaTime?.duration ?? item.duration)}
      </span>

      {/* Date */}
      <span className="text-[10px] text-stone-500 font-sans tabular-nums shrink-0 w-16 text-right">
        {formatDate(item.createdAt)}
      </span>

      {/* Actions */}
      <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDoubleClick();
          }}
          className="p-1 rounded-xl hover:bg-white/10 text-stone-400 hover:text-white"
          title="Quick Look"
        >
          <Eye className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onContextMenu}
          className="p-1 rounded-xl hover:bg-white/10 text-stone-400 hover:text-white"
          title="Menu"
        >
          <MoreVertical className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
});

MediaListRow.displayName = 'MediaListRow';
