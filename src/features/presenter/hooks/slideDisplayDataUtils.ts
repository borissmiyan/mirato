import { db } from '@/core/db';
import { AppMode, Verse, ISlide, ICanvasSlide, INestedSlide, PresenterSettings, IBlock, ITemplate, IPresentationFile } from '@/core/types';
import { BUILT_IN_HYMN_THEMES } from '@/features/hymns/services/hymnThemeConstants';
import { materializeHymnPresentation, resolveHymnThemeFromList } from '@/features/hymns/services/hymnThemeMaterializer';

export interface UseSlideDisplayDataReturn {
  appMode: AppMode;
  settings: PresenterSettings;
  activeVerse: Verse | null;
  isMultiVerseMode: boolean;
  multiVerses: Verse[];
  parallelVerse: Verse | null;
  presentation: IPresentationFile | null | undefined;
  selectedSlide: ISlide | null | undefined;
  bibleVerses: Verse[] | null;
  bibleSecondVerse: Verse | null;
  blocksMap: Map<string, IBlock>;
  templatesMap: Map<string, ITemplate>;
  previewFontSize: number;
  showRef: boolean;
  activeOverride: string | null;
  presentationStore: {
    activeServiceId: string | null;
    selectedPresentationId: string | null;
    activePresentationId: string | null;
    selectedPresentation: IPresentationFile | null;
    activePresentation: IPresentationFile | null;
    previewSlideId: string | null;
    navigationParentSlideId: string | null;
    lastTransitionTrigger: number;
    navigationDirection: 'forward' | 'backward';
  };
}

export function getContainerSlideInfo(
  isProjector: boolean | undefined,
  slide: ISlide | undefined
): { masterPresId: string | undefined; slideId: string | undefined; hymnThemeId: unknown } {
  if (isProjector || !slide) {
    return { masterPresId: undefined, slideId: undefined, hymnThemeId: undefined };
  }
  const masterPresId = slide.type === 'normal' && slide.blockId === 'master-presentation'
    ? (slide as ICanvasSlide).masterPresentationId
    : (slide.type === 'nested' ? (slide as INestedSlide).presentationId : undefined);
  const slideId = masterPresId ? slide.id : undefined;
  const hymnThemeId = masterPresId && slide.type === 'normal'
    ? (slide as ICanvasSlide).content?.variables?.hymnThemeId
    : undefined;
  return { masterPresId, slideId, hymnThemeId };
}

export async function loadMaterializedContainerPresentation(
  masterPresId: string,
  containerHymnThemeId: unknown
): Promise<IPresentationFile | null> {
  const rawPres = await db.presentationFiles.get(masterPresId);
  if (!rawPres) return null;
  if (rawPres.hymnalId || rawPres.metadata?.isHymnLibraryItem) {
    const dbThemes = typeof db.hymnThemes?.toArray === 'function' ? await db.hymnThemes.toArray() : [];
    const themes = dbThemes.length > 0 ? dbThemes : BUILT_IN_HYMN_THEMES;
    const themeId = typeof containerHymnThemeId === 'string'
      ? containerHymnThemeId
      : (rawPres.metadata?.themeId as string | undefined);
    return materializeHymnPresentation(rawPres, resolveHymnThemeFromList(themeId, themes));
  }
  return rawPres;
}

export async function queryBibleVersesForSlide(selectedSlide: ISlide | null | undefined): Promise<Verse[] | null> {
  if (selectedSlide?.blockId !== 'bible' || !(selectedSlide as ICanvasSlide).content?.variables?.verses) return null;
  try {
    const canvasSlide = selectedSlide as ICanvasSlide;
    const verseNumbers = JSON.parse(canvasSlide.content.variables.verses as string) as number[];
    const transId = canvasSlide.content.variables.translationId as string;
    const bId = canvasSlide.content.variables.bookId as string;
    const chap = Number(canvasSlide.content.variables.chapter);

    return await db.verses
      .where('[translationId+bookId+chapter]')
      .equals([transId || 'KJV', bId || 'GEN', chap || 1])
      .filter(v => verseNumbers.includes(v.verseNumber))
      .toArray();
  } catch {
    return null;
  }
}

export function buildSyncBibleSecondVerse(selectedSlide: ISlide | null | undefined): Verse | null {
  if (selectedSlide?.blockId !== 'bible') return null;
  const vars = (selectedSlide as ICanvasSlide).content?.variables;
  const secTransId = vars?.secondTranslationId as string | undefined;
  const secText = vars?.secondVerseText as string | undefined;
  if (!secTransId || !secText) return null;
  return {
    id: 0,
    bookId: (vars.bookId as string) || 'GEN',
    chapter: Number(vars.chapter) || 1,
    verseNumber: Number(vars.verseStart) || 1,
    text: secText,
    translationId: secTransId,
  };
}
