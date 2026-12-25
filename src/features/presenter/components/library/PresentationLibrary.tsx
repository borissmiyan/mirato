import React, { useState, useMemo, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useAtom } from 'jotai';
import { db } from '@/core/db';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { useModalStore, ModalType } from '@/core/store/modalStore';
import { useShallow } from 'zustand/react/shallow';
import { useTranslation } from 'react-i18next';
import { CustomSlideStackIcon } from '@/shared/ui/SlideIcons';
import { ScrollArea } from '@/shared/ui';
import { cn } from '@/core/utils/cn';
import { devModeAtom } from '@/core/store/uiAtoms';
import { IBlock, ISlide, ITemplate, IPresentationFile, IPresentationBin } from '@/core/types';
import PresentationSelector from './PresentationSelector';
import { GraceLibExportService } from '@/features/presenter/services/GraceLibExportService';
import { IpcService } from '@/core/services/ipcService';
import { LibraryTemplatesSection } from './LibraryTemplatesSection';
import { LibraryPresentationsSection } from './LibraryPresentationsSection';
import { LibraryMediaSection } from './LibraryMediaSection';
import { LibraryContextMenu, LibraryContextMenuData } from './LibraryContextMenu';
import { LibraryHeader } from './LibraryHeader';
import { useLibraryInteraction } from '../../hooks/useLibraryInteraction';
import { GraceLibLibrarySkeleton, SkeletonOverlay, isForceSkeletonMode } from '@/app/components/ModeScreenSkeletons';
import { queryLibraryPresentations, insertTemplateSlide } from './presentationLibraryHelpers';

const EMPTY_PRESENTATIONS: IPresentationFile[] = [];
const EMPTY_BINS: IPresentationBin[] = [];
const EMPTY_BLOCKS: IBlock[] = [];
const EMPTY_TEMPLATES: ITemplate[] = [];

interface IPresentationLibraryProps {
  className?: string;
}

const PresentationLibrary: React.FC<IPresentationLibraryProps> = ({ className }) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language?.substring(0, 2) || 'en';
  const isRu = lang === 'ru';

  const {
    activePresentationId,
    updatePresentationSlides,
    setPreviewSlide,
    previewSlideId,
    graceLibSection,
    graceLibMediaBins,
    addMediaBin,
    updateMediaBin,
    removeMediaBin,
    templateNavPath,
    pushTemplateNav,
    setTemplateNavPath,
    presentationBinNavPath,
    setPresentationBinNavPath,
    createPresentationBin,
    renamePresentationBin,
    removePresentationBin,
    overrideTemplateSlide,
    updateTemplate,
    removeTemplate,
    renameTemplateSlide,
    removeTemplateSlide,
  } = usePresentationStore(
    useShallow((s) => ({
      activePresentationId: s.activePresentationId,
      updatePresentationSlides: s.updatePresentationSlides,
      setPreviewSlide: s.setPreviewSlide,
      previewSlideId: s.previewSlideId,
      graceLibSection: s.graceLibSection,
      graceLibMediaBins: s.graceLibMediaBins,
      addMediaBin: s.addMediaBin,
      updateMediaBin: s.updateMediaBin,
      removeMediaBin: s.removeMediaBin,
      templateNavPath: s.templateNavPath,
      pushTemplateNav: s.pushTemplateNav,
      setTemplateNavPath: s.setTemplateNavPath,
      presentationBinNavPath: s.presentationBinNavPath,
      setPresentationBinNavPath: s.setPresentationBinNavPath,
      createPresentationBin: s.createPresentationBin,
      renamePresentationBin: s.renamePresentationBin,
      removePresentationBin: s.removePresentationBin,
      overrideTemplateSlide: s.overrideTemplateSlide,
      updateTemplate: s.updateTemplate,
      removeTemplate: s.removeTemplate,
      renameTemplateSlide: s.renameTemplateSlide,
      removeTemplateSlide: s.removeTemplateSlide,
    }))
  );

  const openGlobalModal = useModalStore((s) => s.openModal);
  const [devMode] = useAtom(devModeAtom);
  const [contextMenu, setContextMenu] = useState<LibraryContextMenuData | null>(null);

  const blocks = useLiveQuery(() => db.blocks.toArray()) ?? EMPTY_BLOCKS;
  const presentation = useLiveQuery(
    () => (activePresentationId ? db.presentationFiles.get(activePresentationId) : undefined),
    [activePresentationId]
  );
  const presentationBins = useLiveQuery(() => db.presentationBins.toArray());
  const rawTemplates = useLiveQuery(() => db.templates.toArray());
  const allTemplates = rawTemplates ?? EMPTY_TEMPLATES;

  const selectedSlide = useMemo(
    () => presentation?.slides?.find((s: ISlide) => s.id === previewSlideId),
    [presentation, previewSlideId]
  );

  const currentBinId = presentationBinNavPath.length > 0
    ? presentationBinNavPath[presentationBinNavPath.length - 1]
    : null;

  const rawFilteredPresentations = useLiveQuery(
    () => queryLibraryPresentations(currentBinId),
    [currentBinId]
  );
  const filteredPresentations = rawFilteredPresentations ?? EMPTY_PRESENTATIONS;

  const filteredBins = useMemo(() => {
    if (!presentationBins) return EMPTY_BINS;
    return presentationBins.filter((b: IPresentationBin) => (b.parentId || null) === (currentBinId || null));
  }, [presentationBins, currentBinId]);

  const {
    isDragging,
    handleImportClick,
    handleDragOver,
    handleDragLeave,
    handleDrop,
  } = useLibraryInteraction({
    currentBinId,
    t,
    createPresentationBin,
  });

  useEffect(() => {
    if (!IpcService.isElectron()) return;

    const unsubs = [
      IpcService.on('menu:export-gracelib', () => {
        GraceLibExportService.exportGraceLib();
      }),
      IpcService.on('menu:export-presentations', () => {
        GraceLibExportService.exportCollection('presentations');
      }),
      IpcService.on('menu:export-templates', () => {
        GraceLibExportService.exportCollection('templates');
      }),
    ];

    return () => {
      unsubs.forEach((unsub) => unsub());
    };
  }, []);

  const handleTemplateClick = async (template: ITemplate, templateSlideId?: string, isBefore?: boolean) => {
    if (!activePresentationId || !presentation) return;
    const { newSlide, nextSlides } = insertTemplateSlide(
      presentation.slides || [],
      previewSlideId,
      template,
      templateSlideId,
      isBefore
    );
    await updatePresentationSlides(activePresentationId, nextSlides);
    setPreviewSlide(newSlide.id);
  };

  const handleOverrideTemplateSlideInLibrary = async (template: ITemplate | { id: string }, layoutSlideId: string) => {
    if (!selectedSlide) return;
    await overrideTemplateSlide(template.id, layoutSlideId, selectedSlide, devMode);
  };

  const currentNav = templateNavPath[templateNavPath.length - 1];
  const isLibraryHydrating = isForceSkeletonMode() || (
    (graceLibSection === 'templates' && rawTemplates === undefined) ||
    (graceLibSection === 'presentations' && rawFilteredPresentations === undefined)
  );

  return (
    <div className={cn('h-full flex flex-col bg-stone-900 border-r border-white/5 @container', className)}>
      <LibraryHeader
        graceLibSection={graceLibSection}
        templateNavPath={templateNavPath}
        presentationBinNavPath={presentationBinNavPath}
        presentationBins={presentationBins ?? EMPTY_BINS}
        isRu={isRu}
        t={t}
        setTemplateNavPath={setTemplateNavPath}
        setPresentationBinNavPath={setPresentationBinNavPath}
        handleImportClick={handleImportClick}
      />

      <div className="relative flex-1 min-h-0 flex flex-col">
        <ScrollArea className="p-3">
          {!graceLibSection ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
              <div className="w-full max-w-sm p-8 rounded-3xl bg-stone-950/20 border border-white/5 flex flex-col items-center gap-4 group transition-all hover:bg-stone-950/30">
                <div className="w-16 h-16 rounded-2xl bg-stone-800/50 flex items-center justify-center shadow-inner group-hover:scale-110 transition-transform">
                  <CustomSlideStackIcon className="w-8 h-8 text-stone-500 opacity-40 group-hover:text-accent group-hover:opacity-100 transition-all" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-stone-300 uppercase tracking-widest">{t('empty_library', 'Empty Selection')}</h3>
                  <p className="text-xs font-medium italic text-stone-500 max-w-[220px]">
                    {t('select_library_hint', 'Select a section in GraceLib to browse content')}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <>
              {graceLibSection === 'templates' && (
                <LibraryTemplatesSection
                  currentNav={currentNav}
                  allTemplates={allTemplates}
                  blocks={blocks}
                  isRu={isRu}
                  lang={lang}
                  selectedSlide={selectedSlide}
                  activePresentationId={activePresentationId}
                  devMode={devMode}
                  t={t}
                  pushTemplateNav={pushTemplateNav}
                  setContextMenu={setContextMenu}
                  handleTemplateClick={handleTemplateClick}
                  handleOverrideTemplateSlide={handleOverrideTemplateSlideInLibrary}
                />
              )}
              {graceLibSection === 'presentations' && (
                <LibraryPresentationsSection
                  filteredPresentations={filteredPresentations}
                  filteredBins={filteredBins}
                  currentBinId={currentBinId}
                  isDragging={isDragging}
                  isRu={isRu}
                  t={t}
                  activePresentationId={activePresentationId}
                  handlePresentationClick={(pres) => {
                    openGlobalModal(ModalType.PRESENTATION_IMPORTER, { presentationId: pres.id });
                  }}
                  pushPresentationBinNav={(id) => setPresentationBinNavPath([...presentationBinNavPath, id])}
                  handleCreateBin={() => {
                    openGlobalModal(ModalType.PROMPT, {
                      title: t('enter_bin_name', 'Enter bin name:'),
                      onSelection: (name: string | null) => {
                        if (name) createPresentationBin(name);
                      },
                    });
                  }}
                  setContextMenu={setContextMenu}
                  handleDragOver={handleDragOver}
                  handleDragLeave={handleDragLeave}
                  handleDrop={handleDrop}
                />
              )}
              {graceLibSection === 'media' && (
                <LibraryMediaSection
                  graceLibMediaBins={graceLibMediaBins}
                  t={t}
                  handleAddBin={() => {
                    openGlobalModal(ModalType.PROMPT, {
                      title: t('enter_bin_name', 'Enter bin name:'),
                      onSelection: (name: string | null) => {
                        if (name) addMediaBin(name);
                      },
                    });
                  }}
                  setContextMenu={setContextMenu}
                />
              )}
            </>
          )}
        </ScrollArea>
        <SkeletonOverlay show={isLibraryHydrating} className="flex flex-col">
          <GraceLibLibrarySkeleton />
        </SkeletonOverlay>
      </div>

      <div className="shrink-0 p-3 border-t border-white/5 bg-stone-950/60 relative z-30">
        <PresentationSelector />
      </div>

      <LibraryContextMenu
        contextMenu={contextMenu}
        onClose={() => setContextMenu(null)}
        t={t}
        isRu={isRu}
        devMode={devMode}
        openGlobalModal={openGlobalModal}
        updateTemplate={updateTemplate}
        renamePresentationBin={renamePresentationBin}
        updateMediaBin={updateMediaBin}
        removeTemplate={removeTemplate}
        templateNavPath={templateNavPath}
        setTemplateNavPath={setTemplateNavPath}
        removePresentationBin={removePresentationBin}
        presentationBinNavPath={presentationBinNavPath}
        setPresentationBinNavPath={setPresentationBinNavPath}
        removeMediaBin={removeMediaBin}
        renameTemplateSlide={renameTemplateSlide}
        removeTemplateSlide={removeTemplateSlide}
        handleOverrideTemplateSlide={handleOverrideTemplateSlideInLibrary}
      />
    </div>
  );
};

export default PresentationLibrary;
