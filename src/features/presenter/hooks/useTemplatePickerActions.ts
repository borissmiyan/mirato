import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ITemplate, ITemplateSlide, ISlide, IBlock } from '@/core/types';
import { toast } from '@/core/utils/toast';
import { ModalType } from '@/core/store/modalStore';

import { ConfirmState, EMPTY_CONFIRM } from './template-picker/types';
import { useTemplatePickerNaming } from './template-picker/useTemplatePickerNaming';
import { useTemplatePickerProperties } from './template-picker/useTemplatePickerProperties';
import { useTemplatePickerBlockManager } from './template-picker/useTemplatePickerBlockManager';
import { useTemplatePickerDeletion } from './template-picker/useTemplatePickerDeletion';
import {
  buildInsertedTemplateSlides,
  duplicateTemplateInDb,
  exportTemplateAsEktmp,
} from './template-picker/templatePickerActionUtils';

export type { ConfirmState };
export { EMPTY_CONFIRM };

interface UseTemplatePickerActionsParams {
  isDev: boolean;
  allTemplates: ITemplate[];
  allBlocks: IBlock[];
  blocksMap: Map<string, IBlock>;
  currentSlide: ISlide | undefined;
  currentBlock: IBlock | undefined;
  refreshNavTemplate: (t: ITemplate) => void;
  pushNav: (level: { type: 'template'; template: ITemplate }) => void;
  popNav: () => void;
  currentView: { type: string; template?: ITemplate };
}

/**
 * Hook for all template picker CRUD actions, orchestrating naming,
 * properties editing, block management, and deletion workflows.
 */
export function useTemplatePickerActions({
  isDev,
  allTemplates,
  blocksMap,
  currentSlide,
  currentBlock,
  refreshNavTemplate,
  pushNav,
  popNav,
  currentView,
}: UseTemplatePickerActionsParams) {
  const { t } = useTranslation();

  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; type: 'template' | 'block' | 'slide'; data: Record<string, unknown> } | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState>(EMPTY_CONFIRM);

  const naming = useTemplatePickerNaming({
    currentSlide,
    currentBlock,
    blocksMap,
    isDev,
    refreshNavTemplate,
    pushNav,
    setConfirmState,
  });

  const properties = useTemplatePickerProperties({
    allTemplates,
    currentSlide,
    isDev,
    refreshNavTemplate,
  });

  const blockManager = useTemplatePickerBlockManager({ setConfirmState });

  const deletion = useTemplatePickerDeletion({
    allTemplates,
    isDev,
    currentView,
    refreshNavTemplate,
    popNav,
    confirmState,
    setConfirmState,
  });

  const handleSelectTemplate = async (
    template: ITemplate,
    nestedSlide: ITemplateSlide | undefined,
    activePresentationId: string,
    presentation: { slides: ISlide[] },
    slideId: string,
    updatePresentationSlides: (id: string, slides: ISlide[]) => Promise<void>,
    setPreviewSlide: (id: string | null, pid?: string, rootId?: string, parentId?: string | null) => void,
    closeModal: (type?: ModalType) => void,
    modalType: ModalType
  ) => {
    const result = buildInsertedTemplateSlides(template, nestedSlide, presentation.slides, slideId);
    if (!result) return;
    await updatePresentationSlides(activePresentationId, result.orderedSlides);
    setPreviewSlide(result.newSlideId, activePresentationId);
    closeModal(modalType);
  };

  const handleDuplicateTemplate = async (template: ITemplate) => {
    await duplicateTemplateInDb(template, isDev);
    toast.success(t('template_duplicated', 'Template duplicated'));
  };

  const handleExportTemplate = async (template: ITemplate) => {
    try {
      await exportTemplateAsEktmp(template);
      toast.success(t('export_success', 'Template exported'));
    } catch (e) {
      console.error(e);
      toast.error(t('export_error', 'Failed to export template'));
    }
  };

  return {
    ...naming,
    ...properties,
    ...blockManager,
    contextMenu,
    setContextMenu,
    confirmState,
    setConfirmState,
    handleSelectTemplate,
    handleDuplicateTemplate,
    handleExportTemplate,
    requestDeleteSlide: deletion.requestDeleteSlide,
    requestDeleteBlockBunch: deletion.requestDeleteBlockBunch,
    requestDeleteTemplate: deletion.requestDeleteTemplate,
    openBlockForm: blockManager.handleStartEditBlock,
    handleConfirm: deletion.handleConfirm,
  };
}
