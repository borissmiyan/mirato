import React, { useState, useRef, useMemo, useLayoutEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { HardDrive } from 'lucide-react';
import { CustomSlideStackIcon } from '@/shared/ui/SlideIcons';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { useShallow } from 'zustand/react/shallow';
import { useModalStore } from '@/core/store/modalStore';
import { cn } from '@/core/utils/cn';
import { db } from '@/core/db';
import { useLiveQuery } from 'dexie-react-hooks';
import { IPresentationFile } from '@/core/types';
import { NavigationSelectorCard, VirtualListHandle } from '@/shared/ui';
import { usePresentationManagement } from '../../hooks/usePresentationManagement';
import {
  extractAllPresentationTags,
  filterAndSortPresentations,
  computeSelectorDropdownPosition,
  PresentationFilterType,
  PresentationSortBy,
} from './presentationSelectorHelpers';
import { PresentationSelectorDropdown } from './PresentationSelectorDropdown';

interface PresentationSelectorProps {
  className?: string;
}

const PresentationSelector: React.FC<PresentationSelectorProps> = ({ className }) => {
  const { t } = useTranslation();
  const {
    activeService,
    activeServiceId,
    activePresentation,
    activePresentationId,
    liveSlideId,
    liveRootPresentationId,
    setActivePresentation,
    removePresentation,
  } = usePresentationStore(
    useShallow((s) => ({
      activeService: s.activeService,
      activeServiceId: s.activeServiceId,
      activePresentation: s.activePresentation,
      activePresentationId: s.activePresentationId,
      liveSlideId: s.liveSlideId,
      liveRootPresentationId: s.liveRootPresentationId,
      setActivePresentation: s.setActivePresentation,
      removePresentation: s.removePresentation,
    }))
  );

  const openModal = useModalStore((s) => s.openModal);

  const [isOpen, setIsOpen] = useState(false);
  const [triggerRect, setTriggerRect] = useState<DOMRect | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listScrollRef = useRef<VirtualListHandle>(null);
  const [search, setSearch] = useState('');
  const [addingNew, setAddingNew] = useState(false);
  const [newName, setNewName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    presentation: IPresentationFile;
  } | null>(null);
  const [exportMenu, setExportMenu] = useState<{
    x: number;
    y: number;
    presentation: IPresentationFile;
  } | null>(null);

  const [filterStarredOnly, setFilterStarredOnly] = useState(false);
  const [filterType, setFilterType] = useState<PresentationFilterType>('all');
  const [selectedTag, setSelectedTag] = useState<string>('');
  const [sortBy, setSortBy] = useState<PresentationSortBy>('lastOpened');
  const [editingTagsId, setEditingTagsId] = useState<string | null>(null);
  const [tagSearchInput, setTagSearchInput] = useState('');

  const livePresentations = useLiveQuery(async () => {
    if (!activeService?.presentationIds?.length) return [];
    const all = await db.presentationFiles.bulkGet(activeService.presentationIds);
    return all
      .filter((p): p is IPresentationFile => Boolean(p))
      .map((p) => ({
        ...p,
        slides: { length: p.slides?.length ?? 0 } as unknown as IPresentationFile['slides'],
      }));
  }, [activeService?.presentationIds]);
  const presentations = useMemo(() => livePresentations || [], [livePresentations]);

  const allExistingTags = useMemo(() => extractAllPresentationTags(presentations), [presentations]);

  const filteredPresentations = useMemo(
    () =>
      filterAndSortPresentations({
        presentations,
        search,
        filterStarredOnly,
        filterType,
        selectedTag,
        sortBy,
      }),
    [presentations, search, filterStarredOnly, filterType, selectedTag, sortBy]
  );

  const hasScrolledOnOpenRef = useRef(false);
  const getItemKey = useCallback((pres: IPresentationFile) => pres.id, []);
  const estimatePresSize = useCallback(() => 56, []);

  useLayoutEffect(() => {
    if (!isOpen) {
      hasScrolledOnOpenRef.current = false;
      return;
    }
    if (hasScrolledOnOpenRef.current || !activePresentationId || filteredPresentations.length === 0) {
      return;
    }
    const activeIndex = filteredPresentations.findIndex((p) => p.id === activePresentationId);
    if (activeIndex === -1) return;

    hasScrolledOnOpenRef.current = true;
    listScrollRef.current?.scrollToIndex(activeIndex, 'center');
  }, [isOpen, activePresentationId, filteredPresentations]);

  const {
    handleCreatePresentation: createPres,
    handleRenamePresentation: renamePres,
    handleAddTag,
    handleRemoveTag,
    handleToggleStar,
    handleExportPresentation,
    handleImportPresentation: importPres,
  } = usePresentationManagement(activeServiceId);

  const handleCreatePresentation = async () => {
    await createPres(newName);
    setNewName('');
    setAddingNew(false);
  };

  const handleRenamePresentation = async (id: string) => {
    await renamePres(id, renameValue);
    setRenamingId(null);
    setRenameValue('');
  };

  const handleImportPresentation = async () => {
    await importPres();
    setIsOpen(false);
  };

  const handleToggle = () => {
    if (!isOpen && triggerRef.current) {
      setTriggerRect(triggerRef.current.getBoundingClientRect());
    }
    setIsOpen(!isOpen);
  };

  const dropdownPosition = useMemo(() => computeSelectorDropdownPosition(triggerRect), [triggerRect]);

  const typeOptions = [
    { value: 'all', label: t('type_all', 'All Types') },
    { value: 'master', label: t('type_master', 'Master') },
    { value: 'usual', label: t('type_usual', 'Usual') },
  ];

  const tagOptions = [
    { value: '', label: t('filter_tags', 'Tags') },
    ...allExistingTags.map((tag) => ({ value: tag, label: tag })),
  ];

  const sortOptions = [
    { value: 'lastOpened', label: t('last_opened', 'Recent') },
    { value: 'alphabetical', label: t('alphabetical', 'A-Z') },
    { value: 'createdAt', label: t('date_created', 'Created') },
  ];

  return (
    <div className={cn('relative', className)}>
      <NavigationSelectorCard
        ref={triggerRef}
        onClick={handleToggle}
        title={activePresentation ? activePresentation.name : t('select_presentation', 'Select Presentation')}
        subtitle={
          activePresentation
            ? (() => {
                const count = activePresentation.slides.length;
                const label = t('slides_count', { count, defaultValue: `${count} slides` });
                return label === 'slides_count' ? `${count} slides` : label;
              })()
            : t('no_presentation_active', 'None Active')
        }
        badge={<CustomSlideStackIcon className="w-4 h-4" />}
        badgeVariant={activePresentation ? 'accent' : 'muted'}
        trailing={
          activePresentation?.fileHandle ? (
            <div title={t('linked_to_disk', 'Linked to disk')}>
              <HardDrive className="w-3.5 h-3.5 text-accent" />
            </div>
          ) : undefined
        }
        isOpen={isOpen}
        ariaLabel={activePresentation ? activePresentation.name : t('select_presentation', 'Select Presentation')}
      />

      {isOpen && (
        <PresentationSelectorDropdown
          dropdownPosition={dropdownPosition}
          activeService={activeService}
          activeServiceId={activeServiceId}
          activePresentationId={activePresentationId}
          liveSlideId={liveSlideId}
          liveRootPresentationId={liveRootPresentationId}
          listScrollRef={listScrollRef}
          filteredPresentations={filteredPresentations}
          allExistingTags={allExistingTags}
          search={search}
          setSearch={setSearch}
          filterStarredOnly={filterStarredOnly}
          setFilterStarredOnly={setFilterStarredOnly}
          filterType={filterType}
          setFilterType={setFilterType}
          selectedTag={selectedTag}
          setSelectedTag={setSelectedTag}
          sortBy={sortBy}
          setSortBy={setSortBy}
          typeOptions={typeOptions}
          tagOptions={tagOptions}
          sortOptions={sortOptions}
          addingNew={addingNew}
          setAddingNew={setAddingNew}
          newName={newName}
          setNewName={setNewName}
          renamingId={renamingId}
          setRenamingId={setRenamingId}
          renameValue={renameValue}
          setRenameValue={setRenameValue}
          editingTagsId={editingTagsId}
          setEditingTagsId={setEditingTagsId}
          tagSearchInput={tagSearchInput}
          setTagSearchInput={setTagSearchInput}
          contextMenu={contextMenu}
          setContextMenu={setContextMenu}
          exportMenu={exportMenu}
          setExportMenu={setExportMenu}
          getItemKey={getItemKey}
          estimatePresSize={estimatePresSize}
          onClose={() => setIsOpen(false)}
          onCreatePresentation={handleCreatePresentation}
          onRenamePresentation={handleRenamePresentation}
          onImportPresentation={handleImportPresentation}
          onAddTag={handleAddTag}
          onRemoveTag={handleRemoveTag}
          onToggleStar={handleToggleStar}
          onExportPresentation={handleExportPresentation}
          onSelectPresentation={setActivePresentation}
          onRemovePresentation={removePresentation}
          openModal={openModal}
        />
      )}
    </div>
  );
};

export default PresentationSelector;
