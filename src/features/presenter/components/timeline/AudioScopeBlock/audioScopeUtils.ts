import { IAudioScope, IMediaItem } from '@/core/types';

/**
 * Identifies technical IDs (SHA-256, UUID, MD5, imported_*) that need replacement with human-readable names.
 */
export const isTechnicalId = (val: string): boolean => {
    if (!val) return false;
    const clean = val.trim().replace(/\.(mp3|wav|ogg|m4a|aac|flac|bin|mp4|webm)$/i, '');
    return /^[a-fA-F0-9]{64}$/.test(clean) ||
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clean) ||
        /^[0-9a-f]{32}$/i.test(clean) ||
        clean.startsWith('imported_');
};

/**
 * Computes metadata repair updates for an audio scope based on its resolved media item.
 */
export const computeAudioScopeRepairUpdates = (
    scope: Pick<IAudioScope, 'fileName' | 'fileId'>,
    mediaItem: Pick<IMediaItem, 'id' | 'name' | 'path'>
): Partial<IAudioScope> => {
    const updates: Partial<IAudioScope> = {};

    if (mediaItem.name && (!scope.fileName || isTechnicalId(scope.fileName))) {
        if (!isTechnicalId(mediaItem.name)) {
            updates.fileName = mediaItem.name;
        } else if (mediaItem.path) {
            const extracted = mediaItem.path.split(/[/\\]/).pop();
            if (extracted && !isTechnicalId(extracted)) {
                updates.fileName = extracted;
            }
        }
    }

    if (mediaItem.id !== scope.fileId) {
        updates.fileId = mediaItem.id;
    }

    return updates;
};
