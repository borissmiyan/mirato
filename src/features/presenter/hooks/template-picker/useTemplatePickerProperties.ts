import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ITemplate, ITemplateSlide, ISlide } from '@/core/types';
import { toast } from '@/core/utils/toast';
import {
  persistTemplatePropertiesUpdate,
  persistLayoutPropertiesUpdate,
  persistMoveBunch,
  persistSlideContentUpdate,
} from './templatePickerPropertiesUtils';

interface UseTemplatePickerPropertiesParams {
  allTemplates: ITemplate[];
  currentSlide: ISlide | undefined;
  isDev: boolean;
  refreshNavTemplate: (t: ITemplate) => void;
}

export function useTemplatePickerProperties({
  allTemplates,
  currentSlide,
  isDev,
  refreshNavTemplate,
}: UseTemplatePickerPropertiesParams) {
  const { t } = useTranslation();

  const [editingTemplate, setEditingTemplate] = useState<ITemplate | null>(null);
  const [editingLayout, setEditingLayout] = useState<{ template: ITemplate; slide: ITemplateSlide } | null>(null);
  const [editName, setEditName] = useState('');
  const [editNameRu, setEditNameRu] = useState('');
  const [editId, setEditId] = useState('');
  const [editBackgroundColor, setEditBackgroundColor] = useState('#000000');
  const [editCategoryId, setEditCategoryId] = useState<string | undefined>(undefined);
  const [editParentTemplateId, setEditParentTemplateId] = useState<string | undefined>(undefined);
  const [movingBunch, setMovingBunch] = useState<{ template: ITemplate; sourceBlockId: string } | null>(null);

  const handleOpenProperties = (template: ITemplate) => {
    setEditingTemplate(template);
    setEditName(template.name);
    setEditNameRu(template.nameRu || '');
    setEditId(template.id);
    const bgLayer = template.background?.[0];
    setEditBackgroundColor(bgLayer && bgLayer.type === 'color' ? (bgLayer.color || '#000000') : '#000000');
    setEditCategoryId(template.category);
  };

  const handleOpenLayoutProperties = (template: ITemplate, slide: ITemplateSlide) => {
    setEditingLayout({ template, slide });
    setEditName(slide.name || '');
    setEditNameRu(slide.nameRu || '');
    setEditCategoryId(slide.categoryId || template.category);
    setEditParentTemplateId(template.id);
  };

  const handleUpdateTemplateProperties = async () => {
    if (!editingTemplate || !editName || !editId) return;
    await persistTemplatePropertiesUpdate({
      editingTemplate,
      editName,
      editNameRu,
      editId,
      editBackgroundColor,
      editCategoryId,
      refreshNavTemplate,
    });
    setEditingTemplate(null);
    toast.success(t('edit_properties'));
  };

  const handleUpdateLayoutProperties = async () => {
    if (!editingLayout || !editName) return;
    const { template, slide } = editingLayout;
    const { moved } = await persistLayoutPropertiesUpdate({
      template,
      slide,
      allTemplates,
      editName,
      editNameRu,
      editCategoryId,
      editParentTemplateId,
      refreshNavTemplate,
    });
    if (moved) toast.success(t('layout_moved'));
    setEditingLayout(null);
    setEditParentTemplateId(undefined);
  };

  const handleMoveBunch = async (targetBId: string) => {
    if (!movingBunch) return;
    await persistMoveBunch(movingBunch.template, movingBunch.sourceBlockId, targetBId, refreshNavTemplate);
    setMovingBunch(null);
    toast.success(t('slides_moved'));
  };

  const handleUpdateSlideContent = async (template: ITemplate, s: ITemplateSlide | 'base') => {
    if (!currentSlide) return;
    if (!isDev && !template.isUserCreated) {
      toast.warning(t('cannot_update_default'));
      return;
    }
    await persistSlideContentUpdate(template, s, currentSlide, refreshNavTemplate);
    toast.success(t('update_with_current'));
  };

  return {
    editingTemplate,
    setEditingTemplate,
    editingLayout,
    setEditingLayout,
    editName,
    setEditName,
    editNameRu,
    setEditNameRu,
    editId,
    setEditId,
    editBackgroundColor,
    setEditBackgroundColor,
    editCategoryId,
    setEditCategoryId,
    editParentTemplateId,
    setEditParentTemplateId,
    movingBunch,
    setMovingBunch,
    handleOpenProperties,
    handleOpenLayoutProperties,
    handleUpdateTemplateProperties,
    handleUpdateLayoutProperties,
    handleMoveBunch,
    handleUpdateSlideContent,
  };
}
