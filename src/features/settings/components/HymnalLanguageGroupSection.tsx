import React from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight, Trash2 } from 'lucide-react';
import type { IHymnal } from '@/core/types/hymn';
import type { HymnalAudioPackEntry, HymnalAudioVariant } from '@/features/hymns/services/hymnalAudioCatalog';
import type { RemoteHymnalCatalogEntry } from '@/features/hymns/services/hymnalRemoteCatalog';
import {
    Switch,
    Button,
    Tooltip,
    CustomVinylMinusDownloadIcon,
    CustomVinylPlusDownloadIcon,
} from '@/shared/ui';
import type { AudioPackProgress, InstalledAudioPack } from './useHymnalAudioPacks';
import type { LyricsPackProgress } from './useHymnalRemoteCatalog';
import { HymnalSettingsRow } from './HymnalSettingsRow';
import {
    formatHymnalCount,
    partitionGroupAudioPacks,
    summarizeAudioPacks,
} from './hymnalVisibilityHelpers';

export interface HymnalLanguageGroup {
    lang: string;
    name: string;
    hymnals: IHymnal[];
}

interface HymnalLanguageGroupSectionProps {
    group: HymnalLanguageGroup;
    isExpanded: boolean;
    isAnyBusy: boolean;
    audioAvailable: boolean;
    audioLoading: boolean;
    installedMap: Record<string, InstalledAudioPack>;
    audioProgressMap: Record<string, AudioPackProgress>;
    updatesByHymnalId: Record<string, RemoteHymnalCatalogEntry>;
    remoteProgressMap: Record<string, LyricsPackProgress>;
    resolveAudioPacks: (hymnal: IHymnal) => HymnalAudioPackEntry[];
    onToggleCollapse: (lang: string) => void;
    onToggleLanguage: (hymnals: IHymnal[], enabled: boolean) => void;
    onToggleHymnal: (hymnal: IHymnal, enabled: boolean) => void;
    onRemoveHymnal: (hymnal: IHymnal) => void;
    onDownloadPacks: (packs: HymnalAudioPackEntry[]) => void;
    onDownloadSingleAudio: (pack: HymnalAudioPackEntry) => void;
    onInstallAudioFromFile: (pack: HymnalAudioPackEntry) => void;
    onCancelAudioDownload: (hymnalId: string, variant?: HymnalAudioVariant) => void;
    onRemovePacks: (packs: HymnalAudioPackEntry[], scopeLabel?: string) => void;
    onRemoveSingleAudio: (pack: HymnalAudioPackEntry) => void;
    onUpdateLyrics: (entry: RemoteHymnalCatalogEntry) => void;
}

export const HymnalLanguageGroupSection: React.FC<HymnalLanguageGroupSectionProps> = React.memo(({
    group,
    isExpanded,
    isAnyBusy,
    audioAvailable,
    audioLoading,
    installedMap,
    audioProgressMap,
    updatesByHymnalId,
    remoteProgressMap,
    resolveAudioPacks,
    onToggleCollapse,
    onToggleLanguage,
    onToggleHymnal,
    onRemoveHymnal,
    onDownloadPacks,
    onDownloadSingleAudio,
    onInstallAudioFromFile,
    onCancelAudioDownload,
    onRemovePacks,
    onRemoveSingleAudio,
    onUpdateLyrics,
}) => {
    const { t } = useTranslation();
    const allEnabled = group.hymnals.every(h => !h.isDisabled);
    const groupPacks = group.hymnals.flatMap(h => resolveAudioPacks(h));
    const { downloadableGroupMinus, downloadableGroupPlus, installedGroupPacks } =
        partitionGroupAudioPacks(groupPacks, installedMap);

    return (
        <section className="space-y-2.5">
            <div
                role="button"
                tabIndex={0}
                onClick={() => onToggleCollapse(group.lang)}
                onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onToggleCollapse(group.lang);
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
                    {audioAvailable && downloadableGroupMinus.length > 0 && (
                        <Tooltip
                            content={summarizeAudioPacks(downloadableGroupMinus, t('audio_variant_minus_pack', 'Минусовки'))}
                            position="top"
                            delay={150}
                        >
                            <Button
                                size="xs"
                                variant="secondary"
                                disabled={audioLoading || isAnyBusy}
                                onClick={() => onDownloadPacks(downloadableGroupMinus)}
                                className="border-0 shadow-none bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)] text-stone-200"
                                leftIcon={<CustomVinylMinusDownloadIcon className="w-4 h-4 text-accent" />}
                            >
                                {t('audio_variant_minus_pack', 'Минусовки')}
                            </Button>
                        </Tooltip>
                    )}
                    {audioAvailable && downloadableGroupPlus.length > 0 && (
                        <Tooltip
                            content={summarizeAudioPacks(downloadableGroupPlus, t('audio_variant_plus_pack', 'Плюсовки'))}
                            position="top"
                            delay={150}
                        >
                            <Button
                                size="xs"
                                variant="secondary"
                                disabled={audioLoading || isAnyBusy}
                                onClick={() => onDownloadPacks(downloadableGroupPlus)}
                                className="border-0 shadow-none bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)] text-stone-200"
                                leftIcon={<CustomVinylPlusDownloadIcon className="w-4 h-4 text-amber-400" />}
                            >
                                {t('audio_variant_plus_pack', 'Плюсовки')}
                            </Button>
                        </Tooltip>
                    )}
                    {audioAvailable && installedGroupPacks.length > 0 && (
                        <Button
                            size="xs"
                            variant="danger"
                            disabled={audioLoading || isAnyBusy}
                            onClick={() => onRemovePacks(installedGroupPacks, group.name)}
                            className="border-0 shadow-none bg-red-500/15 hover:bg-red-500/25 text-red-400 hover:text-red-300"
                            leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                        >
                            {t('delete_audio', 'Удалить аудио')}
                        </Button>
                    )}
                    <Switch
                        checked={allEnabled}
                        onChange={(checked) => onToggleLanguage(group.hymnals, checked)}
                        aria-label={group.name}
                    />
                </div>
            </div>

            {isExpanded && (
                <div className="bg-[var(--surface-card)] rounded-xl divide-y divide-stone-800/70 overflow-hidden">
                    {group.hymnals.map((hymnal) => {
                        const packs = resolveAudioPacks(hymnal);
                        return (
                            <HymnalSettingsRow
                                key={hymnal.id}
                                hymnal={hymnal}
                                audioPacks={packs}
                                audioAvailable={audioAvailable}
                                audioLoading={audioLoading}
                                installedMap={installedMap}
                                progressMap={audioProgressMap}
                                onToggleEnabled={onToggleHymnal}
                                onRemoveHymnal={onRemoveHymnal}
                                onDownloadAudio={onDownloadSingleAudio}
                                onInstallAudioFromFile={onInstallAudioFromFile}
                                onCancelAudioDownload={onCancelAudioDownload}
                                onRemoveAudio={onRemoveSingleAudio}
                                lyricsUpdate={updatesByHymnalId[hymnal.id]}
                                isUpdatingLyrics={Boolean(remoteProgressMap[`lyrics:${hymnal.id}`])}
                                onUpdateLyrics={onUpdateLyrics}
                                isCatalogHymnal={Boolean(
                                    packs.length > 0
                                    || updatesByHymnalId[hymnal.id]
                                    || (hymnal.syncedManifestVersion ?? 0) > 0
                                )}
                            />
                        );
                    })}
                </div>
            )}
        </section>
    );
});

HymnalLanguageGroupSection.displayName = 'HymnalLanguageGroupSection';
