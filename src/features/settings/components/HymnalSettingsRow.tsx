import React from 'react';
import { useTranslation } from 'react-i18next';
import {
    Download,
    Trash2,
    X,
    RefreshCw,
    Loader2,
} from 'lucide-react';
import { IHymnal } from '@/core/types/hymn';
import {
    HymnalAudioPackEntry,
    HymnalAudioVariant,
    formatBytesMb,
    formatTrackCount,
    getAudioPackStorageKey,
    hasPackDownloadSource,
} from '@/features/hymns/services/hymnalAudioCatalog';
import {
    Switch,
    Button,
    IconButton,
    Tooltip,
    CustomHymnalIcon,
    CustomHymnStackIcon,
    CustomVinylMinusIcon,
    CustomVinylPlusIcon,
} from '@/shared/ui';
import type { RemoteHymnalCatalogEntry } from '@/features/hymns/services/hymnalRemoteCatalog';
import { AudioPackProgress, InstalledAudioPack } from './useHymnalAudioPacks';

const formatHymnCount = (count: number): string => {
    const mod10 = count % 10;
    const mod100 = count % 100;
    const word = mod10 === 1 && mod100 !== 11
        ? 'гимн'
        : (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20))
            ? 'гимна'
            : 'гимнов';
    return `${count} ${word}`;
};

const formatSpeed = (bytesPerSec?: number): string => {
    if (!bytesPerSec || bytesPerSec <= 0) return '';
    if (bytesPerSec >= 1024 * 1024) return ` · ${(bytesPerSec / (1024 * 1024)).toFixed(1)} МБ/с`;
    return ` · ${Math.round(bytesPerSec / 1024)} КБ/с`;
};

interface HymnalSettingsRowProps {
    hymnal: IHymnal;
    audioPacks: HymnalAudioPackEntry[];
    audioAvailable: boolean;
    audioLoading: boolean;
    installedMap: Record<string, InstalledAudioPack>;
    progressMap: Record<string, AudioPackProgress>;
    onToggleEnabled: (hymnal: IHymnal, enabled: boolean) => void;
    onRemoveHymnal: (hymnal: IHymnal) => void;
    onDownloadAudio: (pack: HymnalAudioPackEntry) => void;
    onInstallAudioFromFile?: (pack: HymnalAudioPackEntry) => void;
    onCancelAudioDownload: (hymnalId: string, variant?: HymnalAudioVariant) => void;
    onRemoveAudio: (pack: HymnalAudioPackEntry) => void;
    lyricsUpdate?: RemoteHymnalCatalogEntry;
    isUpdatingLyrics?: boolean;
    onUpdateLyrics?: (entry: RemoteHymnalCatalogEntry) => void;
    isCatalogHymnal?: boolean;
}

/**
 * Matte hymnal row inside a language section in Settings -> Hymns & Audio,
 * with symmetric padding, >=48px rows, zero glows, filled matte buttons, and custom vinyl +/- icons.
 */
export const HymnalSettingsRow: React.FC<HymnalSettingsRowProps> = React.memo(({
    hymnal,
    audioPacks,
    audioAvailable,
    audioLoading,
    installedMap,
    progressMap,
    onToggleEnabled,
    onRemoveHymnal,
    onDownloadAudio,
    onCancelAudioDownload,
    onRemoveAudio,
    lyricsUpdate,
    isUpdatingLyrics,
    onUpdateLyrics,
    isCatalogHymnal = false,
}) => {
    const { t } = useTranslation();
    const isEnabled = !hymnal.isDisabled;
    const originLabel = hymnal.isBuiltIn
        ? t('hymnal_builtin_badge', 'Встроенный')
        : isCatalogHymnal
            ? t('hymnal_catalog_badge', 'Каталог')
            : t('hymnal_custom_badge', 'Свой');

    const renderPackActions = (pack: HymnalAudioPackEntry) => {
        const variant = pack.variant ?? 'minus';
        const key = getAudioPackStorageKey(pack.hymnalId, variant);
        const installed = installedMap[key];
        const progress = progressMap[key];
        const isBusy = Boolean(
            progress && (progress.phase === 'downloading' || progress.phase === 'verifying' || progress.phase === 'extracting')
        );
        const hasUpdate = Boolean(installed && installed.version < pack.version);
        const variantLabel = variant === 'plus'
            ? t('audio_variant_plus_pack', 'Плюсовки')
            : t('audio_variant_minus_pack', 'Минусовки');
        const hoverSummary = `${variantLabel}: ${formatTrackCount(pack.trackCount)} · ~${formatBytesMb(pack.sizeBytes)}`;

        if (isBusy) {
            return (
                <Button
                    size="xs"
                    variant="secondary"
                    onClick={() => onCancelAudioDownload(pack.hymnalId, variant)}
                    className="border-0 shadow-none bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)] text-stone-200"
                    leftIcon={<X className="w-3.5 h-3.5" />}
                >
                    {t('cancel', 'Отмена')}
                </Button>
            );
        }

        return (
            <>
                {(!installed || hasUpdate) && hasPackDownloadSource(pack) && (
                    <Tooltip content={hoverSummary} position="top" delay={150}>
                        <Button
                            size="xs"
                            variant={variant === 'plus' ? 'secondary' : 'primary'}
                            disabled={audioLoading}
                            onClick={() => onDownloadAudio(pack)}
                            className={variant === 'plus'
                                ? 'border-0 shadow-none bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)] text-stone-200'
                                : 'shadow-none'}
                            leftIcon={hasUpdate ? <RefreshCw className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                        >
                            {hasUpdate ? t('update', 'Обновить') : t('download', 'Скачать')}
                        </Button>
                    </Tooltip>
                )}
                {installed && (
                    <IconButton
                        icon={<Trash2 className="w-3.5 h-3.5" />}
                        size="xs"
                        variant="danger"
                        className="border-0 shadow-none bg-red-500/15 hover:bg-red-500/25 text-red-400 hover:text-red-300"
                        label={variant === 'plus'
                            ? t('remove_hymnal_audio_plus_title', 'Удалить плюсовки')
                            : t('remove_hymnal_audio_title', 'Удалить минусовки')}
                        onClick={() => onRemoveAudio(pack)}
                    />
                )}
            </>
        );
    };

    const renderProgress = (pack: HymnalAudioPackEntry) => {
        const variant = pack.variant ?? 'minus';
        const key = getAudioPackStorageKey(pack.hymnalId, variant);
        const progress = progressMap[key];
        const isBusy = Boolean(
            progress && (progress.phase === 'downloading' || progress.phase === 'verifying' || progress.phase === 'extracting')
        );
        if (!isBusy || !progress) return null;
        const ratio = Math.max(0.02, Math.min(1, progress.percent / 100));

        return (
            <div key={key} className="space-y-1.5 p-3 bg-[var(--surface-well)] rounded-xl">
                <div className="flex items-center justify-between text-[11px] font-medium text-accent tabular-nums">
                    <span className="flex items-center gap-1.5">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        {progress.phase === 'downloading' && (
                            variant === 'plus'
                                ? t('downloading_audio_plus', 'Скачивание плюсовок…')
                                : t('downloading_audio', 'Скачивание минусовок…')
                        )}
                        {progress.phase === 'verifying' && t('verifying_archive', 'Проверка целостности…')}
                        {progress.phase === 'extracting' && t('extracting_archive', 'Распаковка архива…')}
                    </span>
                    <span>
                        {progress.percent}%
                        {progress.totalBytes > 0 && progress.phase === 'downloading'
                            ? ` (${formatBytesMb(progress.bytesReceived)} / ${formatBytesMb(progress.totalBytes)}${formatSpeed(progress.speedBytesPerSec)})`
                            : ''}
                    </span>
                </div>
                <div className="w-full h-1.5 bg-[var(--surface-card)] rounded-full overflow-hidden">
                    <div
                        className="h-full w-full bg-accent origin-left transition-transform duration-200"
                        style={{ transform: `scaleX(${ratio})` }}
                    />
                </div>
            </div>
        );
    };

    return (
        <div className="p-4 flex flex-col gap-3">
            {/* Hymnal main row (>= 48px) */}
            <div className="min-h-[48px] flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-xl bg-[var(--surface-well)] flex items-center justify-center shrink-0 text-stone-300 overflow-hidden">
                        {hymnal.coverImageUrl ? (
                            <img src={hymnal.coverImageUrl} alt={hymnal.name} className="w-full h-full object-cover" />
                        ) : (
                            <CustomHymnalIcon className="w-5 h-5" />
                        )}
                    </div>
                    <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-stone-100 truncate">
                            {hymnal.name}
                        </p>
                        <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
                            {formatHymnCount(hymnal.itemCount)} · {originLabel}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    {lyricsUpdate && onUpdateLyrics && (
                        <Button
                            size="xs"
                            variant="primary"
                            disabled={isUpdatingLyrics}
                            onClick={() => onUpdateLyrics(lyricsUpdate)}
                            className="shadow-none"
                            leftIcon={isUpdatingLyrics
                                ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                : <RefreshCw className="w-3.5 h-3.5" />}
                        >
                            {t('hymnal_update_lyrics', 'Обновить тексты')}
                        </Button>
                    )}

                    {!hymnal.isBuiltIn && (
                        <IconButton
                            icon={<Trash2 className="w-3.5 h-3.5" />}
                            size="xs"
                            variant="danger"
                            className="border-0 shadow-none bg-red-500/15 hover:bg-red-500/25 text-red-400 hover:text-red-300"
                            label={t('delete', 'Удалить сборник')}
                            onClick={() => onRemoveHymnal(hymnal)}
                        />
                    )}

                    <Switch
                        checked={isEnabled}
                        onChange={(checked) => onToggleEnabled(hymnal, checked)}
                        aria-label={hymnal.name}
                    />
                </div>
            </div>

            {/* Audio tracks block (Minus / Plus) — two-line info, custom vinyl icons, >= 48px */}
            {audioPacks.length > 0 && audioAvailable && (
                <div className="bg-[var(--surface-well)] rounded-xl divide-y divide-stone-800/70 overflow-hidden">
                    {audioPacks.map((pack) => {
                        const variant = pack.variant ?? 'minus';
                        const key = getAudioPackStorageKey(pack.hymnalId, variant);
                        const installed = installedMap[key];
                        const sizeLabel = installed
                            ? formatBytesMb(installed.bytesOnDisk)
                            : `~${formatBytesMb(pack.sizeBytes)}`;
                        const trackCount = installed ? installed.trackCount : pack.trackCount;

                        return (
                            <div
                                key={key}
                                className="p-3 min-h-[48px] flex items-center justify-between gap-3 flex-wrap"
                            >
                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                    <div className="w-9 h-9 rounded-lg bg-[var(--surface-card)] flex items-center justify-center shrink-0">
                                        {variant === 'plus'
                                            ? <CustomVinylPlusIcon className="w-4 h-4 text-amber-400" />
                                            : <CustomVinylMinusIcon className="w-4 h-4 text-accent" />}
                                    </div>
                                    <div className="min-w-0 flex flex-col">
                                        <span className="text-xs font-bold text-stone-100 leading-tight">
                                            {variant === 'plus'
                                                ? t('audio_variant_plus_pack', 'Плюсовки')
                                                : t('audio_variant_minus_pack', 'Минусовки')}
                                        </span>
                                        <div className="flex items-center gap-2.5 text-xs text-stone-500 tabular-nums mt-0.5">
                                            <span>{sizeLabel}</span>
                                            <span className="inline-flex items-center gap-1">
                                                <CustomHymnStackIcon className="w-3.5 h-3.5" />
                                                {trackCount}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    {renderPackActions(pack)}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {audioPacks.map(renderProgress)}
        </div>
    );
});

HymnalSettingsRow.displayName = 'HymnalSettingsRow';
