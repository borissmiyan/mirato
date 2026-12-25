// @harness-ignore: touch-target (desktop-only compact toolbar/panel control)
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, FolderPlus, Music, Info, LayoutGrid, List, FolderTree } from 'lucide-react';
import { MediaType, MediaColorTag } from '@/core/types';
import { MediaSortOrder } from '../../hooks/useMediaPoolData';
import Button from '@/shared/ui/Button';
import IconButton from '@/shared/ui/IconButton';
import { SearchInput } from '@/shared/ui/SearchInput';
import { cn } from '@/core/utils/cn';
import { MediaViewMode } from './views';
import { MediaPoolToolbarMenus } from './MediaPoolToolbarMenus';

interface MediaPoolToolbarProps {
  filter: MediaType | 'all';
  setFilter: (filter: MediaType | 'all') => void;
  tagFilter?: MediaColorTag | 'all';
  setTagFilter?: (tag: MediaColorTag | 'all') => void;
  handleImportMedia: () => void;
  handleCreateBin: () => void;
  onOpenInfo?: () => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  sortBy: MediaSortOrder;
  setSortBy: (s: MediaSortOrder) => void;
  viewMode?: MediaViewMode;
  onSetViewMode?: (mode: MediaViewMode) => void;
  fileCount?: number;
  binCount?: number;
}

/**
 * Standardized Apple HIG toolbar for the Media Pool:
 * - Row 1: Actions (Import + New Bin + Storage Info)
 * - Row 2: Real-time search, Sort dropdown, and Filter/Tag dropdown with synchronized heights
 */
export const MediaPoolToolbar: React.FC<MediaPoolToolbarProps> = ({
  filter,
  setFilter,
  tagFilter = 'all',
  setTagFilter,
  handleImportMedia,
  handleCreateBin,
  onOpenInfo,
  searchQuery,
  setSearchQuery,
  sortBy,
  setSortBy,
  viewMode = 'grid',
  onSetViewMode,
}) => {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col gap-2 mb-2 shrink-0">
      {/* Row 1: Title on the left, View Mode Switcher on the right */}
      <div className="flex items-center justify-between shrink-0">
        <span className="text-[10px] font-bold text-stone-500 uppercase tracking-widest flex items-center gap-1.5 select-none">
          <Music className="w-3 h-3 text-stone-500" />
          {t('media_pool.title', 'Media Pool')}
        </span>

        {onSetViewMode && (
          <div className="flex items-center p-0.5 rounded-xl bg-stone-900/60 border border-white/5 shrink-0 gap-0.5" role="group" aria-label={t('media_pool.view_mode', 'View mode')}>
            <button
              type="button"
              onClick={() => onSetViewMode('grid')}
              className={cn(
                "p-1.5 rounded-xl transition-all cursor-pointer flex items-center justify-center",
                viewMode === 'grid'
                  ? "bg-white/15 text-white shadow-sm"
                  : "text-stone-400 hover:text-stone-200 hover:bg-white/5"
              )}
              title={t('media_pool.view_grid', 'Grid View')}
              aria-label={t('media_pool.view_grid', 'Grid View')}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onSetViewMode('list')}
              className={cn(
                "p-1.5 rounded-xl transition-all cursor-pointer flex items-center justify-center",
                viewMode === 'list'
                  ? "bg-white/15 text-white shadow-sm"
                  : "text-stone-400 hover:text-stone-200 hover:bg-white/5"
              )}
              title={t('media_pool.view_list', 'List View')}
              aria-label={t('media_pool.view_list', 'List View')}
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onSetViewMode('tree')}
              className={cn(
                "p-1.5 rounded-xl transition-all cursor-pointer flex items-center justify-center",
                viewMode === 'tree'
                  ? "bg-white/15 text-white shadow-sm"
                  : "text-stone-400 hover:text-stone-200 hover:bg-white/5"
              )}
              title={t('media_pool.view_tree', 'Tree List View')}
              aria-label={t('media_pool.view_tree', 'Tree List View')}
            >
              <FolderTree className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Row 2: Larger Import Button + Create Bin + Info */}
      <div className="flex items-center gap-1.5 shrink-0">
        <Button
          size="md"
          variant="secondary"
          onClick={handleImportMedia}
          leftIcon={<Plus className="w-4 h-4" />}
          className="flex-1 font-semibold"
        >
          {t('media_pool.import', 'Import')}
        </Button>

        <IconButton
          size="md"
          variant="secondary"
          icon={<FolderPlus className="w-4 h-4" />}
          onClick={handleCreateBin}
          label={t('media_pool.create_bin', 'Create Bin')}
        />

        {onOpenInfo && (
          <IconButton
            size="md"
            variant="secondary"
            icon={<Info className="w-4 h-4" />}
            onClick={onOpenInfo}
            label={t('media_pool.info', 'Storage & Statistics')}
          />
        )}
      </div>

      {/* Row 3: Search + Sort dropdown + Filter dropdown */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="flex-1 min-w-0">
          <SearchInput
            size="sm"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onClear={() => setSearchQuery('')}
            placeholder={t('media_pool.search_placeholder', 'Search media...')}
            className="w-full bg-stone-900/60 border-white/5 focus:border-accent/40"
          />
        </div>

        <MediaPoolToolbarMenus
          filter={filter}
          setFilter={setFilter}
          tagFilter={tagFilter}
          setTagFilter={setTagFilter}
          sortBy={sortBy}
          setSortBy={setSortBy}
        />
      </div>
    </div>
  );
};
