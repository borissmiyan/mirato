import React from 'react';
import { useTranslation } from 'react-i18next';
import { Clock, Sparkles } from 'lucide-react';
import { getBookName } from '@/core/data/bookData';
import { Verse } from '@/core/types';

interface QuickSearchEmptyStateProps {
    history: Verse[];
    lang: string;
    onSelectHistoryVerse: (verse: Verse) => void;
}

export const QuickSearchEmptyState: React.FC<QuickSearchEmptyStateProps> = ({
    history,
    lang,
    onSelectHistoryVerse,
}) => {
    const { t } = useTranslation();

    return (
        <div className="p-4 space-y-6">
            <div className="space-y-3">
                <div className="flex items-center gap-2 text-[10px] font-bold text-stone-500 uppercase tracking-[0.2em] px-2">
                    <Clock className="w-3.5 h-3.5" /> {t('search.recent', 'Recent Activity')}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {history.slice(0, 6).map((verse, i) => (
                        <button
                            key={i}
                            type="button"
                            onClick={() => onSelectHistoryVerse(verse)}
                            className="flex flex-col gap-1 p-3 rounded-xl bg-stone-800/30 border border-white/5 hover:border-accent/30 hover:bg-accent/5 active:scale-[0.98] transition-all text-left group cursor-pointer will-change-transform"
                        >
                            <h4 className="text-xs font-bold text-stone-300 group-hover:text-accent transition-colors">
                                {getBookName(verse.bookId, lang)} {verse.chapter}:{verse.verseNumber}
                            </h4>
                            <p className="text-[10px] text-stone-500 truncate">{verse.text}</p>
                        </button>
                    ))}
                </div>
            </div>

            <div className="p-5 bg-linear-to-br from-accent/5 to-transparent rounded-2xl border border-white/5 space-y-2">
                <h5 className="text-xs font-bold text-stone-300 flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-accent" />
                    {t('search.smart_tips.title', 'Smart Bible Intelligence')}
                </h5>
                <ul className="text-[10px] text-stone-500 space-y-2 leading-relaxed">
                    <li>• <strong className="text-stone-400">Wise Parsing:</strong> {t('search.tips.shorthand', 'Type "J316" for John 3:16 or "1 J 3 1"')}</li>
                    <li>• <strong className="text-stone-400">Ranges:</strong> {t('search.tips.ranges', 'Type "Rom 8:28-39" to select a whole passage')}</li>
                    <li>• <strong className="text-stone-400">Batching:</strong> {t('search.tips.batch', 'Use commas: "Ps 23, Ps 91" to find multi-results')}</li>
                    <li>• <strong className="text-stone-400">Discovery:</strong> {t('search.tips.discovery', 'Finding words in other translations works automatically!')}</li>
                </ul>
            </div>
        </div>
    );
};
