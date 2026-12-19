import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight, ExternalLink, Film, Loader2 } from 'lucide-react';
import {
    CREDITS_HYMNAL_LABELS,
    resolveTrackCreditUrl,
    type CreditsTrackLinksMap,
} from '@/core/data/creditsCatalog';
import {
    Button,
    DropdownSelector,
    SearchInput,
    SegmentedControl,
    CustomVinylMinusIcon,
    CustomVinylPlusIcon,
} from '@/shared/ui';

interface FlattenedTrackCredit {
    key: string;
    hymnalId: string;
    hymnalName: string;
    variant: 'minus' | 'plus';
    num: number;
    title: string;
    url: string;
    source: string;
    searchKey: string;
}

const PAGE_SIZE = 40;

/**
 * Lazy-loaded searchable browser of every individual YouTube video and official MP3 URL
 * used to build the hymnal minus & plus audio packs (3,197+ direct links).
 */
export const CreditsTrackLinksBrowser: React.FC = React.memo(() => {
    const { t } = useTranslation();
    const [isOpen, setIsOpen] = useState(false);
    const [rawMap, setRawMap] = useState<CreditsTrackLinksMap | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [selectedHymnal, setSelectedHymnal] = useState<string>('all');
    const [variantFilter, setVariantFilter] = useState<'all' | 'minus' | 'plus'>('all');
    const [query, setQuery] = useState('');
    const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

    useEffect(() => {
        if (!isOpen || rawMap) return;
        let cancelled = false;
        setIsLoading(true);
        import('@/core/data/creditsTrackLinks.json')
            .then((mod) => {
                if (!cancelled) {
                    setRawMap((mod.default ?? mod) as unknown as CreditsTrackLinksMap);
                }
            })
            .finally(() => {
                if (!cancelled) setIsLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [isOpen, rawMap]);

    const allTracks = useMemo<FlattenedTrackCredit[]>(() => {
        if (!rawMap) return [];
        const list: FlattenedTrackCredit[] = [];
        for (const [hymnalId, variants] of Object.entries(rawMap)) {
            const hymnalName = CREDITS_HYMNAL_LABELS[hymnalId] ?? hymnalId;
            for (const variant of ['minus', 'plus'] as const) {
                const entries = variants[variant];
                if (!entries) continue;
                for (const [num, title, ytIdOrUrl, source] of entries) {
                    const url = resolveTrackCreditUrl(ytIdOrUrl);
                    const label = title || `№ ${num}`;
                    list.push({
                        key: `${hymnalId}:${variant}:${num}`,
                        hymnalId,
                        hymnalName,
                        variant,
                        num,
                        title: label,
                        url,
                        source,
                        searchKey: `${num} ${label} ${hymnalName} ${source}`.toLowerCase(),
                    });
                }
            }
        }
        return list;
    }, [rawMap]);

    const hymnalOptions = useMemo(() => {
        const base = [
            { value: 'all', label: t('credits_all_hymnals', 'Все сборники') },
        ];
        for (const [id, name] of Object.entries(CREDITS_HYMNAL_LABELS)) {
            base.push({ value: id, label: name });
        }
        return base;
    }, [t]);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        return allTracks.filter((item) => {
            if (selectedHymnal !== 'all' && item.hymnalId !== selectedHymnal) return false;
            if (variantFilter !== 'all' && item.variant !== variantFilter) return false;
            if (q && !item.searchKey.includes(q)) return false;
            return true;
        });
    }, [allTracks, selectedHymnal, variantFilter, query]);

    const visibleItems = useMemo(
        () => filtered.slice(0, visibleCount),
        [filtered, visibleCount]
    );

    const handleChangeHymnal = (val: string) => {
        setSelectedHymnal(val);
        setVisibleCount(PAGE_SIZE);
    };

    const handleChangeVariant = (val: string) => {
        setVariantFilter(val as 'all' | 'minus' | 'plus');
        setVisibleCount(PAGE_SIZE);
    };

    const handleChangeQuery = (val: string) => {
        setQuery(val);
        setVisibleCount(PAGE_SIZE);
    };

    return (
        <section className="space-y-2.5">
            <button
                type="button"
                onClick={() => setIsOpen(v => !v)}
                className="w-full p-4 min-h-[56px] rounded-xl bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)] transition-colors flex items-center justify-between gap-3 text-left cursor-pointer"
            >
                <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-[var(--surface-well)] flex items-center justify-center text-accent shrink-0">
                        <Film className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-sm font-bold text-stone-100 leading-tight">
                            {t('credits_all_videos_title', 'Ссылки на каждый ролик (минусовки и плюсовки)')}
                        </p>
                        <p className="text-xs text-stone-400 mt-0.5 leading-tight">
                            {t('credits_all_videos_desc', 'Полный реестр из 3 197 прямых ссылок на YouTube и официальные аудиофайлы')}
                        </p>
                    </div>
                </div>
                {isOpen
                    ? <ChevronDown className="w-4 h-4 text-stone-400 shrink-0" />
                    : <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />}
            </button>

            {isOpen && (
                <div className="bg-[var(--surface-card)] rounded-xl p-4 space-y-4">
                    {/* Filters */}
                    <div className="flex items-center gap-3 flex-wrap">
                        <div className="flex-1 min-w-[200px]">
                            <SearchInput
                                size="sm"
                                placeholder={t('credits_search_tracks', 'Поиск по номеру, названию или каналу...')}
                                value={query}
                                onChange={(e) => handleChangeQuery(e.target.value)}
                                onClear={() => handleChangeQuery('')}
                            />
                        </div>
                        <div className="w-56">
                            <DropdownSelector
                                value={selectedHymnal}
                                options={hymnalOptions}
                                onChange={handleChangeHymnal}
                                size="sm"
                            />
                        </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 flex-wrap">
                        <SegmentedControl
                            value={variantFilter}
                            onChange={handleChangeVariant}
                            size="sm"
                            options={[
                                { value: 'all', label: t('all', 'Все') },
                                {
                                    value: 'minus',
                                    label: t('audio_variant_minus_pack', 'Минусовки'),
                                    icon: <CustomVinylMinusIcon className="w-3.5 h-3.5" />,
                                },
                                {
                                    value: 'plus',
                                    label: t('audio_variant_plus_pack', 'Плюсовки'),
                                    icon: <CustomVinylPlusIcon className="w-3.5 h-3.5" />,
                                },
                            ]}
                        />
                        <span className="text-xs text-stone-500 tabular-nums">
                            {t('credits_found_count', 'Найдено')}: {filtered.length}
                        </span>
                    </div>

                    {/* Track Links List */}
                    {isLoading ? (
                        <div className="p-6 flex items-center justify-center gap-2 text-xs text-stone-400">
                            <Loader2 className="w-4 h-4 animate-spin text-accent" />
                            <span>{t('loading', 'Загрузка списка ссылок...')}</span>
                        </div>
                    ) : visibleItems.length === 0 ? (
                        <p className="text-xs text-stone-500 text-center p-6">
                            {t('no_results', 'Ничего не найдено')}
                        </p>
                    ) : (
                        <div className="bg-[var(--surface-well)] rounded-xl divide-y divide-stone-800/70 overflow-hidden max-h-[420px] overflow-y-auto">
                            {visibleItems.map((item) => (
                                <a
                                    key={item.key}
                                    href={item.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="p-3 min-h-[48px] flex items-center justify-between gap-3 hover:bg-[var(--surface-card-hover)] transition-colors"
                                >
                                    <div className="flex items-center gap-3 min-w-0 flex-1">
                                        <div className="w-8 h-8 rounded-lg bg-[var(--surface-card)] flex items-center justify-center shrink-0">
                                            {item.variant === 'plus'
                                                ? <CustomVinylPlusIcon className="w-4 h-4 text-amber-400" />
                                                : <CustomVinylMinusIcon className="w-4 h-4 text-accent" />}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-xs font-bold text-stone-100 truncate">
                                                № {item.num} · {item.title}
                                            </p>
                                            <p className="text-[11px] text-stone-500 truncate mt-0.5">
                                                {item.hymnalName}{item.source ? ` · ${item.source}` : ''}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="w-8 h-8 rounded-lg bg-[var(--surface-card)] flex items-center justify-center text-accent shrink-0">
                                        <ExternalLink className="w-3.5 h-3.5" />
                                    </div>
                                </a>
                            ))}
                        </div>
                    )}

                    {filtered.length > visibleCount && (
                        <div className="flex justify-center pt-1">
                            <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => setVisibleCount(c => c + PAGE_SIZE)}
                                className="border-0 shadow-none bg-[var(--surface-well)] hover:bg-[var(--surface-card-hover)] text-stone-200"
                            >
                                {t('credits_show_more', 'Показать ещё')} ({Math.min(PAGE_SIZE, filtered.length - visibleCount)})
                            </Button>
                        </div>
                    )}
                </div>
            )}
        </section>
    );
});

CreditsTrackLinksBrowser.displayName = 'CreditsTrackLinksBrowser';
