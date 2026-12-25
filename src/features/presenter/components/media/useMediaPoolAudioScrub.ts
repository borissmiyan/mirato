import React, { useState, useRef, useEffect, useCallback } from 'react';
import { IMediaItem } from '@/core/types';
import { getLocalResourceUrl } from '@/core/hooks/useMediaUrl';
import { mediaCache } from '@/core/utils/mediaCache';

/**
 * Manages audio preview scrubbing playback inside MediaPoolPanel.
 * Automatically stops playback when switching bins or unmounting.
 */
export function useMediaPoolAudioScrub(activeBinId: string | null) {
    const [playingItemId, setPlayingItemId] = useState<string | null>(null);
    const scrubAudioRef = useRef<HTMLAudioElement | null>(null);

    useEffect(() => {
        setPlayingItemId(null);
        scrubAudioRef.current?.pause();
    }, [activeBinId]);

    useEffect(() => {
        const audioEl = scrubAudioRef.current;
        return () => {
            audioEl?.pause();
        };
    }, []);

    const togglePlayback = useCallback(async (e: React.MouseEvent, item: IMediaItem) => {
        e.stopPropagation();
        if (item.type !== 'audio') return;

        if (playingItemId === item.id) {
            setPlayingItemId(null);
            scrubAudioRef.current?.pause();
            return;
        }

        if (playingItemId) {
            scrubAudioRef.current?.pause();
        }

        setPlayingItemId(item.id);
        const isDiskPath = Boolean(
            item.path && (item.path.startsWith('/') || item.path.includes(':\\') || item.path.startsWith('local-resource:'))
        );
        const url = isDiskPath
            ? getLocalResourceUrl(item.path)
            : await mediaCache.getBackgroundUrl(item.id);

        if (url && scrubAudioRef.current) {
            if (scrubAudioRef.current.src !== url) {
                scrubAudioRef.current.src = url;
                scrubAudioRef.current.load();
            }
            scrubAudioRef.current.play().catch(() => {});
        }
    }, [playingItemId]);

    const handlePlaybackEnded = useCallback((_itemId?: string) => {
        setPlayingItemId(null);
    }, []);

    return {
        playingItemId,
        scrubAudioRef,
        togglePlayback,
        handlePlaybackEnded,
    };
}
