import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Search, X, Loader2, BookOpen, Sparkles, Tag, AlertCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Verse } from '@/core/types/bible';
import { sanitizeHtml } from '@/core/utils/sanitizeHtml';
import type { RemoteBibleSearchItem } from '@/features/search/services/remoteBibleSearchService';

interface RemoteBibleSearchProps {
    query: string;
    onQueryChange: (val: string) => void;
    translationId?: string;
    currentBookId?: string;
    onQuery: (type: string, payload: Record<string, unknown>) => Promise<unknown[]>;
    onSelectVerses: (verses: Verse | Verse[]) => void;
}

interface SearchResultItemProps {
    item: RemoteBibleSearchItem;
    onPick: (item: RemoteBibleSearchItem) => void;
}

const SearchResultItem: React.FC<SearchResultItemProps> = React.memo(({ item, onPick }) => {
    const handleClick = useCallback(() => onPick(item), [item, onPick]);

    const Icon = item.kind === 'reference'
        ? BookOpen
        : item.kind === 'topic'
            ? Tag
            : Sparkles;

    return (
        <button
            type="button"
            onClick={handleClick}
            className="w-full p-4 rounded-2xl bg-stone-900/70 border border-white/8 hover:border-accent/40 active:bg-accent/10 transition-all text-left flex flex-col gap-1.5 apple-press cursor-pointer"
        >
            <div className="flex items-center justify-between gap-2 w-full min-w-0">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                    <Icon className="w-3.5 h-3.5 text-accent shrink-0" />
                    <span className="text-xs font-black tracking-wide text-accent uppercase truncate min-w-0">
                        {item.label}
                    </span>
                </div>
                {item.sublabel && (
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-lg bg-white/5 text-stone-400 shrink-0">
                        {item.sublabel}
                    </span>
                )}
            </div>
            <p
                className="text-sm leading-relaxed text-stone-200 line-clamp-3"
                // @harness-ignore: unsafe-html (sanitized via DOMPurify sanitizeHtml)
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(item.previewHtml) }}
            />
        </button>
    );
});
SearchResultItem.displayName = 'SearchResultItem';

export const RemoteBibleSearchBar: React.FC<{
    query: string;
    onQueryChange: (val: string) => void;
    loading: boolean;
}> = React.memo(({ query, onQueryChange, loading }) => {
    const { t } = useTranslation();

    return (
        <div className="relative flex items-center w-full bg-stone-900/80 border border-white/10 focus-within:border-accent/50 rounded-2xl px-3.5 transition-colors">
            {loading ? (
                <Loader2 className="w-4 h-4 text-accent animate-spin shrink-0 mr-2.5" />
            ) : (
                <Search className="w-4 h-4 text-stone-500 shrink-0 mr-2.5" />
            )}
            <input
                type="search"
                inputMode="search"
                enterKeyHint="search"
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                placeholder={t('remote.bible_search_placeholder', 'Jn 3.16, Rom 8:28-39, or verse words...')}
                aria-label={t('remote.bible_search_aria', 'Search Bible verses')}
                className="flex-1 min-w-0 h-11 bg-transparent text-sm text-stone-100 placeholder:text-stone-500 outline-none"
            />
            {query && (
                <button
                    type="button"
                    onClick={() => onQueryChange('')}
                    aria-label={t('remote.clear_search', 'Clear search')}
                    className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-stone-400 hover:text-white transition-colors cursor-pointer shrink-0"
                >
                    <X className="w-4 h-4" />
                </button>
            )}
        </div>
    );
});
RemoteBibleSearchBar.displayName = 'RemoteBibleSearchBar';

export const RemoteBibleSearchResults: React.FC<RemoteBibleSearchProps> = ({
    query,
    translationId,
    currentBookId,
    onQuery,
    onSelectVerses,
}) => {
    const { t, i18n } = useTranslation();
    const [results, setResults] = useState<RemoteBibleSearchItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [errorText, setErrorText] = useState<string | null>(null);
    const requestSeqRef = useRef(0);

    useEffect(() => {
        const trimmed = query.trim();
        if (!trimmed) {
            setResults([]);
            setErrorText(null);
            setLoading(false);
            return;
        }

        let cancelled = false;
        const seq = ++requestSeqRef.current;

        const timer = setTimeout(async () => {
            if (cancelled) return;
            setLoading(true);
            setErrorText(null);
            try {
                const raw = await onQuery('SMART_SEARCH', {
                    text: trimmed,
                    translationId,
                    currentBookId,
                    lang: (i18n.language || 'ru').slice(0, 2),
                    limit: 30,
                });
                if (!cancelled && seq === requestSeqRef.current) {
                    setResults(Array.isArray(raw) ? (raw as RemoteBibleSearchItem[]) : []);
                }
            } catch (err) {
                console.error('[RemoteBibleSearch] Search query failed:', err);
                if (!cancelled && seq === requestSeqRef.current) {
                    setResults([]);
                    setErrorText(t('remote.bible_search_error', 'Search failed. Check connection to PC.'));
                }
            } finally {
                if (!cancelled && seq === requestSeqRef.current) {
                    setLoading(false);
                }
            }
        }, 250);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [query, translationId, currentBookId, onQuery, i18n.language, t]);

    const handlePick = useCallback((item: RemoteBibleSearchItem) => {
        if (item.verses.length === 1) {
            onSelectVerses(item.verses[0]);
        } else if (item.verses.length > 1) {
            onSelectVerses(item.verses);
        }
    }, [onSelectVerses]);

    if (loading && results.length === 0) {
        return (
            <div className="flex-1 flex items-center justify-center p-16">
                <Loader2 className="animate-spin text-accent w-8 h-8" />
            </div>
        );
    }

    if (errorText) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center gap-2 text-rose-400">
                <AlertCircle className="w-6 h-6" />
                <p className="text-xs font-medium">{errorText}</p>
            </div>
        );
    }

    if (results.length === 0) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center gap-2 text-stone-500">
                <Search className="w-6 h-6 opacity-50" />
                <p className="text-sm font-medium">{t('remote.bible_search_empty', 'Nothing found')}</p>
                <p className="text-xs text-stone-600 max-w-xs">
                    {t('remote.bible_search_hint', 'Try "Jn 3.16", "Rom 8:28-39", "Ps 23, Ps 90", or verse words')}
                </p>
            </div>
        );
    }

    return (
        <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pb-24 pr-0.5">
            {results.map(item => (
                <SearchResultItem key={item.id} item={item} onPick={handlePick} />
            ))}
        </div>
    );
};
