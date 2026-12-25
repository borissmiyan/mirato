import React, { useMemo, useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useLiveQuery } from 'dexie-react-hooks';
import { Trash2, PackagePlus, RefreshCw } from 'lucide-react';
import { useSetAtom } from 'jotai';
import { db } from '@/core/db';
import { IHymnal } from '@/core/types/hymn';
import { removeHymnalModalAtom } from '@/core/store/uiAtoms';
import {
    HymnalAudioPackEntry,
    getAudioPackStorageKey,
} from '@/features/hymns/services/hymnalAudioCatalog';
import { Button, IconButton, SearchInput, Tooltip } from '@/shared/ui';
import { useHymnalAudioPacks } from './useHymnalAudioPacks';
import { useHymnalRemoteCatalog } from './useHymnalRemoteCatalog';
import { RemoteCatalogSection } from './RemoteCatalogSection';
import { MrtaInstallModal, type MrtaInstallSelection } from './MrtaInstallModal';
import { formatLanguageName, resolveAudioPacksForHymnal } from './hymnalVisibilityHelpers';
import { HymnalLanguageGroupSection } from './HymnalLanguageGroupSection';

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

    const resolveAudioPacks = useCallback(
        (hymnal: IHymnal): HymnalAudioPackEntry[] => resolveAudioPacksForHymnal(hymnal, activeAudioCatalog),
        [activeAudioCatalog]
    );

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

    const handleOpenMrtaModal = useCallback(() => setIsMrtaModalOpen(true), []);
    const handleCloseMrtaModal = useCallback(() => setIsMrtaModalOpen(false), []);
    const handleConfirmMrtaInstall = useCallback(async (selection: MrtaInstallSelection) => {
        await remote.installUniversalFile(selection);
    }, [remote]);

    if (!rawHymnals || rawHymnals.length === 0) return null;

    const isSearching = search.trim().length > 0;

    return (
        <div className="space-y-6">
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

            {languageGroups.length === 0 ? (
                <p className="text-xs text-stone-500 text-center p-6">
                    {t('no_results', 'Ничего не найдено')}
                </p>
            ) : (
                <div className="space-y-6">
                    {languageGroups.map((group) => (
                        <HymnalLanguageGroupSection
                            key={group.lang}
                            group={group}
                            isExpanded={isSearching || !collapsedLangs[group.lang]}
                            isAnyBusy={isAnyBusy}
                            audioAvailable={audio.isAvailable}
                            audioLoading={audio.isLoading}
                            installedMap={audio.installedMap}
                            audioProgressMap={audio.progressMap}
                            updatesByHymnalId={remote.updatesByHymnalId}
                            remoteProgressMap={remote.progressMap}
                            resolveAudioPacks={resolveAudioPacks}
                            onToggleCollapse={toggleCollapse}
                            onToggleLanguage={handleToggleLanguage}
                            onToggleHymnal={handleToggleHymnal}
                            onRemoveHymnal={handleRemoveHymnal}
                            onDownloadPacks={audio.downloadPacks}
                            onDownloadSingleAudio={audio.downloadPack}
                            onInstallAudioFromFile={audio.installFromFile}
                            onCancelAudioDownload={audio.cancelDownload}
                            onRemovePacks={audio.removePacks}
                            onRemoveSingleAudio={handleRemoveSingleAudio}
                            onUpdateLyrics={remote.downloadLyricsPack}
                        />
                    ))}
                </div>
            )}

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
