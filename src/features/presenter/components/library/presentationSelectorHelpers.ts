import type React from 'react';
import { IPresentationFile, IServiceFile } from '@/core/types';
import type { ModalType } from '@/core/store/modalStore';
import type { VirtualListHandle } from '@/shared/ui';

export interface PresentationSelectorDropdownProps {
  dropdownPosition: React.CSSProperties;
  activeService: IServiceFile | null;
  activeServiceId: string | null;
  activePresentationId: string | null;
  liveSlideId: string | null;
  liveRootPresentationId: string | null;
  listScrollRef: React.RefObject<VirtualListHandle | null>;
  filteredPresentations: IPresentationFile[];
  allExistingTags: string[];
  search: string;
  setSearch: (v: string) => void;
  filterStarredOnly: boolean;
  setFilterStarredOnly: (v: boolean) => void;
  filterType: PresentationFilterType;
  setFilterType: (v: PresentationFilterType) => void;
  selectedTag: string;
  setSelectedTag: (v: string) => void;
  sortBy: PresentationSortBy;
  setSortBy: (v: PresentationSortBy) => void;
  typeOptions: Array<{ value: string; label: string }>;
  tagOptions: Array<{ value: string; label: string }>;
  sortOptions: Array<{ value: string; label: string }>;
  addingNew: boolean;
  setAddingNew: (v: boolean) => void;
  newName: string;
  setNewName: (v: string) => void;
  renamingId: string | null;
  setRenamingId: (v: string | null) => void;
  renameValue: string;
  setRenameValue: (v: string) => void;
  editingTagsId: string | null;
  setEditingTagsId: (v: string | null) => void;
  tagSearchInput: string;
  setTagSearchInput: (v: string) => void;
  contextMenu: { x: number; y: number; presentation: IPresentationFile } | null;
  setContextMenu: (v: { x: number; y: number; presentation: IPresentationFile } | null) => void;
  exportMenu: { x: number; y: number; presentation: IPresentationFile } | null;
  setExportMenu: (v: { x: number; y: number; presentation: IPresentationFile } | null) => void;
  getItemKey: (pres: IPresentationFile) => string;
  estimatePresSize: () => number;
  onClose: () => void;
  onCreatePresentation: () => Promise<void>;
  onRenamePresentation: (id: string) => Promise<void>;
  onImportPresentation: () => Promise<void>;
  onAddTag: (presId: string, tag: string) => void;
  onRemoveTag: (presId: string, tag: string) => void;
  onToggleStar: (presId: string) => void;
  onExportPresentation: (presId: string) => void;
  onSelectPresentation: (presId: string) => void;
  onRemovePresentation: (presId: string) => void;
  openModal: (type: ModalType, props?: Record<string, unknown>) => void;
}

const naturalCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export type PresentationFilterType = 'all' | 'master' | 'usual';
export type PresentationSortBy = 'lastOpened' | 'alphabetical' | 'createdAt';

export const extractAllPresentationTags = (presentations: IPresentationFile[]): string[] => {
  const tagsSet = new Set<string>();
  presentations.forEach((p) => {
    if (p.tags) {
      p.tags.forEach((tag) => tagsSet.add(tag));
    }
  });
  return Array.from(tagsSet);
};

export const filterAndSortPresentations = ({
  presentations,
  search,
  filterStarredOnly,
  filterType,
  selectedTag,
  sortBy,
}: {
  presentations: IPresentationFile[];
  search: string;
  filterStarredOnly: boolean;
  filterType: PresentationFilterType;
  selectedTag: string;
  sortBy: PresentationSortBy;
}): IPresentationFile[] => {
  let list = [...presentations];

  if (search) {
    const q = search.toLowerCase();
    list = list.filter((p) => p.name.toLowerCase().includes(q));
  }

  if (filterStarredOnly) {
    list = list.filter((p) => p.isStarred);
  }

  if (filterType === 'master') {
    list = list.filter((p) => p.isMaster);
  } else if (filterType === 'usual') {
    list = list.filter((p) => !p.isMaster);
  }

  if (selectedTag) {
    list = list.filter((p) => p.tags && p.tags.includes(selectedTag));
  }

  list.sort((a, b) => {
    if (sortBy === 'lastOpened') {
      if (a.isStarred && !b.isStarred) return -1;
      if (!a.isStarred && b.isStarred) return 1;
    }

    if (sortBy === 'alphabetical') {
      return naturalCollator.compare(a.name, b.name);
    }
    if (sortBy === 'createdAt') {
      const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return dateB - dateA;
    }

    const dateA = a.lastOpened ? new Date(a.lastOpened).getTime() : (a.updatedAt ? new Date(a.updatedAt).getTime() : 0);
    const dateB = b.lastOpened ? new Date(b.lastOpened).getTime() : (b.updatedAt ? new Date(b.updatedAt).getTime() : 0);
    return dateB - dateA;
  });

  return list;
};

export const computeSelectorDropdownPosition = (triggerRect: DOMRect | null) => {
  if (!triggerRect) return { bottom: '4.5rem', left: '1rem', width: '500px' };
  const spacing = 8;
  const windowHeight = window.innerHeight;
  const windowWidth = window.innerWidth;
  const menuHeight = 520;
  const bottom = windowHeight - triggerRect.top + spacing;

  const width = Math.min(Math.max(triggerRect.width * 1.8, 520), windowWidth - 32);

  let left = Math.max(16, triggerRect.left);
  if (left + width > windowWidth - 16) {
    left = Math.max(16, windowWidth - width - 16);
  }

  if (triggerRect.top < menuHeight + spacing) {
    return { top: triggerRect.bottom + spacing, left, width };
  }
  return { bottom, left, width };
};
