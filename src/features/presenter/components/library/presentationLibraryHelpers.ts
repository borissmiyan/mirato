import { db } from '@/core/db';
import {
  ISlide,
  ICanvasSlide,
  ITemplate,
  ITemplateSlide,
  ICanvasItem,
  IPresentationFile,
} from '@/core/types';

/**
 * Load only library presentations (excluding hymns, service presentations, and binned items)
 * via indexed primaryKeys subtraction so Dexie NEVER deserializes 5,000+ bundled hymns (~100 MB)
 * on every slide edit or presentation update.
 */
export const queryLibraryPresentations = async (
  currentBinId: string | null
): Promise<IPresentationFile[]> => {
  if (currentBinId) {
    return db.presentationFiles.where('binId').equals(currentBinId).toArray();
  }
  if (
    typeof db.presentationFiles.where === 'function' &&
    typeof db.presentationFiles.toCollection === 'function' &&
    typeof db.presentationFiles.bulkGet === 'function'
  ) {
    const [allKeys, hymnKeys, serviceKeys, binKeys] = await Promise.all([
      db.presentationFiles.toCollection().primaryKeys(),
      db.presentationFiles.where('hymnalId').notEqual('').primaryKeys(),
      db.presentationFiles.where('serviceId').notEqual('').primaryKeys(),
      db.presentationFiles.where('binId').notEqual('').primaryKeys(),
    ]);
    const excluded = new Set([...hymnKeys, ...serviceKeys, ...binKeys]);
    const rootLibKeys = allKeys.filter((k) => !excluded.has(k));
    if (rootLibKeys.length === 0) return [];
    const rows = await db.presentationFiles.bulkGet(rootLibKeys);
    return rows.filter((p): p is IPresentationFile => Boolean(p && !p.serviceId && !p.hymnalId && !p.binId));
  }
  return db.presentationFiles
    .filter((p: IPresentationFile) => !p.serviceId && !p.hymnalId && !p.binId)
    .toArray();
};

export const insertTemplateSlide = (
  slides: ISlide[],
  previewSlideId: string | null,
  template: ITemplate,
  templateSlideId?: string,
  isBefore?: boolean
): { newSlide: ICanvasSlide; nextSlides: ISlide[] } => {
  const currentSlideIdx = slides.findIndex((s: ISlide) => s.id === previewSlideId);

  let slideLayout: ITemplateSlide | undefined;
  if (templateSlideId && template.templateSlides) {
    slideLayout = template.templateSlides.find((s: ITemplateSlide) => s.id === templateSlideId);
  }

  const sourceCanvasItems = slideLayout?.canvasItems || template.canvasItems || [];
  const newCanvasItems = sourceCanvasItems.map((item: ICanvasItem) => ({
    ...item,
    id: crypto.randomUUID(),
  }));

  const newSlide: ICanvasSlide = {
    id: crypto.randomUUID(),
    type: 'normal',
    order: slides.length,
    blockId: slideLayout?.categoryId || template.category,
    templateId: template.id,
    backgroundOverride: slideLayout?.backgroundOverride || undefined,
    content: {
      variables: template.assets?.[0]?.type === 'text' ? { content: template.assets[0].content } : {},
      canvasItems: newCanvasItems.length > 0 ? newCanvasItems : undefined,
    },
  };

  const nextSlides = [...slides];
  if (isBefore && currentSlideIdx !== -1) {
    nextSlides.splice(currentSlideIdx, 0, newSlide);
  } else if (currentSlideIdx !== -1) {
    nextSlides.splice(currentSlideIdx + 1, 0, newSlide);
  } else {
    nextSlides.push(newSlide);
  }

  return {
    newSlide,
    nextSlides: nextSlides.map((s, i) => ({ ...s, order: i })),
  };
};
