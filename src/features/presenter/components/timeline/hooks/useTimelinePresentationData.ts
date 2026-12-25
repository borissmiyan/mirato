import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db';
import { AppMode, IPresentationFile, ISlide } from '@/core/types';

const EMPTY_SLIDES: ISlide[] = [];

interface UseTimelinePresentationDataParams {
    activePresentationId: string | null;
    activePresentation: IPresentationFile | null;
    appMode: AppMode;
    navigationParentSlideId: string | null;
    dragActiveRef: React.MutableRefObject<boolean>;
}

/**
 * Resolves the active timeline presentation with hymns/presentation mode isolation,
 * read-only built-in hymn detection, and local slide state synced with drag state.
 */
export function useTimelinePresentationData({
    activePresentationId,
    activePresentation,
    appMode,
    navigationParentSlideId,
    dragActiveRef,
}: UseTimelinePresentationDataParams) {
    const [localSlides, setLocalSlides] = useState<ISlide[]>(() => activePresentation?.slides || []);
    const localSlidesRef = useRef(localSlides);

    useEffect(() => {
        localSlidesRef.current = localSlides;
    }, [localSlides]);

    const dbPresentation = useLiveQuery(
        () => activePresentationId ? db.presentationFiles.get(activePresentationId) : undefined,
        [activePresentationId]
    );

    const rawPresentation = useMemo(
        () => (activePresentation?.id === activePresentationId ? activePresentation : dbPresentation),
        [activePresentation, dbPresentation, activePresentationId]
    );

    // Keep presentation & hymns timelines isolated when switching modes
    const presentation = useMemo(() => {
        if (!rawPresentation) return undefined;
        const isHymnPres = Boolean(rawPresentation.hymnalId || rawPresentation.metadata?.isHymnLibraryItem);
        const isLibraryOnlyHymn = isHymnPres && !rawPresentation.serviceId;
        if (appMode === 'hymns' && !isHymnPres) return undefined;
        if (appMode === 'presentation' && isLibraryOnlyHymn && !navigationParentSlideId) return undefined;
        return rawPresentation;
    }, [rawPresentation, appMode, navigationParentSlideId]);

    const presentationHymnal = useLiveQuery(
        () => (presentation?.hymnalId ? db.hymnals.get(presentation.hymnalId) : undefined),
        [presentation?.hymnalId]
    );

    const isBuiltInHymnReadOnly = Boolean(
        !presentation?.serviceId &&
        (presentation?.hymnalId || presentation?.metadata?.isHymnLibraryItem) &&
        presentationHymnal?.isBuiltIn !== false
    );

    const presentationSlides = presentation?.slides ?? EMPTY_SLIDES;

    useEffect(() => {
        if (!dragActiveRef.current) setLocalSlides(presentationSlides);
    }, [presentationSlides, dragActiveRef]);

    return {
        rawPresentation,
        presentation,
        presentationSlides,
        isBuiltInHymnReadOnly,
        localSlides,
        setLocalSlides,
        localSlidesRef,
    };
}
