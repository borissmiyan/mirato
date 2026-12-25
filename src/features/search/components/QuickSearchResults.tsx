import React from 'react';
import { useTranslation } from 'react-i18next';
import { CornerDownLeft, BookOpen, ChevronDown, ChevronRight, Hash, Sparkles, Wand2, ArrowRight } from 'lucide-react';
import { getBookName } from '@/core/data/bookData';
import { sanitizeHtml } from '@/core/utils/sanitizeHtml';
import { ParsedItem } from '../utils/searchParser';
import { SearchResult } from '../services/globalSearchService';
import { Badge } from '@/shared/ui';

export interface GroupedSearchResults {
    references: ParsedItem[];
    topics: ParsedItem[];
    keywords: SearchResult[];
}

interface SearchSectionProps {
    id: string;
    title: string;
    icon: React.ReactNode;
    isExpanded: boolean;
    onToggle: () => void;
    children: React.ReactNode;
}

const SearchSection: React.FC<SearchSectionProps> = ({ title, icon, isExpanded, onToggle, children }) => (
    <div className="space-y-1">
        <button
            type="button"
            onClick={onToggle}
            className="w-full flex items-center justify-between px-3 py-2 text-stone-500 hover:text-stone-300 transition-colors cursor-pointer select-none"
        >
            <div className="flex items-center gap-2">
                {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em]">
                    {icon} {title}
                </div>
            </div>
        </button>
        {isExpanded && (
            <div className="space-y-1 overflow-hidden animate-in slide-in-from-top-2 duration-200">
                {children}
            </div>
        )}
    </div>
);

interface QuickSearchResultsProps {
    results: GroupedSearchResults;
    expandedSections: Record<string, boolean>;
    currentBookId: string;
    lang: string;
    onToggleSection: (id: string) => void;
    onSelectReference: (ref: ParsedItem) => void;
    onSelectTopic: (topic: ParsedItem) => void;
    onSelectKeyword: (res: SearchResult) => void;
}

export const QuickSearchResults: React.FC<QuickSearchResultsProps> = ({
    results,
    expandedSections,
    currentBookId,
    lang,
    onToggleSection,
    onSelectReference,
    onSelectTopic,
    onSelectKeyword,
}) => {
    const { t } = useTranslation();

    return (
        <>
            {results.references.length > 0 && (
                <SearchSection
                    id="references"
                    title={t('search.sections.references', 'References')}
                    icon={<BookOpen className="w-4 h-4" />}
                    isExpanded={expandedSections.references}
                    onToggle={() => onToggleSection('references')}
                >
                    {results.references.map((ref, i) => (
                        <button
                            key={i}
                            type="button"
                            onClick={() => onSelectReference(ref)}
                            className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-white/5 active:scale-[0.99] transition-all text-left group cursor-pointer will-change-transform"
                        >
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="w-9 h-9 bg-stone-800 rounded-xl flex items-center justify-center group-hover:bg-accent/20 transition-colors shrink-0">
                                    <BookOpen className="w-4 h-4 text-accent" />
                                </div>
                                <div className="min-w-0">
                                    <h4 className="text-sm font-bold text-white truncate">
                                        {ref.bookName || getBookName(currentBookId, lang)} {ref.chapter}
                                        {ref.verse && `:${ref.verse}`}
                                        {ref.verseEnd && `-${ref.verseEnd}`}
                                    </h4>
                                    <p className="text-[10px] text-stone-500 uppercase tracking-widest font-bold truncate">
                                        {ref.verseEnd ? t('search.range', 'Passage Range') : t('search.direct_jump', 'Direct Jump')}
                                    </p>
                                </div>
                            </div>
                            <CornerDownLeft className="w-4 h-4 text-stone-600 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                        </button>
                    ))}
                </SearchSection>
            )}

            {results.topics.length > 0 && (
                <SearchSection
                    id="topics"
                    title={t('search.sections.topics', 'Topics & Themes')}
                    icon={<Wand2 className="w-4 h-4" />}
                    isExpanded={expandedSections.topics}
                    onToggle={() => onToggleSection('topics')}
                >
                    {results.topics.map((topic, i) => (
                        <button
                            key={i}
                            type="button"
                            onClick={() => onSelectTopic(topic)}
                            className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-white/5 active:scale-[0.99] transition-all text-left group cursor-pointer will-change-transform"
                        >
                            <div className="flex items-center gap-3">
                                <div className="w-9 h-9 bg-stone-800 rounded-xl flex items-center justify-center group-hover:bg-purple-500/20 transition-colors shrink-0">
                                    <Sparkles className="w-4 h-4 text-purple-400" />
                                </div>
                                <div>
                                    <h4 className="text-sm font-bold text-white capitalize">{topic.query}</h4>
                                    <p className="text-[10px] text-stone-500">
                                        {t('search.passages_count', { count: topic.refs?.length || 0, defaultValue: '{{count}} scripture passages' })}
                                    </p>
                                </div>
                            </div>
                            <ArrowRight className="w-4 h-4 text-stone-600 opacity-0 group-hover:opacity-100 transition-opacity" />
                        </button>
                    ))}
                </SearchSection>
            )}

            {results.keywords.length > 0 && (
                <SearchSection
                    id="keywords"
                    title={t('search.sections.keywords', 'Keyword Matches')}
                    icon={<Hash className="w-4 h-4" />}
                    isExpanded={expandedSections.keywords}
                    onToggle={() => onToggleSection('keywords')}
                >
                    {results.keywords.map((res, i) => (
                        <button
                            key={i}
                            type="button"
                            onClick={() => onSelectKeyword(res)}
                            className="w-full p-4 rounded-xl hover:bg-white/5 active:scale-[0.99] transition-all text-left group border border-transparent hover:border-white/5 cursor-pointer will-change-transform"
                        >
                            <div className="flex items-center justify-between mb-1">
                                <h4 className="text-xs font-bold text-accent">
                                    {getBookName(res.verse.bookId, lang)} {res.verse.chapter}:{res.verse.verseNumber}
                                </h4>
                                {res.isDiscovery && (
                                    <Badge variant="accent" size="xs">
                                        {t('search.found_in', 'Matched in')} {res.sourceTranslationId}
                                    </Badge>
                                )}
                            </div>
                            <p
                                className="text-sm text-stone-300 leading-relaxed"
                                // audit-ignore: sanitized with DOMPurify
                                // @harness-ignore: unsafe-html (sanitized via DOMPurify sanitizeHtml)
                                dangerouslySetInnerHTML={{ __html: sanitizeHtml(res.highlightedText) }}
                            />
                        </button>
                    ))}
                </SearchSection>
            )}
        </>
    );
};
