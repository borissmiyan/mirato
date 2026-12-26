import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { getDefaultStore } from 'jotai';
import { Verse } from '@/core/types';
import { db } from '@/core/db';
import { useHistoryStore } from '@/core/store/historyStore';
import { liveBroadcastModeAtom } from '@/core/store/uiAtoms';
import { LiveSyncService } from '@/core/services/liveSyncService';
import { BibleService } from '@/core/services/bibleService';
import { audioService } from '@/features/presenter/services/AudioService';

interface BibleStoreState {
  currentTranslationId: string;
  currentBookId: string;
  currentChapter: number;

  // What's shown on preview (updates on every click)
  activeVerse: Verse | null;

  // What's currently on the projector
  liveVerse: Verse | null;

  // true = projector is currently showing a single verse (not multiverse, not blank)
  // When true, single-verse clicks also go to projector immediately
  projectorIsLive: boolean;

  // true = projector is showing committed multiverse
  isMultiVerseMode: boolean;

  secondTranslationId: string | null;

  // Highlighted verses (for multi-selection UI)
  selectedVerses: Verse[];
  lastClickedVerseId: number | null;

  // Actions
  setTranslation: (translationId: string) => void;
  setSecondTranslation: (translationId: string | null) => void;
  setBook: (bookId: string) => void;
  setChapter: (chapter: number) => void;

  // Called on single-verse click:
  // - Always updates preview
  // - Also updates projector if projectorIsLive && !isMultiVerseMode
  clickVerse: (verse: Verse) => void;

  // Called on Enter: commits current state to projector
  commitToProjector: () => void;

  // Direct commit (used by history panel, external callers)
  setActiveVerse: (verse: Verse, emitIpc?: boolean) => void;

  navigateNext: (detached?: boolean, preferLiveAnchor?: boolean) => Promise<void>;
  navigatePrev: (detached?: boolean, preferLiveAnchor?: boolean) => Promise<void>;
  updateVerseText: (verse: Verse, newText: string) => Promise<void>;

  // Multi-selection actions
  setSelectedVerses: (verses: Verse[]) => void;
  toggleVerseSelection: (verse: Verse) => void;
  selectVerseRange: (from: Verse, to: Verse, allVerses: Verse[]) => void;
  exitMultiVerseMode: () => void;
  setLastClickedVerseId: (id: number | null) => void;
}

let navRequestSeq = 0;

export const useBibleStore = create<BibleStoreState>()(
  persist(
    (set, get) => ({
      currentTranslationId: 'KJV',
      currentBookId: 'GEN',
      currentChapter: 1,
      activeVerse: null,
      liveVerse: null,
      projectorIsLive: false,
      isMultiVerseMode: false,
      secondTranslationId: null,
      selectedVerses: [],
      lastClickedVerseId: null,

      setTranslation: (translationId) => set({ currentTranslationId: translationId }),
      setSecondTranslation: (translationId) => set({ secondTranslationId: translationId }),

      setBook: (bookId) => {
        ++navRequestSeq;
        set({
          currentBookId: bookId,
          currentChapter: 1,
          selectedVerses: [],
          isMultiVerseMode: false,
          lastClickedVerseId: null,
        });
      },

      setChapter: (chapter) => {
        ++navRequestSeq;
        set({
          currentChapter: chapter,
          selectedVerses: [],
          isMultiVerseMode: false,
          lastClickedVerseId: null,
        });
      },

      // Single-verse click
      clickVerse: (verse: Verse) => {
        ++navRequestSeq;
        const { projectorIsLive, isMultiVerseMode, secondTranslationId } = get();
        const liveMode = getDefaultStore().get(liveBroadcastModeAtom);

        // Always update preview and record in verse history
        set({ activeVerse: verse, selectedVerses: [verse], lastClickedVerseId: verse.id ?? null });
        useHistoryStore.getState().addToHistory(verse);

        // Update projector immediately ONLY if scripture is already the active live broadcast mode
        if (projectorIsLive && !isMultiVerseMode && liveMode !== 'presentation' && liveMode !== 'hymns') {
          set({ liveVerse: verse });
          LiveSyncService.showVerse(verse, secondTranslationId);
        }
      },

      // Enter key — commits to projector regardless of current state (overrides presentation/hymns live mode)
      commitToProjector: () => {
        const { selectedVerses, activeVerse, secondTranslationId } = get();
        const prevLiveMode = getDefaultStore().get(liveBroadcastModeAtom);

        if (prevLiveMode === 'presentation' || prevLiveMode === 'hymns') {
          // Smoothly fade out any playing hymn/presentation audio and clear stale presentation LIVE badge
          audioService.stopAll(1.0);
          void import('@/features/presenter/store/presentationStore').then((m) => {
            m.usePresentationStore.getState().setLiveSlide(null);
          });
        }

        if (selectedVerses.length >= 2) {
          const lastSelected = selectedVerses[selectedVerses.length - 1];
          set({ isMultiVerseMode: true, projectorIsLive: false, liveVerse: lastSelected });
          LiveSyncService.showMultiVerses(selectedVerses, secondTranslationId);
        } else if (activeVerse) {
          set({ isMultiVerseMode: false, projectorIsLive: true, liveVerse: activeVerse });
          LiveSyncService.showVerse(activeVerse, secondTranslationId);
        }
      },

      // Direct select — history panel, verse previews, external callers.
      // Respects Variant B: never overrides an active presentation/hymns broadcast or closed projector without explicit Enter.
      setActiveVerse: (verse: Verse, emitIpc = true) => {
        ++navRequestSeq;
        const liveMode = getDefaultStore().get(liveBroadcastModeAtom);
        const shouldEmitLive = emitIpc && get().projectorIsLive && liveMode !== 'presentation' && liveMode !== 'hymns';

        set({
          currentBookId: verse.bookId,
          currentChapter: verse.chapter,
          ...(verse.translationId ? { currentTranslationId: verse.translationId } : {}),
          activeVerse: verse,
          liveVerse: shouldEmitLive ? verse : get().liveVerse,
          isMultiVerseMode: false,
          selectedVerses: [verse],
          lastClickedVerseId: verse.id ?? null,
          projectorIsLive: shouldEmitLive ? true : get().projectorIsLive,
        });
        useHistoryStore.getState().addToHistory(verse);
        if (shouldEmitLive) {
          LiveSyncService.showVerse(verse, get().secondTranslationId);
        }
      },

      navigateNext: async (detached = false, preferLiveAnchor = false) => {
        const reqId = ++navRequestSeq;
        const { activeVerse, liveVerse, secondTranslationId } = get();
        // Remote uses liveVerse anchor, PC uses activeVerse anchor
        const anchor = (preferLiveAnchor && liveVerse) ? liveVerse : activeVerse;
        if (!anchor) return;

        const nextVerse = await BibleService.getNextVerse(anchor);
        if (reqId !== navRequestSeq) return;

        if (nextVerse) {
          if (preferLiveAnchor) {
            set({ liveVerse: nextVerse, isMultiVerseMode: false, projectorIsLive: true });
            LiveSyncService.showVerse(nextVerse, secondTranslationId);
            // If they were synced, update preview & left navigation too
            if (!detached && activeVerse?.id === liveVerse?.id) {
              set({
                activeVerse: nextVerse,
                selectedVerses: [nextVerse],
                currentBookId: nextVerse.bookId,
                currentChapter: nextVerse.chapter,
                lastClickedVerseId: nextVerse.id ?? null,
              });
            }
          } else {
            set({
              activeVerse: nextVerse,
              isMultiVerseMode: false,
              selectedVerses: [nextVerse],
              currentBookId: nextVerse.bookId,
              currentChapter: nextVerse.chapter,
              lastClickedVerseId: nextVerse.id ?? null,
            });
            if (!detached) {
              set({ projectorIsLive: true, liveVerse: nextVerse });
              LiveSyncService.showVerse(nextVerse, secondTranslationId);
            }
          }
        }
      },

      navigatePrev: async (detached = false, preferLiveAnchor = false) => {
        const reqId = ++navRequestSeq;
        const { activeVerse, liveVerse, secondTranslationId } = get();
        // Remote uses liveVerse anchor, PC uses activeVerse anchor
        const anchor = (preferLiveAnchor && liveVerse) ? liveVerse : activeVerse;
        if (!anchor) return;

        const prevVerse = await BibleService.getPrevVerse(anchor);
        if (reqId !== navRequestSeq) return;

        if (prevVerse) {
          if (preferLiveAnchor) {
            set({ liveVerse: prevVerse, isMultiVerseMode: false, projectorIsLive: true });
            LiveSyncService.showVerse(prevVerse, secondTranslationId);
            // If they were synced, update preview & left navigation too
            if (!detached && activeVerse?.id === liveVerse?.id) {
              set({
                activeVerse: prevVerse,
                selectedVerses: [prevVerse],
                currentBookId: prevVerse.bookId,
                currentChapter: prevVerse.chapter,
                lastClickedVerseId: prevVerse.id ?? null,
              });
            }
          } else {
            set({
              activeVerse: prevVerse,
              isMultiVerseMode: false,
              selectedVerses: [prevVerse],
              currentBookId: prevVerse.bookId,
              currentChapter: prevVerse.chapter,
              lastClickedVerseId: prevVerse.id ?? null,
            });
            if (!detached) {
              set({ projectorIsLive: true, liveVerse: prevVerse });
              LiveSyncService.showVerse(prevVerse, secondTranslationId);
            }
          }
        }
      },

      updateVerseText: async (verse, newText) => {
        if (verse.id) {
          await BibleService.updateVerseText(verse.id, newText);
          const { activeVerse } = get();
          if (activeVerse && activeVerse.id === verse.id) {
            set({ activeVerse: { ...activeVerse, text: newText } });
          }
        }
      },

      setSelectedVerses: (verses) => {
        const sorted = [...verses].sort((a, b) => a.verseNumber - b.verseNumber);
        set({
          selectedVerses: sorted,
          ...(sorted.length === 1 ? { activeVerse: sorted[0] } : {})
        });
      },

      toggleVerseSelection: (verse) => {
        const { selectedVerses } = get();
        const isSelected = selectedVerses.some(v => v.id === verse.id);
        const newSelected = isSelected
          ? selectedVerses.filter(v => v.id !== verse.id)
          : [...selectedVerses, verse].sort((a, b) => a.verseNumber - b.verseNumber);
        set({
          selectedVerses: newSelected,
          ...(newSelected.length === 1 ? { activeVerse: newSelected[0] } : {})
        });
      },

      selectVerseRange: (from, to, allVerses) => {
        const start = Math.min(from.verseNumber, to.verseNumber);
        const end = Math.max(from.verseNumber, to.verseNumber);
        const range = allVerses
          .filter(v => v.verseNumber >= start && v.verseNumber <= end)
          .sort((a, b) => a.verseNumber - b.verseNumber);
        set({
          selectedVerses: range,
          ...(range.length === 1 ? { activeVerse: range[0] } : {})
        });
      },

      exitMultiVerseMode: () => {
        const { activeVerse, secondTranslationId } = get();
        set({
          isMultiVerseMode: false,
          projectorIsLive: !!activeVerse,
          selectedVerses: activeVerse ? [activeVerse] : [],
          lastClickedVerseId: null,
        });
        if (activeVerse) {
          LiveSyncService.showVerse(activeVerse, secondTranslationId);
        }
      },

      setLastClickedVerseId: (id) => set({ lastClickedVerseId: id }),
    }),
    {
      name: 'bible-navigation',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        currentTranslationId: state.currentTranslationId,
        currentBookId: state.currentBookId,
        currentChapter: state.currentChapter,
        secondTranslationId: state.secondTranslationId,
      }),
    }
  )
);
