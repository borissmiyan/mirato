// @harness-ignore: silent-catch-ui (non-blocking background/best-effort fallback logged to console)
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { Search, Sparkles } from 'lucide-react';
import { useBibleStore } from '@/features/bible-browser/store/bibleStore';
import { useHistoryStore } from '@/core/store/historyStore';
import { db } from '@/core/db';
import { cn } from '@/core/utils/cn';
import { parseSearchQuery, ParsedItem } from '../utils/searchParser';
import { SearchResult, searchVerses as performKeywordSearch } from '../services/globalSearchService';
import { Kbd } from '@/shared/ui';
import { GroupedSearchResults, QuickSearchResults } from './QuickSearchResults';
import { QuickSearchEmptyState } from './QuickSearchEmptyState';

interface QuickSearchModalProps {
    isOpen: boolean;
    onClose: () => void;
}

const QuickSearchModal: React.FC<QuickSearchModalProps> = ({ isOpen, onClose }) => {
    const { t, i18n } = useTranslation();
    const {
        currentBookId,
        setBook,
        setChapter,
        setActiveVerse,
        setSelectedVerses,
        commitToProjector,
        currentTranslationId,
    } = useBibleStore(useShallow(state => ({
        currentBookId: state.currentBookId,
        setBook: state.setBook,
        setChapter: state.setChapter,
        setActiveVerse: state.setActiveVerse,
        setSelectedVerses: state.setSelectedVerses,
        commitToProjector: state.commitToProjector,
        currentTranslationId: state.currentTranslationId,
    })));
    const history = useHistoryStore(state => state.history);

    const [query, setQuery] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [results, setResults] = useState<GroupedSearchResults>({ references: [], topics: [], keywords: [] });

    // Accordion state persisted in localStorage
    const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>(() => {
        try {
            const saved = localStorage.getItem('search_expanded_sections');
            return saved ? JSON.parse(saved) : { references: true, topics: true, keywords: true };
        } catch {
            return { references: true, topics: true, keywords: true };
        }
    });

    useEffect(() => {
        try {
            localStorage.setItem('search_expanded_sections', JSON.stringify(expandedSections));
        } catch { /* ignore storage quota errors */ }
    }, [expandedSections]);

    const toggleSection = useCallback((id: string) => {
        setExpandedSections(prev => ({ ...prev, [id]: !prev[id] }));
    }, []);

    const inputRef = useRef<HTMLInputElement>(null);
    const lang = i18n.language?.substring(0, 2) || 'en';

    useEffect(() => {
        if (isOpen) {
            setQuery('');
            setResults({ references: [], topics: [], keywords: [] });
            setTimeout(() => inputRef.current?.focus(), 100);
        }
    }, [isOpen]);

    const handleSearch = useCallback(async (currentQuery: string) => {
        if (!currentQuery.trim()) {
            setResults({ references: [], topics: [], keywords: [] });
            return;
        }

        setIsLoading(true);
        try {
            const parsed = parseSearchQuery(currentQuery, lang);

            const references: ParsedItem[] = [];
            const topics: ParsedItem[] = [];
            let keywords: SearchResult[] = [];

            for (const item of parsed.items) {
                if (item.type === 'reference') {
                    references.push(item);
                } else if (item.type === 'topic') {
                    topics.push(item);
                }
            }

            const keywordItems = parsed.items.filter(i => i.type === 'keyword');
            if (keywordItems.length > 0) {
                const keywordQuery = keywordItems.map(i => i.query).join(' ');
                keywords = await performKeywordSearch(keywordQuery, currentTranslationId);
            }

            setResults({ references, topics, keywords });
        } catch (err) {
            console.error('[QuickSearchModal] Search failed:', err);
        } finally {
            setIsLoading(false);
        }
    }, [lang, currentTranslationId]);

    useEffect(() => {
        const timer = setTimeout(() => {
            handleSearch(query);
        }, 300);
        return () => clearTimeout(timer);
    }, [query, handleSearch]);

    const handleSelectReference = async (ref: ParsedItem) => {
        const bookId = ref.bookId || currentBookId;
        const chapter = ref.chapter || 1;

        if (ref.verse && !ref.verseEnd) {
            const verse = await db.verses
                .where('[translationId+bookId+chapter]')
                .equals([currentTranslationId, bookId, chapter])
                .and(v => v.verseNumber === ref.verse)
                .first();

            if (verse) {
                setActiveVerse(verse);
            } else {
                setBook(bookId);
                setChapter(chapter);
            }
        } else if (ref.verse && ref.verseEnd) {
            const verses = await db.verses
                .where('[translationId+bookId+chapter]')
                .equals([currentTranslationId, bookId, chapter])
                .and(v => v.verseNumber >= ref.verse! && v.verseNumber <= ref.verseEnd!)
                .toArray();

            if (verses.length > 0) {
                setSelectedVerses(verses);
                commitToProjector();
            } else {
                setBook(bookId);
                setChapter(chapter);
            }
        } else {
            setBook(bookId);
            setChapter(chapter);
        }
        onClose();
    };

    const handleSelectTopic = (topic: ParsedItem) => {
        if (topic.refs && topic.refs.length > 0) {
            setQuery(topic.refs[0]);
        }
    };

    const handleSelectKeyword = (res: SearchResult) => {
        setActiveVerse(res.verse);
        onClose();
    };

    const handleUndoCorrection = useCallback(() => {
        setQuery(q => q + ' ');
    }, []);

    if (!isOpen) return null;

    const hasAnyResults = results.references.length > 0 || results.topics.length > 0 || results.keywords.length > 0;
    const isCorrectedResult = results.references.some(r => r.isCorrected);

    return (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4 pointer-events-none">
            <div
                className="fixed inset-0 bg-stone-950/75 backdrop-blur-xl apple-backdrop pointer-events-auto"
                onClick={onClose}
            />

            <div className="w-full max-w-2xl bg-stone-900/90 border border-white/10 rounded-2xl shadow-[0_0_50px_-12px_rgba(0,0,0,0.5)] overflow-hidden relative apple-modal pointer-events-auto flex flex-col max-h-[80dvh] ring-1 ring-white/5">
                <div className="p-5 flex items-center gap-4 border-b border-white/5 bg-stone-900/50">
                    <div className={cn(
                        'w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-200 shrink-0',
                        isLoading ? 'bg-accent/20 text-accent animate-pulse' : 'bg-stone-800 text-stone-400'
                    )}>
                        <Search className="w-5 h-5" />
                    </div>
                    <input
                        ref={inputRef}
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Escape') onClose();
                            if (e.key === 'Enter' && results.references.length > 0) handleSelectReference(results.references[0]);
                        }}
                        placeholder={t('search.placeholder', 'Search Bible, topics or phrases...')}
                        className="flex-1 bg-transparent border-none text-white focus:outline-none placeholder:text-stone-600 text-lg font-medium min-w-0"
                    />
                </div>

                {isCorrectedResult && (
                    <div className="px-5 py-2.5 bg-accent/10 border-b border-accent/20 flex items-center justify-between">
                        <div className="flex items-center gap-2 text-xs text-accent/90 font-medium">
                            <Sparkles className="w-3.5 h-3.5 shrink-0" />
                            <span>{t('search.auto_corrected', 'Auto-resolved reference:')}</span>
                            <span className="text-accent underline font-bold">
                                {results.references.find(r => r.isCorrected)?.bookName}
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={handleUndoCorrection}
                            className="text-[10px] text-stone-400 hover:text-white uppercase tracking-wider font-bold cursor-pointer transition-colors"
                        >
                            {t('search.undo', 'Original query')}
                        </button>
                    </div>
                )}

                <div className="flex-1 overflow-y-auto custom-scrollbar p-3 space-y-2 min-h-0">
                    {hasAnyResults ? (
                        <QuickSearchResults
                            results={results}
                            expandedSections={expandedSections}
                            currentBookId={currentBookId}
                            lang={lang}
                            onToggleSection={toggleSection}
                            onSelectReference={handleSelectReference}
                            onSelectTopic={handleSelectTopic}
                            onSelectKeyword={handleSelectKeyword}
                        />
                    ) : query ? (
                        <div className="py-20 text-center space-y-4">
                            <div className="inline-flex p-4 bg-stone-800 rounded-full animate-pulse">
                                <Search className="w-8 h-8 text-stone-600" />
                            </div>
                            <p className="text-stone-500 italic text-sm">
                                {isLoading ? t('search.searching', 'Searching...') : t('search.no_results', 'No matches found in this translation')}
                            </p>
                        </div>
                    ) : (
                        <QuickSearchEmptyState
                            history={history}
                            lang={lang}
                            onSelectHistoryVerse={(verse) => {
                                setActiveVerse(verse);
                                onClose();
                            }}
                        />
                    )}
                </div>

                <div className="p-3 bg-stone-950 border-t border-white/5 flex items-center justify-between">
                    <div className="flex gap-2">
                        <Kbd size="xs" className="flex items-center gap-1.5 px-2.5 py-1">
                            ESC <span className="text-stone-600 font-normal">to</span> {t('search.close', 'Close')}
                        </Kbd>
                        <Kbd size="xs" className="flex items-center gap-1.5 px-2.5 py-1">
                            ENTER <span className="text-stone-600 font-normal">to</span> {t('search.navigate', 'Navigate')}
                        </Kbd>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-stone-500 font-medium">
                        <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
                        {currentTranslationId} {t('search.active', 'Active')}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default QuickSearchModal;
