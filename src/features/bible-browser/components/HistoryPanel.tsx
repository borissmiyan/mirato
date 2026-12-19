// @harness-ignore: touch-target (desktop-only compact toolbar/panel control)
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useHistoryStore } from '@/core/store/historyStore';
import { useBibleStore } from '@/features/bible-browser/store/bibleStore';
import { Clock, History as HistoryIcon, Trash2, X } from 'lucide-react';
import { getBookName } from '@/core/data/bookData';
import { useShallow } from 'zustand/react/shallow';

const HistoryPanel: React.FC = React.memo(() => {
    const { t, i18n } = useTranslation();
    const { history, removeFromHistory, clearHistory } = useHistoryStore(useShallow(s => ({
        history: s.history,
        removeFromHistory: s.removeFromHistory,
        clearHistory: s.clearHistory
    })));
    const { setActiveVerse } = useBibleStore(useShallow(s => ({
        setActiveVerse: s.setActiveVerse
    })));
    const lang = i18n.language?.substring(0, 2) || 'en';

    if (history.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center h-full text-stone-600 p-8 text-center italic">
                <Clock className="w-8 h-8 mb-2 opacity-20" />
                <p className="text-sm">{t('no_history', 'No history yet')}</p>
            </div>
        );
    }

    return (
        <div className="flex flex-col h-full bg-stone-900 border-l border-stone-800">
            <div className="p-3 border-b border-stone-800 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                    <HistoryIcon className="w-4 h-4 text-amber-500" />
                    <h2 className="font-semibold text-stone-200 tracking-wide uppercase text-xs">
                        {t('history')}
                    </h2>
                </div>
                <button
                    onClick={clearHistory}
                    className="p-1.5 hover:bg-red-500/10 hover:text-red-400 text-stone-500 rounded-xl transition-all cursor-pointer apple-press"
                    title={t('clear_history', 'Clear History')}
                    aria-label={t('clear_history', 'Clear History')}
                >
                    <Trash2 className="w-4 h-4" />
                </button>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-1 min-h-0">
                {history.map((verse, index) => (
                    <div
                        key={`${verse.id}-${index}`}
                        role="button"
                        tabIndex={0}
                        onClick={() => setActiveVerse(verse)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setActiveVerse(verse);
                            }
                        }}
                        className="relative w-full text-left p-2.5 rounded-xl bg-stone-950/40 border border-white/5 hover:border-amber-500/30 hover:bg-stone-800/60 transition-all group cursor-pointer apple-press"
                    >
                        <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-[10px] font-bold text-amber-500 uppercase tracking-widest truncate">
                                {getBookName(verse.bookId, lang)} {verse.chapter}:{verse.verseNumber}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                                <span className="text-[10px] text-stone-600 font-mono">
                                    {verse.translationId}
                                </span>
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        removeFromHistory(index);
                                    }}
                                    title={t('delete', 'Удалить')}
                                    aria-label={t('delete', 'Удалить')}
                                    className="p-0.5 rounded-md text-stone-500 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-red-500/15 hover:text-red-400 transition-all cursor-pointer"
                                >
                                    <X className="w-3 h-3" />
                                </button>
                            </div>
                        </div>
                        <p className="text-xs text-stone-400 line-clamp-2 group-hover:text-stone-200 transition-colors">
                            {verse.text}
                        </p>
                    </div>
                ))}
            </div>
        </div>
    );
});

HistoryPanel.displayName = 'HistoryPanel';

export default HistoryPanel;
