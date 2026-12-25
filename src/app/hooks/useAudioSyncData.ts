import { useLiveQuery } from 'dexie-react-hooks';
import { AudioSyncData, resolveAudioSyncData } from './audioSyncHelpers';

export type { AudioSyncData };

/**
 * Hook to resolve Dexie audio scopes, presentations, and nested slide hierarchies.
 */
export function useAudioSyncData(
    activePresentationId: string | null,
    rootPresentationId: string | null,
    navigationParentSlideId: string | null,
    navigationParentPresentationId: string | null,
    liveSlideId: string | null
): AudioSyncData | undefined {
    return useLiveQuery(
        () => resolveAudioSyncData(
            activePresentationId,
            rootPresentationId,
            navigationParentSlideId,
            navigationParentPresentationId,
            liveSlideId
        ),
        [activePresentationId, rootPresentationId, navigationParentSlideId, navigationParentPresentationId, liveSlideId]
    );
}
