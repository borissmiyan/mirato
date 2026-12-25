// @harness-ignore: touch-target (desktop-only compact toolbar/panel control)
import React, { useMemo, useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUpDown, Filter, Check, Layers, Image as ImageIcon, Film, Music } from 'lucide-react';
import { MediaType, MediaColorTag } from '@/core/types';
import { MediaSortOrder } from '../../hooks/useMediaPoolData';
import IconButton from '@/shared/ui/IconButton';
import { cn } from '@/core/utils/cn';
import { TAG_COLORS } from './MediaPoolContextMenu';

interface MediaPoolToolbarMenusProps {
  filter: MediaType | 'all';
  setFilter: (filter: MediaType | 'all') => void;
  tagFilter: MediaColorTag | 'all';
  setTagFilter?: (tag: MediaColorTag | 'all') => void;
  sortBy: MediaSortOrder;
  setSortBy: (s: MediaSortOrder) => void;
}

const COLOR_TAGS: MediaColorTag[] = ['red', 'orange', 'yellow', 'green', 'blue', 'purple'];

export const MediaPoolToolbarMenus: React.FC<MediaPoolToolbarMenusProps> = ({
  filter,
  setFilter,
  tagFilter,
  setTagFilter,
  sortBy,
  setSortBy,
}) => {
  const { t } = useTranslation();
  const [isSortOpen, setIsSortOpen] = useState(false);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const sortRef = useRef<HTMLDivElement>(null);
  const filterRef = useRef<HTMLDivElement>(null);

  const filterOptions = useMemo<{ value: MediaType | 'all'; label: string; icon: React.ReactNode }[]>(() => [
    { value: 'all', label: t('media_pool.all', 'All'), icon: <Layers className="w-3.5 h-3.5 text-stone-400" /> },
    { value: 'image', label: t('media_pool.image', 'Image'), icon: <ImageIcon className="w-3.5 h-3.5 text-stone-400" /> },
    { value: 'video', label: t('media_pool.video', 'Video'), icon: <Film className="w-3.5 h-3.5 text-stone-400" /> },
    { value: 'audio', label: t('media_pool.audio', 'Audio'), icon: <Music className="w-3.5 h-3.5 text-stone-400" /> },
  ], [t]);

  const sortOptions = useMemo<{ value: MediaSortOrder; label: string }[]>(() => [
    { value: 'date-desc', label: t('media_pool.sort_newest', 'Newest first') },
    { value: 'date-asc', label: t('media_pool.sort_oldest', 'Oldest first') },
    { value: 'name-asc', label: t('media_pool.sort_name_asc', 'Name (A-Z)') },
    { value: 'name-desc', label: t('media_pool.sort_name_desc', 'Name (Z-A)') },
    { value: 'type', label: t('media_pool.sort_type', 'By Type') },
  ], [t]);

  useEffect(() => {
    if (!isSortOpen && !isFilterOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (sortRef.current && !sortRef.current.contains(target)) {
        setIsSortOpen(false);
      }
      if (filterRef.current && !filterRef.current.contains(target)) {
        setIsFilterOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutsideClick);
    return () => window.removeEventListener('mousedown', handleOutsideClick);
  }, [isSortOpen, isFilterOpen]);

  const hasActiveFilter = filter !== 'all' || tagFilter !== 'all';

  return (
    <>
      <div className="relative shrink-0" ref={sortRef}>
        <IconButton
          size="sm"
          variant={isSortOpen ? "primary" : "secondary"}
          icon={<ArrowUpDown className="w-4 h-4" />}
          onClick={() => {
            setIsSortOpen(prev => !prev);
            setIsFilterOpen(false);
          }}
          label={t('media_pool.sort', 'Sort')}
        />

        {isSortOpen && (
          <div className="absolute right-0 top-full mt-1.5 w-40 py-1 rounded-xl bg-stone-900 border border-white/10 shadow-2xl z-50 animate-in fade-in zoom-in-95 duration-150">
            {sortOptions.map(opt => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setSortBy(opt.value);
                  setIsSortOpen(false);
                }}
                className={cn(
                  "flex items-center justify-between w-full px-2.5 py-1.5 text-xs font-medium transition-colors text-left cursor-pointer",
                  sortBy === opt.value
                    ? "text-accent bg-accent/10"
                    : "text-stone-300 hover:text-white hover:bg-white/5"
                )}
              >
                <span>{opt.label}</span>
                {sortBy === opt.value && <Check className="w-3.5 h-3.5 text-accent shrink-0" />}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="relative shrink-0" ref={filterRef}>
        <IconButton
          size="sm"
          variant={isFilterOpen || hasActiveFilter ? "primary" : "secondary"}
          icon={<Filter className="w-4 h-4" />}
          onClick={() => {
            setIsFilterOpen(prev => !prev);
            setIsSortOpen(false);
          }}
          label={t('media_pool.filter', 'Filter')}
          active={hasActiveFilter}
          className={cn(
            hasActiveFilter && "bg-accent/20 text-accent border-accent/40 hover:bg-accent/30"
          )}
        />

        {isFilterOpen && (
          <div className="absolute right-0 top-full mt-1.5 w-44 py-1 rounded-xl bg-stone-900 border border-white/10 shadow-2xl z-50 animate-in fade-in zoom-in-95 duration-150 max-h-80 overflow-y-auto no-scrollbar">
            <div className="px-2.5 py-1 text-[10px] font-bold text-stone-500 uppercase tracking-wider">
              {t('media_pool.type', 'Type')}
            </div>
            {filterOptions.map(opt => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setFilter(opt.value);
                  setIsFilterOpen(false);
                }}
                className={cn(
                  "flex items-center justify-between w-full px-2.5 py-1.5 text-xs font-medium transition-colors text-left cursor-pointer",
                  filter === opt.value
                    ? "text-accent bg-accent/10"
                    : "text-stone-300 hover:text-white hover:bg-white/5"
                )}
              >
                <span className="flex items-center gap-2">
                  {opt.icon}
                  <span>{opt.label}</span>
                </span>
                {filter === opt.value && <Check className="w-3.5 h-3.5 text-accent shrink-0" />}
              </button>
            ))}

            {setTagFilter && (
              <>
                <div className="my-1 border-t border-white/5" />
                <div className="px-2.5 py-1 text-[10px] font-bold text-stone-500 uppercase tracking-wider">
                  {t('media_pool.tags', 'Tags')}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTagFilter('all');
                    setIsFilterOpen(false);
                  }}
                  className={cn(
                    "flex items-center justify-between w-full px-2.5 py-1.5 text-xs font-medium transition-colors text-left cursor-pointer",
                    tagFilter === 'all'
                      ? "text-accent bg-accent/10"
                      : "text-stone-300 hover:text-white hover:bg-white/5"
                  )}
                >
                  <span>{t('media_pool.all_tags', 'All Tags')}</span>
                  {tagFilter === 'all' && <Check className="w-3.5 h-3.5 text-accent shrink-0" />}
                </button>
                {COLOR_TAGS.map(color => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => {
                      setTagFilter(color);
                      setIsFilterOpen(false);
                    }}
                    className={cn(
                      "flex items-center justify-between w-full px-2.5 py-1.5 text-xs font-medium transition-colors text-left cursor-pointer capitalize",
                      tagFilter === color
                        ? "text-accent bg-accent/10"
                        : "text-stone-300 hover:text-white hover:bg-white/5"
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <div className={cn("w-2.5 h-2.5 rounded-full", TAG_COLORS[color]?.bg)} />
                      <span>{TAG_COLORS[color]?.name || color}</span>
                    </span>
                    {tagFilter === color && <Check className="w-3.5 h-3.5 text-accent shrink-0" />}
                  </button>
                ))}
              </>
            )}
          </div>
        )}
      </div>
    </>
  );
};
