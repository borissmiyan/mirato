import React, { useMemo, useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useLiveQuery } from 'dexie-react-hooks';
import {
    ChevronDown,
    ChevronRight,
    Trash2,
    PackagePlus,
    RefreshCw,
} from 'lucide-react';
import { useSetAtom } from 'jotai';
import { db } from '@/core/db';
import { IHymnal } from '@/core/types/hymn';
import { removeHymnalModalAtom } from '@/core/store/uiAtoms';
import {
    HymnalAudioPackEntry,
    formatBytesMb,
    formatTrackCount,
    getAudioPackStorageKey,
    hasPackDownloadSource,
} from '@/features/hymns/services/hymnalAudioCatalog';
import {
    Switch,
    Button,
    IconButton,
    SearchInput,
    Tooltip,
    CustomVinylMinusDownloadIcon,
    CustomVinylPlusDownloadIcon,
} from '@/shared/ui';
import { useHymnalAudioPacks } from './useHymnalAudioPacks';
import { useHymnalRemoteCatalog } from './useHymnalRemoteCatalog';
import { HymnalSettingsRow } from './HymnalSettingsRow';
import { RemoteCatalogSection } from './RemoteCatalogSection';
import { MrtaInstallModal, type MrtaInstallSelection } from './MrtaInstallModal';

const formatLanguageName = (lang: string): string => {
    const code = (lang || 'ru').toLowerCase();
    const map: Record<string, string> = {
        ru: 'Русский',
        en: 'English',
        de: 'Deutsch',
        uk: 'Українська',
        es: 'Español',
        fr: 'Français',
    };
    return map[code] ?? code.toUpperCase();
};

const formatHymnalCount = (count: number): string => {
    const mod10 = count % 10;
    const mod100 = count % 100;
    const word = mod10 === 1 && mod100 !== 11
        ? 'сборник'
        : (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20))
            ? 'сборника'
            : 'сборников';
    return `${count} ${word}`;
};

const normalizeHymnalTitle = (name?: string): string =>
    (name || '')
        .toLowerCase()
        .replace(/\([^)]*\)/g, '')
        .replace(/ё/g, 'е')
        .replace(/[^a-zа-я0-9]+/gi, ' ')
        .trim();

/**
 * Matte Settings -> Hymns & Audio section for managing hymnals,
 * remote catalog packs (.mrta), and backing track audio packs grouped by language.
 */
export const HymnalsVisibilitySection: React.FC = () => {
    const { t } = useTranslation();
    const setRemoveModal = useSetAtom(removeHymnalModalAtom);
    const rawHymnals = useLiveQuery(() => db.hymnals.toArray(), []);
    const [search, setSearch] = useState('');
    const [collapsedLangs, setCollapsedLangs] = useState<Record<string, boolean>>({});
    const [isMrtaModalOpen, setIsMrtaModalOpen] = useState(false);

    const audio = useHymnalAudioPacks();
    const remote = useHymnalRemoteCatalog(rawHymnals ?? [], audio.refreshInstalled);
    const activeAudioCatalog = remote.mergedAudioCatalog;

    const resolveAudioPacksForHymnal = useCallback((hymnal: IHymnal): HymnalAudioPackEntry[] => {
        const byId = activeAudioCatalog.filter(p => p.hymnalId === hymnal.id);
        if (byId.length > 0) return byId;
        const norm = normalizeHymnalTitle(hymnal.name);
        if (!norm) return [];
        return activeAudioCatalog.filter(p => normalizeHymnalTitle(p.name) === norm);
    }, [activeAudioCatalog]);

    // Pre-index hymnals once for O(N) search
    const indexedHymnals = useMemo(() => {
        return (rawHymnals || []).map(h => {
            const lang = (h.language || 'ru').toLowerCase();
            const langName = formatLanguageName(lang);
            return {
                hymnal: h,
                lang,
                searchKey: `${h.name} ${lang} ${langName}`.toLowerCase(),
            };
        });
    }, [rawHymnals]);

    // Group filtered hymnals by language
    const languageGroups = useMemo(() => {
        const q = search.trim().toLowerCase();
        const map = new Map<string, IHymnal[]>();
        for (const item of indexedHymnals) {
            if (q && !item.searchKey.includes(q)) continue;
            const list = map.get(item.lang);
            if (list) list.push(item.hymnal);
            else map.set(item.lang, [item.hymnal]);
        }
        return Array.from(map.entries())
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([lang, list]) => ({
                lang,
                name: formatLanguageName(lang),
                hymnals: list.sort((a, b) => a.name.localeCompare(b.name)),
            }));
    }, [indexedHymnals, search]);

    const allInstalledPacks = useMemo(() => {
        if (!audio.isAvailable) return [];
        return activeAudioCatalog.filter(p => {
            const key = getAudioPackStorageKey(p.hymnalId, p.variant ?? 'minus');
            return Boolean(audio.installedMap[key]);
        });
    }, [activeAudioCatalog, audio.isAvailable, audio.installedMap]);

    const summarizePacks = useCallback((packs: HymnalAudioPackEntry[], label: string): string => {
        const tracks = packs.reduce((sum, p) => sum + p.trackCount, 0);
        const bytes = packs.reduce((sum, p) => sum + p.sizeBytes, 0);
        return `${label}: ${formatTrackCount(tracks)} · ~${formatBytesMb(bytes)}`;
    }, []);

    const isAnyBusy = Object.values(audio.progressMap).some(
        p => p.phase === 'downloading' || p.phase === 'verifying' || p.phase === 'extracting'
    );

    const handleToggleHymnal = useCallback(async (hymnal: IHymnal, enabled: boolean) => {
        await db.hymnals.update(hymnal.id, { isDisabled: !enabled });
    }, []);

    const handleToggleLanguage = useCallback(async (hymnals: IHymnal[], enabled: boolean) => {
        await db.transaction('rw', db.hymnals, async () => {
            for (const h of hymnals) {
                await db.hymnals.update(h.id, { isDisabled: !enabled });
            }
        });
    }, []);

    const handleRemoveHymnal = useCallback((hymnal: IHymnal) => {
        setRemoveModal({ isOpen: true, hymnal });
    }, [setRemoveModal]);

    const handleRemoveSingleAudio = useCallback((pack: HymnalAudioPackEntry) => {
        audio.removePacks([pack]);
    }, [audio]);

    const toggleCollapse = useCallback((lang: string) => {
        setCollapsedLangs(prev => ({ ...prev, [lang]: !prev[lang] }));
    }, []);

    const handleOpenMrtaModal = useCallback(() => {
        setIsMrtaModalOpen(true);
    }, []);

    const handleCloseMrtaModal = useCallback(() => {
        setIsMrtaModalOpen(false);
    }, []);

    const handleConfirmMrtaInstall = useCallback(async (selection: MrtaInstallSelection) => {
        await remote.installUniversalFile(selection);
    }, [remote]);

    if (!rawHymnals || rawHymnals.length === 0) return null;

    const isSearching = search.trim().length > 0;

    return (
        <div className="space-y-6">
            {/* Compact Toolbar: Search + Install .mrta + Delete All */}
            <div className="min-h-[48px] flex items-center gap-3 flex-wrap">
                <div className="flex-1 min-w-[220px]">
                    <SearchInput
                        size="sm"
                        placeholder={t('hymns.search_hymnals_placeholder', 'Поиск сборников и языков...')}
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        onClear={() => setSearch('')}
                    />
                </div>

                {(remote.isAvailable || (audio.isAvailable && allInstalledPacks.length > 0)) && (
                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        {remote.isAvailable && (
                            <>
                                <Button
                                    size="sm"
                                    variant="secondary"
                                    disabled={remote.isInstallingFile || isAnyBusy}
                                    onClick={handleOpenMrtaModal}
                                    className="border-0 shadow-none bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)] text-stone-100"
                                    leftIcon={<PackagePlus className="w-4 h-4 text-accent" />}
                                >
                                    {t('hymnal_install_mrta', 'Установить из .mrta')}
                                </Button>
                                <Tooltip
                                    content={t('hymnal_check_catalog', 'Проверить обновления каталога')}
                                    position="bottom"
                                    delay={150}
                                >
                                    <IconButton
                                        icon={<RefreshCw className={`w-4 h-4 ${remote.isRefreshing ? 'animate-spin' : ''}`} />}
                                        size="sm"
                                        variant="surface"
                                        disabled={remote.isRefreshing}
                                        onClick={() => remote.refreshCatalog(true)}
                                        className="border-0 shadow-none bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)] text-stone-300 hover:text-stone-100"
                                        label={t('hymnal_check_catalog', 'Проверить обновления каталога')}
                                    />
                                </Tooltip>
                            </>
                        )}
                        {audio.isAvailable && allInstalledPacks.length > 0 && (
                            <Button
                                size="sm"
                                variant="danger"
                                disabled={audio.isLoading || isAnyBusy}
                                onClick={() => audio.removePacks(allInstalledPacks)}
                                className="border-0 shadow-none bg-red-500/15 hover:bg-red-500/25 text-red-400 hover:text-red-300"
                                leftIcon={<Trash2 className="w-4 h-4" />}
                            >
                                {t('delete_all_audio', 'Удалить всё')}
                            </Button>
                        )}
                    </div>
                )}
            </div>

            {/* Flat Language Sections */}
            {languageGroups.length === 0 ? (
                <p className="text-xs text-stone-500 text-center p-6">
                    {t('no_results', 'Ничего не найдено')}
                </p>
            ) : (
                <div className="space-y-6">
                    {languageGroups.map((group) => {
                        const isExpanded = isSearching || !collapsedLangs[group.lang];
                        const allEnabled = group.hymnals.every(h => !h.isDisabled);
                        const groupPacks = group.hymnals.flatMap(h => resolveAudioPacksForHymnal(h));
                        const downloadableGroupMinus = groupPacks.filter(p => {
                            if ((p.variant ?? 'minus') !== 'minus' || !hasPackDownloadSource(p)) return false;
                            const key = getAudioPackStorageKey(p.hymnalId, 'minus');
                            const inst = audio.installedMap[key];
                            return !inst || inst.version < p.version;
                        });
                        const downloadableGroupPlus = groupPacks.filter(p => {
                            if (p.variant !== 'plus' || !hasPackDownloadSource(p)) return false;
                            const key = getAudioPackStorageKey(p.hymnalId, 'plus');
                            const inst = audio.installedMap[key];
                            return !inst || inst.version < p.version;
                        });
                        const installedGroupPacks = groupPacks.filter(p => {
                            const key = getAudioPackStorageKey(p.hymnalId, p.variant ?? 'minus');
                            return Boolean(audio.installedMap[key]);
                        });

                        return (
                            <section key={group.lang} className="space-y-2.5">
                                {/* Language Section Header (>= 48px, symmetric padding) */}
                                <div
                                    role="button"
                                    tabIndex={0}
                                    onClick={() => toggleCollapse(group.lang)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault();
                                            toggleCollapse(group.lang);
                                        }
                                    }}
                                    className="p-3 min-h-[48px] flex items-center justify-between gap-3 rounded-xl bg-[var(--surface-panel)] hover:bg-[var(--surface-card)] transition-colors cursor-pointer select-none"
                                >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        {isExpanded
                                            ? <ChevronDown className="w-4 h-4 text-stone-400 shrink-0" />
                                            : <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />}
                                        <span className="text-sm font-bold text-stone-100 truncate">
                                            {group.name}
                                        </span>
                                        <span className="text-xs text-stone-500 shrink-0 tabular-nums">
                                            {formatHymnalCount(group.hymnals.length)}
                                        </span>
                                    </div>

                                    <div
                                        className="flex items-center gap-2 shrink-0"
                                        onClick={(e) => e.stopPropagation()}
                                    >
                                        {audio.isAvailable && downloadableGroupMinus.length > 0 && (
                                            <Tooltip
                                                content={summarizePacks(downloadableGroupMinus, t('audio_variant_minus_pack', 'Минусовки'))}
                                                position="top"
                                                delay={150}
                                            >
                                                <Button
                                                    size="xs"
                                                    variant="secondary"
                                                    disabled={audio.isLoading || isAnyBusy}
                                                    onClick={() => audio.downloadPacks(downloadableGroupMinus)}
                                                    className="border-0 shadow-none bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)] text-stone-200"
                                                    leftIcon={<CustomVinylMinusDownloadIcon className="w-4 h-4 text-accent" />}
                                                >
                                                    {t('audio_variant_minus_pack', 'Минусовки')}
                                                </Button>
                                            </Tooltip>
                                        )}
                                        {audio.isAvailable && downloadableGroupPlus.length > 0 && (
                                            <Tooltip
                                                content={summarizePacks(downloadableGroupPlus, t('audio_variant_plus_pack', 'Плюсовки'))}
                                                position="top"
                                                delay={150}
                                            >
                                                <Button
                                                    size="xs"
                                                    variant="secondary"
                                                    disabled={audio.isLoading || isAnyBusy}
                                                    onClick={() => audio.downloadPacks(downloadableGroupPlus)}
                                                    className="border-0 shadow-none bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)] text-stone-200"
                                                    leftIcon={<CustomVinylPlusDownloadIcon className="w-4 h-4 text-amber-400" />}
                                                >
                                                    {t('audio_variant_plus_pack', 'Плюсовки')}
                                                </Button>
                                            </Tooltip>
                                        )}
                                        {audio.isAvailable && installedGroupPacks.length > 0 && (
                                            <Button
                                                size="xs"
                                                variant="danger"
                                                disabled={audio.isLoading || isAnyBusy}
                                                onClick={() => audio.removePacks(installedGroupPacks, group.name)}
                                                className="border-0 shadow-none bg-red-500/15 hover:bg-red-500/25 text-red-400 hover:text-red-300"
                                                leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                                            >
                                                {t('delete_audio', 'Удалить аудио')}
                                            </Button>
                                        )}
                                        <Switch
                                            checked={allEnabled}
                                            onChange={(checked) => handleToggleLanguage(group.hymnals, checked)}
                                            aria-label={group.name}
                                        />
                                    </div>
                                </div>

                                {/* Single Flat Matte List */}
                                {isExpanded && (
                                    <div className="bg-[var(--surface-card)] rounded-xl divide-y divide-stone-800/70 overflow-hidden">
                                        {group.hymnals.map((hymnal) => {
                                            const packs = resolveAudioPacksForHymnal(hymnal);
                                            return (
                                                <HymnalSettingsRow
                                                    key={hymnal.id}
                                                    hymnal={hymnal}
                                                    audioPacks={packs}
                                                    audioAvailable={audio.isAvailable}
                                                    audioLoading={audio.isLoading}
                                                    installedMap={audio.installedMap}
                                                    progressMap={audio.progressMap}
                                                    onToggleEnabled={handleToggleHymnal}
                                                    onRemoveHymnal={handleRemoveHymnal}
                                                    onDownloadAudio={audio.downloadPack}
                                                    onInstallAudioFromFile={audio.installFromFile}
                                                    onCancelAudioDownload={audio.cancelDownload}
                                                    onRemoveAudio={handleRemoveSingleAudio}
                                                    lyricsUpdate={remote.updatesByHymnalId[hymnal.id]}
                                                    isUpdatingLyrics={Boolean(remote.progressMap[`lyrics:${hymnal.id}`])}
                                                    onUpdateLyrics={remote.downloadLyricsPack}
                                                    isCatalogHymnal={Boolean(
                                                        packs.length > 0
                                                        || remote.updatesByHymnalId[hymnal.id]
                                                        || (hymnal.syncedManifestVersion ?? 0) > 0
                                                    )}
                                                />
                                            );
                                        })}
                                    </div>
                                )}
                            </section>
                        );
                    })}
                </div>
            )}

            {/* Remote Catalog (shown only when new hymnals are available to download) */}
            <RemoteCatalogSection
                isAvailable={remote.isAvailable}
                availableToDownload={remote.availableToDownload}
                progressMap={remote.progressMap}
                searchQuery={search}
                onDownloadLyrics={remote.downloadLyricsPack}
                onCancelDownload={remote.cancelLyricsDownload}
            />

            <MrtaInstallModal
                isOpen={isMrtaModalOpen}
                isInstalling={remote.isInstallingFile}
                onClose={handleCloseMrtaModal}
                onConfirm={handleConfirmMrtaInstall}
            />
        </div>
    );
};
