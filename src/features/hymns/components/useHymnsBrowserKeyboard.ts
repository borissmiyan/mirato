import { useEffect } from 'react';
import { getDefaultStore } from 'jotai';
import { liveBroadcastModeAtom } from '@/core/store/liveSyncAtoms';
import { ISlide } from '@/core/types/presentation';
import { HymnRowData } from './HymnListItem';

interface UseHymnsBrowserKeyboardProps {
    filteredHymns: HymnRowData[];
    activeHymnId: string | null;
    verses: ISlide[];
    selectedVerseId: string | null;
    setActiveHymnId: (id: string | null) => void;
    setSelectedVerseId: (id: string | null) => void;
    handleLiveVerse: (slideId: string) => void;
    handlePreviewVerse: (slideId: string) => void;
}

export function useHymnsBrowserKeyboard({
    filteredHymns,
    activeHymnId,
    verses,
    selectedVerseId,
    setActiveHymnId,
    setSelectedVerseId,
    handleLiveVerse,
    handlePreviewVerse,
}: UseHymnsBrowserKeyboardProps): void {
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            const active = document.activeElement;
            const isTyping = active && (
                active.tagName === 'INPUT' ||
                active.tagName === 'TEXTAREA' ||
                active.getAttribute('contenteditable') === 'true'
            );
            if (isTyping) return;

            // When desynced (Presentation or Scripture is live), Cmd/Ctrl+Arrows belong to global background live navigation
            const currentLiveMode = getDefaultStore().get(liveBroadcastModeAtom);
            const isDesynced = currentLiveMode !== null && currentLiveMode !== 'hymns';
            if (isDesynced && (e.metaKey || e.ctrlKey) && e.key.startsWith('Arrow')) {
                return;
            }

            const isShiftOrCmd = e.shiftKey || e.metaKey || (e.ctrlKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown'));
            const isCtrlOnly = e.ctrlKey && !e.metaKey && !e.shiftKey;

            if (isShiftOrCmd && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
                e.preventDefault();
                if (filteredHymns.length === 0) return;
                const currentIdx = filteredHymns.findIndex(h => h.id === activeHymnId);
                const nextIdx = e.key === 'ArrowDown'
                    ? (currentIdx < filteredHymns.length - 1 ? currentIdx + 1 : 0)
                    : (currentIdx > 0 ? currentIdx - 1 : filteredHymns.length - 1);
                const nextHymn = filteredHymns[nextIdx];
                if (nextHymn) {
                    setActiveHymnId(nextHymn.id);
                    setSelectedVerseId(null);
                }
                return;
            }

            if (verses.length > 0 && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
                e.preventDefault();
                const currentVerseIdx = verses.findIndex(v => v.id === selectedVerseId);
                const nextIdx = (e.key === 'ArrowDown' || e.key === 'ArrowRight')
                    ? (currentVerseIdx < verses.length - 1 ? currentVerseIdx + 1 : 0)
                    : (currentVerseIdx > 0 ? currentVerseIdx - 1 : verses.length - 1);
                const nextVerse = verses[nextIdx];
                if (nextVerse) {
                    setSelectedVerseId(nextVerse.id);
                    if (isCtrlOnly) handlePreviewVerse(nextVerse.id);
                }
                return;
            }

            if (e.key === 'Enter' && selectedVerseId) {
                e.preventDefault();
                handleLiveVerse(selectedVerseId);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [filteredHymns, activeHymnId, verses, selectedVerseId, setActiveHymnId, setSelectedVerseId, handleLiveVerse, handlePreviewVerse]);
}
