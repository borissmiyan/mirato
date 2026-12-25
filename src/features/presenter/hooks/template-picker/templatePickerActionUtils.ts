import { db } from '@/core/db';
import { ITemplate, ITemplateSlide, ISlide, ICanvasSlide, ICanvasItem } from '@/core/types';
import { EktmpService } from '@/features/presenter/services/ektmpService';

export function buildInsertedTemplateSlides(
  template: ITemplate,
  nestedSlide: ITemplateSlide | undefined,
  slides: ISlide[],
  slideId: string
): { orderedSlides: ISlide[]; newSlideId: string } | null {
  const currentIndex = slides.findIndex(s => s.id === slideId);
  if (currentIndex === -1) return null;

  const cs = slides[currentIndex];
  const sourceCanvasItems = nestedSlide?.canvasItems || template.canvasItems || [];
  const newCanvasItems = (sourceCanvasItems as ICanvasItem[]).map(item => ({ ...item, id: crypto.randomUUID() }));
  const newSlide: ICanvasSlide = {
    id: crypto.randomUUID(),
    type: 'normal',
    order: 0,
    blockId: cs.blockId,
    templateId: template.id,
    backgroundOverride: nestedSlide?.backgroundOverride,
    content: { variables: {}, canvasItems: newCanvasItems.length > 0 ? newCanvasItems : undefined },
  };
  const newSlides = [...slides];
  newSlides.splice(currentIndex + 1, 0, newSlide);
  const orderedSlides = newSlides.map((s, i) => ({ ...s, order: i }));
  return { orderedSlides, newSlideId: newSlide.id };
}

export async function duplicateTemplateInDb(template: ITemplate, isDev: boolean): Promise<void> {
  const duplicatedTemplate: ITemplate = {
    ...template,
    id: (isDev ? 'prebuilt-' : 'custom-') + Date.now().toString(),
    name: `${template.name} (Copy)`,
    nameRu: template.nameRu ? `${template.nameRu} (Копия)` : undefined,
    isUserCreated: !isDev,
    templateSlides: template.templateSlides?.map((ts: ITemplateSlide) => ({ ...ts, id: crypto.randomUUID() }))
  };
  await db.templates.add(duplicatedTemplate);
  await EktmpService.saveAsEktmpFile(duplicatedTemplate.id);
}

export async function exportTemplateAsEktmp(template: ITemplate): Promise<void> {
  await EktmpService.saveAsEktmpFile(template.id);
  const fileBlob = await EktmpService.pack(template.id);
  if (!fileBlob) throw new Error('File not found');

  const url = URL.createObjectURL(fileBlob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = `${template.id}.ektmp`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } finally {
    URL.revokeObjectURL(url);
  }
}
