import { db } from '@/core/db';
import { ITemplate, ITemplateSlide, ISlide, ICanvasSlide } from '@/core/types';
import { EktmpService } from '@/features/presenter/services/ektmpService';

export async function persistTemplatePropertiesUpdate(params: {
  editingTemplate: ITemplate;
  editName: string;
  editNameRu: string;
  editId: string;
  editBackgroundColor: string;
  editCategoryId: string | undefined;
  refreshNavTemplate: (t: ITemplate) => void;
}): Promise<void> {
  const {
    editingTemplate,
    editName,
    editNameRu,
    editId,
    editBackgroundColor,
    editCategoryId,
    refreshNavTemplate,
  } = params;

  const oldId = editingTemplate.id;
  const newId = editId.trim();

  const updatedTemplate: ITemplate = {
    ...editingTemplate,
    id: newId,
    name: editName,
    nameRu: editNameRu || editName,
    category: editCategoryId || editingTemplate.category,
    background: editingTemplate.background.map((bg, idx: number) =>
      idx === 0 && bg.type === 'color' ? { ...bg, color: editBackgroundColor } : bg
    ),
  };

  if (oldId !== newId) {
    const { getUserPresentations } = await import('@/core/db/presentationQueries');
    const presentations = await getUserPresentations();
    for (const pres of presentations) {
      let changed = false;
      const updatedSlides = pres.slides.map(s => {
        if (s.templateId === oldId) {
          changed = true;
          return { ...s, templateId: newId };
        }
        return s;
      });
      if (changed) {
        await db.presentationFiles.update(pres.id, { slides: updatedSlides });
      }
    }
    await db.templates.delete(oldId);
    await EktmpService.deleteFromFilesystem(oldId);
  }

  await db.templates.put(updatedTemplate);
  refreshNavTemplate(updatedTemplate);
  await EktmpService.saveAsEktmpFile(updatedTemplate.id);
}

export async function persistLayoutPropertiesUpdate(params: {
  template: ITemplate;
  slide: ITemplateSlide;
  allTemplates: ITemplate[];
  editName: string;
  editNameRu: string;
  editCategoryId: string | undefined;
  editParentTemplateId: string | undefined;
  refreshNavTemplate: (t: ITemplate) => void;
}): Promise<{ moved: boolean }> {
  const {
    template,
    slide,
    allTemplates,
    editName,
    editNameRu,
    editCategoryId,
    editParentTemplateId,
    refreshNavTemplate,
  } = params;

  if (editParentTemplateId && editParentTemplateId !== template.id) {
    const targetTemplate = allTemplates.find(t => t.id === editParentTemplateId);
    if (targetTemplate) {
      const movedSlide: ITemplateSlide = { ...slide, name: editName, nameRu: editNameRu || editName, categoryId: editCategoryId };
      const updatedSource: ITemplate = { ...template, templateSlides: template.templateSlides?.filter((ts: ITemplateSlide) => ts.id !== slide.id) };
      await db.templates.put(updatedSource);
      refreshNavTemplate(updatedSource);
      await EktmpService.saveAsEktmpFile(updatedSource.id);
      const updatedTarget: ITemplate = { ...targetTemplate, templateSlides: [...(targetTemplate.templateSlides || []), movedSlide] };
      await db.templates.put(updatedTarget);
      await EktmpService.saveAsEktmpFile(updatedTarget.id);
      return { moved: true };
    }
    return { moved: false };
  }

  const updatedTemplate: ITemplate = {
    ...template,
    templateSlides: template.templateSlides?.map((ts: ITemplateSlide) => ts.id === slide.id
      ? { ...ts, name: editName, nameRu: editNameRu || editName, categoryId: editCategoryId }
      : ts
    ),
  };
  await db.templates.put(updatedTemplate);
  refreshNavTemplate(updatedTemplate);
  await EktmpService.saveAsEktmpFile(updatedTemplate.id);
  return { moved: false };
}

export async function persistMoveBunch(
  template: ITemplate,
  sourceBlockId: string,
  targetBId: string,
  refreshNavTemplate: (t: ITemplate) => void
): Promise<void> {
  const updatedTemplate: ITemplate = {
    ...template,
    category: template.category === sourceBlockId ? targetBId : template.category,
    templateSlides: template.templateSlides?.map((s: ITemplateSlide) =>
      s.categoryId === sourceBlockId ? { ...s, categoryId: targetBId } : s
    ),
  };
  await db.templates.put(updatedTemplate);
  refreshNavTemplate(updatedTemplate);
  await EktmpService.saveAsEktmpFile(updatedTemplate.id);
}

export async function persistSlideContentUpdate(
  template: ITemplate,
  s: ITemplateSlide | 'base',
  currentSlide: ISlide,
  refreshNavTemplate: (t: ITemplate) => void
): Promise<void> {
  const canvasSlide = currentSlide.type === 'normal' ? currentSlide as ICanvasSlide : null;
  const newCanvasItems = (canvasSlide?.content?.canvasItems || []).map(item => ({ ...item, id: crypto.randomUUID() }));
  const updatedTemplate: ITemplate = s === 'base'
    ? { ...template, canvasItems: newCanvasItems, background: canvasSlide?.backgroundOverride || template.background }
    : {
      ...template,
      templateSlides: template.templateSlides?.map((ts: ITemplateSlide) =>
        ts.id === s.id ? { ...ts, canvasItems: newCanvasItems, backgroundOverride: canvasSlide?.backgroundOverride } : ts
      ),
    };
  await db.templates.put(updatedTemplate);
  refreshNavTemplate(updatedTemplate);
  await EktmpService.saveAsEktmpFile(updatedTemplate.id);
}
