import React from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Download, Plus, X, MousePointerClick } from 'lucide-react';
import { CustomServiceIcon, CustomSlideStackIcon } from '@/shared/ui/SlideIcons';
import { ModalType } from '@/core/store/modalStore';
import { Button } from '@/shared/ui/Button';
import { VirtualList } from '@/shared/ui';
import { PresentationListItem } from './PresentationListItem';
import { PresentationContextMenu } from './PresentationContextMenu';
import { PresentationExportMenu } from './PresentationExportMenu';
import { PresentationSearchHeader } from './PresentationSearchHeader';
import type { PresentationSelectorDropdownProps } from './presentationSelectorHelpers';

export type { PresentationSelectorDropdownProps };

export const PresentationSelectorDropdown: React.FC<PresentationSelectorDropdownProps> = (props) => {
  const {
    dropdownPosition, activeService, activeServiceId, activePresentationId, liveSlideId,
    liveRootPresentationId, listScrollRef, filteredPresentations, allExistingTags,
    search, setSearch, filterStarredOnly, setFilterStarredOnly, filterType, setFilterType,
    selectedTag, setSelectedTag, sortBy, setSortBy, typeOptions, tagOptions, sortOptions,
    addingNew, setAddingNew, newName, setNewName, renamingId, setRenamingId,
    renameValue, setRenameValue, editingTagsId, setEditingTagsId, tagSearchInput, setTagSearchInput,
    contextMenu, setContextMenu, exportMenu, setExportMenu, getItemKey, estimatePresSize,
    onClose, onCreatePresentation, onRenamePresentation, onImportPresentation,
    onAddTag, onRemoveTag, onToggleStar, onExportPresentation, onSelectPresentation,
    onRemovePresentation, openModal,
  } = props;
  const { t } = useTranslation();

  return createPortal(
    <div className="fixed inset-0 z-10002 pointer-events-none">
      <button
        type="button"
        aria-label={t('close_menu', 'Close menu')}
        className="absolute inset-0 w-full h-full bg-transparent border-0 cursor-default pointer-events-auto"
        onClick={onClose}
      />

      <div
        className="absolute bg-stone-900 border border-white/10 rounded-xl shadow-2xl flex flex-col h-[520px] max-h-[calc(100vh-100px)] overflow-hidden animate-in fade-in zoom-in-95 duration-150 pointer-events-auto"
        style={dropdownPosition}
      >
        {/* Header */}
        <div className="p-3 border-b border-white/5 flex items-center justify-between bg-stone-950/40">
          <h3 className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">
            {t('presentations', 'Presentations')}
          </h3>
          <div className="flex items-center gap-1">
            {activeServiceId && !addingNew && (
              <Button
                size="xs"
                square
                variant="ghost"
                onClick={() => setAddingNew(true)}
                title={t('new_presentation', 'New Presentation')}
              >
                <Plus className="w-3.5 h-3.5" />
              </Button>
            )}
            <Button
              size="xs"
              square
              variant="ghost"
              onClick={onClose}
              title={t('close_menu', 'Close menu')}
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        <PresentationSearchHeader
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
          handleCreatePresentation={onCreatePresentation}
          t={t as never}
        />

        {/* Presentations List (Unified VirtualList) */}
        {activeService ? (
          <VirtualList
            listRef={listScrollRef}
            items={filteredPresentations}
            getItemKey={getItemKey}
            estimateItemHeight={estimatePresSize}
            gap={4}
            overscan={8}
            className="p-2"
            renderItem={(pres) => (
              <PresentationListItem
                pres={pres}
                isActive={activePresentationId === pres.id}
                isLive={Boolean(liveSlideId && liveRootPresentationId === pres.id)}
                isRenaming={renamingId === pres.id}
                renameValue={renameValue}
                setRenameValue={setRenameValue}
                onStartRename={() => { setRenamingId(pres.id); setRenameValue(pres.name); }}
                onCancelRename={() => setRenamingId(null)}
                onSaveRename={() => onRenamePresentation(pres.id)}
                isEditingTags={editingTagsId === pres.id}
                setEditingTagsId={setEditingTagsId}
                tagSearchInput={tagSearchInput}
                setTagSearchInput={setTagSearchInput}
                allExistingTags={allExistingTags}
                onAddTag={(tag) => onAddTag(pres.id, tag)}
                onRemoveTag={(tag) => onRemoveTag(pres.id, tag)}
                onToggleStar={() => onToggleStar(pres.id)}
                onExport={() => onExportPresentation(pres.id)}
                onExportContextMenu={(e) => {
                  setContextMenu(null);
                  setExportMenu({ x: e.clientX, y: e.clientY, presentation: pres });
                }}
                onDelete={() => {
                  openModal(ModalType.CONFIRM, {
                    title: t('confirm_delete', 'Confirm Delete'),
                    message: t('confirm_delete_presentation', 'Delete this presentation?'),
                    variant: 'danger',
                    onSelection: (confirmed: boolean) => {
                      if (confirmed) onRemovePresentation(pres.id);
                    },
                  });
                }}
                onSelect={() => {
                  onSelectPresentation(pres.id);
                  onClose();
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setContextMenu({ x: e.clientX, y: e.clientY, presentation: pres });
                }}
              />
            )}
            emptyState={
              <div className="py-8 flex flex-col items-center justify-center gap-2.5">
                <CustomSlideStackIcon className="w-8 h-8 text-stone-500/60" />
                <p className="text-xs font-medium text-stone-500 tracking-tight">
                  {search ? t('no_results', 'No results') : t('no_presentations', 'No presentations')}
                </p>
              </div>
            }
          />
        ) : (
          <div className="flex-1 py-12 flex flex-col items-center justify-center gap-3">
            <div className="relative flex items-center justify-center">
              <CustomServiceIcon className="w-10 h-10 text-stone-400/60" />
              <MousePointerClick
                className="absolute -right-2.5 -bottom-2 w-7 h-7 text-accent drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] pointer-events-none"
                fill="currentColor"
                strokeWidth={1.6}
              />
            </div>
            <p className="text-xs font-medium text-stone-400 tracking-tight">
              {t('select_service_first', 'Select Service First')}
            </p>
          </div>
        )}

        {/* Footer: Import */}
        {activeServiceId && (
          <div className="p-2 border-t border-white/5 bg-stone-950/40 shrink-0">
            <Button
              size="sm"
              variant="ghost"
              className="w-full text-xs font-bold uppercase tracking-wider"
              leftIcon={<Download className="w-4 h-4" />}
              onClick={onImportPresentation}
            >
              {t('import_presentation', 'Import (.mrtp / .pptx)')}
            </Button>
          </div>
        )}

        {contextMenu && (
          <PresentationContextMenu
            contextMenu={contextMenu}
            onClose={() => setContextMenu(null)}
            activeServiceId={activeServiceId}
            handleToggleStar={onToggleStar}
            setEditingTagsId={setEditingTagsId}
            setTagSearchInput={setTagSearchInput}
            setRenamingId={setRenamingId}
            setRenameValue={setRenameValue}
            handleExportPresentation={onExportPresentation}
          />
        )}

        {exportMenu && (
          <PresentationExportMenu
            x={exportMenu.x}
            y={exportMenu.y}
            presentationId={exportMenu.presentation.id}
            onExportMrtp={onExportPresentation}
            onClose={() => setExportMenu(null)}
          />
        )}
      </div>
    </div>,
    document.body
  );
};
