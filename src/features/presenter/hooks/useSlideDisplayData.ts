import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useAtom } from 'jotai';
import { db } from '@/core/db';
import { useBibleStore } from '@/features/bible-browser/store/bibleStore';
import { usePresenterStore } from '@/features/presenter/store/presenterStore';
import { useMetadata } from './useMetadata';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { useShallow } from 'zustand/react/shallow';
import { appModeAtom, previewFontSizeAtom, showReferenceAtom, activeOverrideAtom } from '@/core/store/uiAtoms';
import { ICanvasSlide, SlideDisplayProps } from '@/core/types';
import {
  UseSlideDisplayDataReturn,
  getContainerSlideInfo,
  loadMaterializedContainerPresentation,
  queryBibleVersesForSlide,
  buildSyncBibleSecondVerse,
} from './slideDisplayDataUtils';

export type { UseSlideDisplayDataReturn };

/**
 * Hook to orchestrate all data fetching and store state for SlideDisplay
 */
export function useSlideDisplayData(options: SlideDisplayProps): UseSlideDisplayDataReturn {
  const {
    isProjector,
    activeVerse: propVerse,
    selectedSlide: propSlide,
    parallelVerse: propParallel,
    multiVerses: propMultiVerses,
    isMultiVerseMode: propIsMultiVerseMode,
    appMode: propAppMode,
    settings: propSettings
  } = options;

  const bibleStore = useBibleStore(useShallow(s => ({
    activeVerse: s.activeVerse,
    isMultiVerseMode: s.isMultiVerseMode,
    selectedVerses: s.selectedVerses,
    secondTranslationId: s.secondTranslationId
  })));
  const { settings: globalSettings } = usePresenterStore(useShallow(s => ({ settings: s.settings })));

  const presentationStore = usePresentationStore(useShallow(s => ({
    activeServiceId: s.activeServiceId,
    selectedPresentationId: s.selectedPresentationId,
    activePresentationId: s.activePresentationId,
    selectedPresentation: s.selectedPresentation,
    activePresentation: s.activePresentation,
    nestedPresentationsCache: s.nestedPresentationsCache,
    previewSlideId: s.previewSlideId,
    navigationParentSlideId: s.navigationParentSlideId,
    lastTransitionTrigger: s.lastTransitionTrigger,
    navigationDirection: s.navigationDirection
  })));

  const [storeAppMode] = useAtom(appModeAtom);
  const [previewFontSize] = useAtom(previewFontSizeAtom);
  const [showRef] = useAtom(showReferenceAtom);
  const [activeOverride] = useAtom(activeOverrideAtom);

  const settings = propSettings || globalSettings;
  const appMode = propAppMode !== undefined ? propAppMode : storeAppMode;

  // 1. Bible Data
  const activeVerse = isProjector ? propVerse : bibleStore.activeVerse;
  const isMultiVerseMode = isProjector
    ? !!propIsMultiVerseMode
    : (bibleStore.isMultiVerseMode || bibleStore.selectedVerses.length >= 2);
  const multiVerses = isProjector ? propMultiVerses : bibleStore.selectedVerses;

  const parallelVerseFromStore = useLiveQuery(
    async () => {
      if (!activeVerse || !bibleStore.secondTranslationId || appMode !== 'scripture' || isMultiVerseMode) return null;
      return await db.verses
        .where('[translationId+bookId+chapter]')
        .equals([bibleStore.secondTranslationId, activeVerse.bookId, activeVerse.chapter])
        .and(v => v.verseNumber === activeVerse.verseNumber)
        .first();
    },
    [activeVerse?.bookId, activeVerse?.chapter, activeVerse?.verseNumber, bibleStore.secondTranslationId, appMode, isMultiVerseMode]
  );
  const parallelVerse = (isProjector && propParallel !== undefined) ? propParallel : parallelVerseFromStore;

  // 2. Presentation Data
  const targetPresentationId = presentationStore.selectedPresentationId || presentationStore.activePresentationId;
  const dbPresentation = useLiveQuery(
    () => targetPresentationId ? db.presentationFiles.get(targetPresentationId) : undefined,
    [targetPresentationId]
  );

  const presentation = useMemo(() => {
    if (presentationStore.selectedPresentation && presentationStore.selectedPresentation.id === presentationStore.selectedPresentationId) return presentationStore.selectedPresentation;
    if (presentationStore.activePresentation && presentationStore.activePresentation.id === presentationStore.activePresentationId) return presentationStore.activePresentation;
    return dbPresentation;
  }, [presentationStore.selectedPresentation, presentationStore.selectedPresentationId, presentationStore.activePresentation, presentationStore.activePresentationId, dbPresentation]);

  const selectedSlideFromStore = useMemo(
    () => presentation?.slides?.find(s => s.id === presentationStore.previewSlideId),
    [presentation, presentationStore.previewSlideId]
  );

  const { masterPresId: containerMasterPresId, slideId: containerSlideId, hymnThemeId: containerHymnThemeId } =
    getContainerSlideInfo(isProjector, selectedSlideFromStore);

  const cachedContainerPres = containerSlideId
    ? (presentationStore.nestedPresentationsCache[containerSlideId] || (containerMasterPresId ? presentationStore.nestedPresentationsCache[containerMasterPresId] : undefined))
    : undefined;

  const queriedContainerPres = useLiveQuery(
    () => (!containerMasterPresId || cachedContainerPres)
      ? null
      : loadMaterializedContainerPresentation(containerMasterPresId, containerHymnThemeId),
    [containerMasterPresId, cachedContainerPres, containerHymnThemeId]
  );

  const resolvedContainerFirstSlide = (cachedContainerPres || queriedContainerPres)?.slides?.[0];
  const selectedSlide = isProjector ? propSlide : (resolvedContainerFirstSlide || selectedSlideFromStore);

  // 3. Bible Block Data
  const bibleVerses = useLiveQuery(() => queryBibleVersesForSlide(selectedSlide), [selectedSlide]);
  const syncBibleSecondVerse = useMemo(() => buildSyncBibleSecondVerse(selectedSlide), [selectedSlide]);

  const dbBibleSecondVerse = useLiveQuery(async () => {
    if (syncBibleSecondVerse || selectedSlide?.blockId !== 'bible') return null;
    const vars = (selectedSlide as ICanvasSlide).content.variables;
    const secTransId = vars.secondTranslationId as string | undefined;
    if (!secTransId || !vars.bookId || !vars.chapter || !vars.verseStart) return null;

    return await db.verses
      .where('[translationId+bookId+chapter]')
      .equals([secTransId, vars.bookId as string, Number(vars.chapter)])
      .and(v => v.verseNumber === Number(vars.verseStart))
      .first() ?? null;
  }, [selectedSlide, syncBibleSecondVerse]);

  const bibleSecondVerse = syncBibleSecondVerse || dbBibleSecondVerse || null;
  const { blocksMap, templatesMap } = useMetadata();

  return {
    appMode, settings, activeVerse: activeVerse ?? null, isMultiVerseMode, multiVerses: multiVerses ?? [], parallelVerse: parallelVerse ?? null,
    presentation, selectedSlide, bibleVerses: bibleVerses ?? null, bibleSecondVerse, blocksMap,
    templatesMap, previewFontSize, showRef, activeOverride, presentationStore
  };
}
