import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  FolderOpen,
  Image as ImageIcon,
  Film,
  Music,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  Tag,
  Sparkles,
  FolderSearch,
} from 'lucide-react';
import { MediaColorTag } from '@/core/types';
import { cn } from '@/core/utils/cn';
import { Button } from '@/shared/ui/Button';
import { TAG_COLORS } from './MediaPoolContextMenu';
import { MediaPoolStats, formatBytes } from './mediaPoolInfoUtils';

interface MediaPoolStatsOverviewProps {
  stats: MediaPoolStats;
  binCount: number;
  isRelinking: boolean;
  isCleaning: boolean;
  onBatchRelink: () => void;
  onCleanMissing: () => void;
}

export const MediaPoolStatsOverview: React.FC<MediaPoolStatsOverviewProps> = ({
  stats,
  binCount,
  isRelinking,
  isCleaning,
  onBatchRelink,
  onCleanMissing,
}) => {
  const { t } = useTranslation();

  return (
    <>
      {/* Key Metric Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="bg-stone-950/50 border border-white/5 rounded-xl p-3 flex flex-col">
          <span className="text-[10px] text-stone-400 font-medium uppercase tracking-wider">
            {t('media_pool.total_assets', 'Total Files')}
          </span>
          <span className="text-lg font-bold text-white mt-1 tabular-nums">{stats.total}</span>
        </div>

        <div className="bg-stone-950/50 border border-white/5 rounded-xl p-3 flex flex-col">
          <span className="text-[10px] text-stone-400 font-medium uppercase tracking-wider">
            {t('media_pool.storage_size', 'Storage Size')}
          </span>
          <span className="text-lg font-bold text-accent mt-1 tabular-nums">
            {stats.totalBytes > 0 ? formatBytes(stats.totalBytes) : '—'}
          </span>
        </div>

        <div className="bg-stone-950/50 border border-white/5 rounded-xl p-3 flex flex-col">
          <span className="text-[10px] text-stone-400 font-medium uppercase tracking-wider">
            {t('media_pool.bins', 'Bins')}
          </span>
          <span className="text-lg font-bold text-amber-400 mt-1 tabular-nums">{binCount}</span>
        </div>

        <div className={cn(
          "border rounded-xl p-3 flex flex-col",
          stats.missing > 0 ? "bg-red-950/30 border-red-500/30" : "bg-stone-950/50 border-white/5"
        )}>
          <span className="text-[10px] text-stone-400 font-medium uppercase tracking-wider">
            {t('media_pool.health', 'Health')}
          </span>
          <span className={cn(
            "text-lg font-bold mt-1 flex items-center gap-1.5",
            stats.missing > 0 ? "text-red-400" : "text-emerald-400"
          )}>
            {stats.missing > 0 ? (
              <>
                <AlertTriangle className="w-4 h-4" />
                <span>{stats.missing}</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span className="text-xs">{t('media_pool.all_good', '100% OK')}</span>
              </>
            )}
          </span>
        </div>
      </div>

      {/* Missing Files Alert & Batch Relink */}
      {stats.missing > 0 && (
        <div className="bg-red-950/20 border border-red-500/25 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            <div className="text-[11px] min-w-0">
              <p className="font-semibold text-red-200">
                {t('media_pool.missing_files_notice', '{{count}} missing files detected', { count: stats.missing })}
              </p>
              <p className="text-red-300/70 text-[10px]">
                {t('media_pool.missing_files_desc', 'Locate folder on disk to auto-relink matching files')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <Button
              size="xs"
              variant="secondary"
              onClick={onBatchRelink}
              disabled={isRelinking}
              leftIcon={<FolderOpen className={cn("w-3.5 h-3.5", isRelinking && "animate-spin")} />}
            >
              {isRelinking ? t('media_pool.relinking', 'Scanning...') : t('media_pool.batch_relink_btn', 'Find Folder...')}
            </Button>
            <Button
              size="xs"
              variant="danger"
              onClick={onCleanMissing}
              disabled={isCleaning}
              leftIcon={<Trash2 className="w-3.5 h-3.5" />}
            >
              {t('media_pool.clean_missing', 'Clean Missing ({{count}})', { count: stats.missing })}
            </Button>
          </div>
        </div>
      )}

      {/* Type Distribution Bar & Details */}
      <div className="bg-stone-950/40 border border-white/5 rounded-xl p-3.5 flex flex-col gap-3">
        <span className="text-[11px] font-semibold text-stone-300">
          {t('media_pool.type_breakdown', 'File Type Breakdown')}
        </span>
        <div className="h-2 w-full bg-stone-800 rounded-full overflow-hidden flex">
          {stats.imagesPct > 0 && (
            <div style={{ width: `${stats.imagesPct}%` }} className="bg-emerald-500 h-full transition-all" />
          )}
          {stats.videosPct > 0 && (
            <div style={{ width: `${stats.videosPct}%` }} className="bg-blue-500 h-full transition-all" />
          )}
          {stats.audioPct > 0 && (
            <div style={{ width: `${stats.audioPct}%` }} className="bg-purple-500 h-full transition-all" />
          )}
        </div>
        <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
          <div className="flex items-center gap-2">
            <ImageIcon className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="text-stone-300 truncate">{t('media_pool.images', 'Images')}:</span>
            <span className="font-bold text-white tabular-nums ml-auto">{stats.images}</span>
          </div>
          <div className="flex items-center gap-2">
            <Film className="w-3.5 h-3.5 text-blue-400 shrink-0" />
            <span className="text-stone-300 truncate">{t('media_pool.videos', 'Videos')}:</span>
            <span className="font-bold text-white tabular-nums ml-auto">{stats.videos}</span>
          </div>
          <div className="flex items-center gap-2">
            <Music className="w-3.5 h-3.5 text-purple-400 shrink-0" />
            <span className="text-stone-300 truncate">{t('media_pool.audio', 'Audio')}:</span>
            <span className="font-bold text-white tabular-nums ml-auto">{stats.audio}</span>
          </div>
        </div>
      </div>

      {/* Color Tags Summary */}
      {Object.keys(stats.tagCounts).length > 0 && (
        <div className="bg-stone-950/40 border border-white/5 rounded-xl p-3.5 flex flex-col gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-300">
            <Tag className="w-3.5 h-3.5 text-accent" />
            <span>{t('media_pool.color_tags', 'Color Tags')}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {(Object.entries(stats.tagCounts) as [MediaColorTag, number][]).map(([tag, count]) => (
              <div
                key={tag}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-stone-900 border border-white/5"
              >
                <div className={cn("w-2.5 h-2.5 rounded-full", TAG_COLORS[tag]?.bg)} />
                <span className="text-[10px] text-stone-300 capitalize">{tag}</span>
                <span className="text-[10px] font-bold text-white tabular-nums ml-1">{count}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
};

interface MediaPoolOrphanCleanerSectionProps {
  orphanData: { count: number; bytes: number; ids: string[] } | null;
  isScanningOrphans: boolean;
  isCleaningOrphans: boolean;
  onScanOrphans: () => void;
  onResetOrphans: () => void;
  onDeleteOrphans: () => void;
}

export const MediaPoolOrphanCleanerSection: React.FC<MediaPoolOrphanCleanerSectionProps> = ({
  orphanData,
  isScanningOrphans,
  isCleaningOrphans,
  onScanOrphans,
  onResetOrphans,
  onDeleteOrphans,
}) => {
  const { t } = useTranslation();

  return (
    <div className="bg-stone-950/40 border border-white/5 rounded-xl p-3.5 flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-300">
          <Sparkles className="w-3.5 h-3.5 text-accent" />
          <span>{t('media_pool.orphan_cleaner_title', 'Unused Assets Cleaner')}</span>
        </div>
        {!orphanData ? (
          <Button
            size="xs"
            variant="secondary"
            onClick={onScanOrphans}
            disabled={isScanningOrphans}
            leftIcon={<FolderSearch className={cn("w-3.5 h-3.5", isScanningOrphans && "animate-spin")} />}
          >
            {isScanningOrphans ? t('media_pool.scanning', 'Scanning...') : t('media_pool.scan_unused', 'Scan Unused Files')}
          </Button>
        ) : (
          <Button size="xs" variant="ghost" onClick={onResetOrphans}>
            {t('media_pool.rescan', 'Reset')}
          </Button>
        )}
      </div>

      {orphanData && (
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/5">
          <span className="text-[11px] text-stone-300">
            {orphanData.count === 0 ? (
              <span className="text-emerald-400 font-medium">
                {t('media_pool.no_unused_assets', 'All media assets are in use!')}
              </span>
            ) : (
              <span>
                {t('media_pool.unused_found', 'Found {{count}} unused files ({{size}})', {
                  count: orphanData.count,
                  size: formatBytes(orphanData.bytes)
                })}
              </span>
            )}
          </span>

          {orphanData.count > 0 && (
            <Button
              size="xs"
              variant="danger"
              onClick={onDeleteOrphans}
              disabled={isCleaningOrphans}
              leftIcon={<Trash2 className="w-3.5 h-3.5" />}
            >
              {t('media_pool.clean_unused_btn', 'Delete {{count}} Unused', { count: orphanData.count })}
            </Button>
          )}
        </div>
      )}
    </div>
  );
};
