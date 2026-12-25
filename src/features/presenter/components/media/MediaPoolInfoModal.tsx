import React, { useEffect, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { X, HardDrive, RefreshCw } from 'lucide-react';
import { IMediaItem, IMediaBin } from '@/core/types';
import { cn } from '@/core/utils/cn';
import { Button } from '@/shared/ui/Button';
import { IpcService } from '@/core/services/ipcService';
import { db } from '@/core/db';
import { toast } from '@/core/utils/toast';
import { MediaRelinkService } from '../../services/MediaRelinkService';
import { MediaCleanerService } from '../../services/MediaCleanerService';
import { computeMediaPoolStats } from './mediaPoolInfoUtils';
import {
  MediaPoolStatsOverview,
  MediaPoolOrphanCleanerSection,
} from './MediaPoolInfoSections';

interface MediaPoolInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  mediaItems: IMediaItem[];
  bins: IMediaBin[];
}

/**
 * Apple HIG modal presenting statistics, storage analysis, integrity checks,
 * batch relinking, and orphan media cleaning for Media Pool.
 */
export const MediaPoolInfoModal: React.FC<MediaPoolInfoModalProps> = ({
  isOpen,
  onClose,
  mediaItems,
  bins
}) => {
  const { t } = useTranslation();
  const [isRendered, setIsRendered] = useState(isOpen);
  const [isVisible, setIsVisible] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isCleaning, setIsCleaning] = useState(false);
  const [isRelinking, setIsRelinking] = useState(false);
  const [isScanningOrphans, setIsScanningOrphans] = useState(false);
  const [isCleaningOrphans, setIsCleaningOrphans] = useState(false);
  const [orphanData, setOrphanData] = useState<{ count: number; bytes: number; ids: string[] } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setIsRendered(true);
      const timer = requestAnimationFrame(() => setIsVisible(true));
      return () => cancelAnimationFrame(timer);
    } else {
      setIsVisible(false);
      const timer = setTimeout(() => setIsRendered(false), 200);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const stats = useMemo(() => computeMediaPoolStats(mediaItems), [mediaItems]);

  const handleVerifyIntegrity = async () => {
    if (!IpcService.isElectron()) return;
    setIsVerifying(true);
    let newlyMissing = 0;
    let recovered = 0;

    try {
      for (const item of mediaItems) {
        if (!item.data && item.path) {
          const fileStats = await IpcService.invoke('get-file-stats', item.path);
          const isMissing = !fileStats;
          if (isMissing !== item.isMissing) {
            await db.mediaPool.update(item.id, { isMissing });
            if (isMissing) newlyMissing++;
            else recovered++;
          }
        }
      }
      toast.success(
        t('media_pool.integrity_complete', 'Integrity check complete: {{missing}} missing, {{recovered}} restored', {
          missing: newlyMissing,
          recovered
        })
      );
    } catch (err) {
      console.error('[MediaPoolInfoModal] Integrity verification failed:', err);
      toast.error(t('media_pool.integrity_error', 'Failed to complete integrity check'));
    } finally {
      setIsVerifying(false);
    }
  };

  const handleCleanMissing = async () => {
    const missingIds = mediaItems.filter(i => i.isMissing).map(i => i.id);
    if (missingIds.length === 0) return;

    setIsCleaning(true);
    try {
      await db.mediaPool.where('id').anyOf(missingIds).delete();
      toast.success(t('media_pool.cleaned_missing', 'Removed {{count}} missing files', { count: missingIds.length }));
    } catch (err) {
      console.error('[MediaPoolInfoModal] Clean missing error:', err);
      toast.error(t('media_pool.clean_error', 'Failed to remove missing assets'));
    } finally {
      setIsCleaning(false);
    }
  };

  const handleBatchRelink = async () => {
    const missing = mediaItems.filter(i => i.isMissing);
    if (missing.length === 0) return;
    setIsRelinking(true);
    try {
      await MediaRelinkService.batchRelinkFromFolder(missing);
    } finally {
      setIsRelinking(false);
    }
  };

  const handleScanOrphans = async () => {
    setIsScanningOrphans(true);
    try {
      const { orphans, orphanBytes } = await MediaCleanerService.scanOrphans();
      setOrphanData({
        count: orphans.length,
        bytes: orphanBytes,
        ids: orphans.map(o => o.id)
      });
      if (orphans.length === 0) {
        toast.info(t('media_pool.no_orphans_found', 'No unused media files found. All assets are in use!'));
      }
    } catch (err) {
      console.error('[MediaPoolInfoModal] Scan orphans error:', err);
      toast.error(t('media_pool.scan_orphans_error', 'Failed to scan for unused files'));
    } finally {
      setIsScanningOrphans(false);
    }
  };

  const handleDeleteOrphans = async () => {
    if (!orphanData || orphanData.ids.length === 0) return;
    setIsCleaningOrphans(true);
    try {
      const count = await MediaCleanerService.deleteOrphans(orphanData.ids);
      toast.success(t('media_pool.orphans_deleted', 'Deleted {{count}} unused media assets', { count }));
      setOrphanData(null);
    } catch (err) {
      console.error('[MediaPoolInfoModal] Delete orphans error:', err);
      toast.error(t('media_pool.delete_orphans_error', 'Failed to delete unused assets'));
    } finally {
      setIsCleaningOrphans(false);
    }
  };

  if (!isRendered) return null;

  return createPortal(
    <div
      className={cn(
        "fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/80 backdrop-blur-xl transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]",
        isVisible ? "opacity-100" : "opacity-0 pointer-events-none"
      )}
      onClick={onClose}
    >
      <div
        className={cn(
          "relative flex flex-col w-full max-w-lg bg-stone-900/95 border border-white/10 rounded-2xl shadow-2xl ring-1 ring-white/5 overflow-hidden transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]",
          isVisible ? "opacity-100 scale-100 translate-y-0" : "opacity-0 scale-95 translate-y-2 pointer-events-none"
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/5 bg-stone-950/40 select-none">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-accent/10 border border-accent/20 flex items-center justify-center text-accent">
              <HardDrive className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight">
                {t('media_pool.storage_stats', 'Media Pool Statistics')}
              </h3>
              <p className="text-[11px] text-stone-400 font-medium">
                {t('media_pool.stats_subtitle', 'Storage analysis & asset health')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-xl text-stone-400 hover:text-white hover:bg-white/10 transition-colors apple-press cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 flex flex-col gap-4 text-xs max-h-[80dvh] overflow-y-auto no-scrollbar">
          <MediaPoolStatsOverview
            stats={stats}
            binCount={bins.length}
            isRelinking={isRelinking}
            isCleaning={isCleaning}
            onBatchRelink={handleBatchRelink}
            onCleanMissing={handleCleanMissing}
          />

          <MediaPoolOrphanCleanerSection
            orphanData={orphanData}
            isScanningOrphans={isScanningOrphans}
            isCleaningOrphans={isCleaningOrphans}
            onScanOrphans={handleScanOrphans}
            onResetOrphans={() => setOrphanData(null)}
            onDeleteOrphans={handleDeleteOrphans}
          />

          {/* Action Tools */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/5">
            {IpcService.isElectron() && (
              <Button
                size="xs"
                variant="secondary"
                onClick={handleVerifyIntegrity}
                disabled={isVerifying}
                leftIcon={<RefreshCw className={cn("w-3.5 h-3.5", isVerifying && "animate-spin")} />}
              >
                {t('media_pool.verify_integrity', 'Verify Files')}
              </Button>
            )}

            <div className="ml-auto">
              <Button size="xs" variant="primary" onClick={onClose}>
                {t('close', 'Close')}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
