import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useAtom, useSetAtom } from 'jotai';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { Search } from 'lucide-react';
import {
  showCanvasQuickActionsAtom,
  canvasToolAtom,
  showCanvasRulersAtom,
  canvasGridAtom,
  canvasZoomAtom,
  selectedCanvasItemIdsAtom,
} from '@/core/store/uiAtoms';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { ICanvasSlide } from '@/core/types';
import { filterQuickActions, IQuickActionCommand } from './quickActionsData';
import { buildQuickActionCommands } from './quickActionsRegistry';
import { cn } from '@/core/utils/cn';

export const CanvasQuickActionsModal: React.FC = () => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useAtom(showCanvasQuickActionsAtom);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const setCanvasTool = useSetAtom(canvasToolAtom);
  const [showRulers, setShowRulers] = useAtom(showCanvasRulersAtom);
  const [showGrid, setShowGrid] = useAtom(canvasGridAtom);
  const setZoom = useSetAtom(canvasZoomAtom);
  const [selectedIds, setSelectedIds] = useAtom(selectedCanvasItemIdsAtom);

  const {
    previewSlideId,
    selectedPresentation,
    activePresentation,
    addCanvasItem,
    updateCanvasItems,
    updateCanvasItemsOrder,
    takeSnapshot,
  } = usePresentationStore(
    useShallow((s) => ({
      previewSlideId: s.previewSlideId,
      selectedPresentation: s.selectedPresentation,
      activePresentation: s.activePresentation,
      addCanvasItem: s.addCanvasItem,
      updateCanvasItems: s.updateCanvasItems,
      updateCanvasItemsOrder: s.updateCanvasItemsOrder,
      takeSnapshot: s.takeSnapshot,
    }))
  );

  const pres = selectedPresentation || activePresentation;
  const slide = pres?.slides?.find((s) => s.id === previewSlideId) as ICanvasSlide | undefined;
  const canvasItems = useMemo(() => slide?.content?.canvasItems || [], [slide?.content?.canvasItems]);
  const selectedItems = useMemo(() => canvasItems.filter((i) => selectedIds.includes(i.id)), [canvasItems, selectedIds]);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      const timer = setTimeout(() => inputRef.current?.focus(), 50);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  const executeAndClose = useCallback(async (action: () => void | Promise<void>) => {
    setIsOpen(false);
    await action();
  }, [setIsOpen]);

  const commands: IQuickActionCommand[] = useMemo(() => buildQuickActionCommands({
    t,
    previewSlideId,
    canvasItems,
    selectedIds,
    selectedItems,
    showRulers,
    showGrid,
    setCanvasTool,
    setSelectedIds,
    setShowRulers,
    setShowGrid,
    setZoom,
    addCanvasItem,
    updateCanvasItems,
    updateCanvasItemsOrder,
    takeSnapshot,
  }), [
    t, previewSlideId, canvasItems, selectedIds, selectedItems, showRulers, showGrid,
    setCanvasTool, setSelectedIds, setShowRulers, setShowGrid, setZoom,
    addCanvasItem, updateCanvasItems, updateCanvasItemsOrder, takeSnapshot,
  ]);

  const filteredCommands = useMemo(() => filterQuickActions(commands, query), [commands, query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((idx) => (idx + 1) % Math.max(1, filteredCommands.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((idx) => (idx - 1 + filteredCommands.length) % Math.max(1, filteredCommands.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const cmd = filteredCommands[selectedIndex];
      if (cmd) executeAndClose(cmd.action);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-24 bg-black/60 backdrop-blur-xs animate-in fade-in duration-100"
      onClick={() => setIsOpen(false)}
    >
      <div
        className="w-full max-w-xl mx-4 rounded-2xl bg-stone-900 border border-white/10 shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-white/10 bg-white/5">
          <Search className="w-4 h-4 text-stone-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder={t('quick_actions_placeholder', 'Поиск действия, инструмента или команды…')}
            className="flex-1 min-w-0 bg-transparent text-sm text-stone-100 placeholder:text-stone-500 outline-none"
          />
          <kbd className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-white/10 text-stone-400 border border-white/10">
            Esc
          </kbd>
        </div>

        <div ref={listRef} className="max-h-80 overflow-y-auto p-2 space-y-1">
          {filteredCommands.length === 0 ? (
            <div className="py-8 text-center text-xs text-stone-500">
              {t('no_commands_found', 'Команды не найдены')}
            </div>
          ) : (
            filteredCommands.map((cmd, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <div
                  key={cmd.id}
                  onClick={() => executeAndClose(cmd.action)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={cn(
                    "flex items-center justify-between px-3 py-2 rounded-xl text-xs cursor-pointer transition-colors select-none",
                    isSelected ? "bg-accent text-accent-foreground shadow-xs" : "text-stone-300 hover:bg-white/5"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className={cn(
                      "text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded border",
                      isSelected ? "bg-black/20 border-black/10 text-accent-foreground" : "bg-white/5 border-white/5 text-stone-500"
                    )}>
                      {cmd.category}
                    </span>
                    <span className="font-medium truncate">{cmd.title}</span>
                  </div>
                  {cmd.shortcut && (
                    <kbd className={cn(
                      "px-1.5 py-0.5 text-[10px] font-mono rounded border shrink-0",
                      isSelected ? "bg-black/20 border-black/10 text-accent-foreground" : "bg-white/5 border-white/5 text-stone-400"
                    )}>
                      {cmd.shortcut}
                    </kbd>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
