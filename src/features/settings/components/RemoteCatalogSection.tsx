import React from 'react';
import { useTranslation } from 'react-i18next';
import {
    CloudDownload,
    Loader2,
    X,
    Globe,
} from 'lucide-react';
import { Button } from '@/shared/ui';
import { formatBytesMb } from '@/features/hymns/services/hymnalAudioCatalog';
import type { RemoteHymnalCatalogEntry } from '@/features/hymns/services/hymnalRemoteCatalog';
import type { LyricsPackProgress } from './useHymnalRemoteCatalog';

interface RemoteCatalogSectionProps {
    isAvailable: boolean;
    availableToDownload: RemoteHymnalCatalogEntry[];
    progressMap: Record<string, LyricsPackProgress>;
    searchQuery: string;
    onDownloadLyrics: (entry: RemoteHymnalCatalogEntry) => void;
    onCancelDownload: (hymnalId: string) => void;
}

/**
 * Renders downloadable hymnals discovered in remote `catalog.json` ONLY when
 * there are new hymnals available to download (zero empty chrome otherwise).
 */
export const RemoteCatalogSection: React.FC<RemoteCatalogSectionProps> = React.memo(({
    isAvailable,
    availableToDownload,
    progressMap,
    searchQuery,
    onDownloadLyrics,
    onCancelDownload,
}) => {
    const { t } = useTranslation();

    if (!isAvailable) return null;

    const q = searchQuery.trim().toLowerCase();
    const filtered = q
        ? availableToDownload.filter(h =>
            `${h.name} ${h.language} ${h.publisher ?? ''}`.toLowerCase().includes(q)
        )
        : availableToDownload;

    if (filtered.length === 0) return null;

    return (
        <section className="space-y-2.5">
            <div className="p-3 min-h-[48px] rounded-xl bg-[var(--surface-panel)] flex items-center gap-2.5 text-sm font-bold text-stone-100">
                <Globe className="w-4 h-4 text-accent shrink-0" />
                <span>{t('hymnal_remote_available_title', 'Доступно для загрузки')}</span>
                <span className="text-xs font-semibold text-accent tabular-nums">
                    +{filtered.length}
                </span>
            </div>

            <div className="bg-[var(--surface-card)] rounded-xl divide-y divide-stone-800/70 overflow-hidden">
                {filtered.map((entry) => {
                    const packId = `lyrics:${entry.id}`;
                    const progress = progressMap[packId];
                    const isBusy = Boolean(
                        progress && (progress.phase === 'downloading' || progress.phase === 'verifying' || progress.phase === 'extracting')
                    );
                    const ratio = Math.max(0.04, Math.min(1, (progress?.percent ?? 0) / 100));

                    return (
                        <div
                            key={entry.id}
                            className="p-4 min-h-[48px] flex flex-col gap-3"
                        >
                            <div className="flex items-center justify-between gap-3 flex-wrap">
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="text-sm font-bold text-stone-100 truncate">{entry.name}</span>
                                        <span className="text-[11px] font-semibold text-stone-500">
                                            {entry.language.toUpperCase()}
                                        </span>
                                    </div>
                                    <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
                                        {entry.hymnCount > 0 ? `${entry.hymnCount} · ` : ''}
                                        {entry.lyricsPack?.sizeBytes ? `~${formatBytesMb(entry.lyricsPack.sizeBytes)}` : 'MRTA'}
                                        {entry.publisher ? ` · ${entry.publisher}` : ''}
                                    </p>
                                </div>

                                {isBusy ? (
                                    <Button
                                        size="xs"
                                        variant="secondary"
                                        onClick={() => onCancelDownload(entry.id)}
                                        className="border-0 shadow-none bg-[var(--surface-well)] hover:bg-[var(--surface-card-hover)] text-stone-200"
                                        leftIcon={<X className="w-3.5 h-3.5" />}
                                    >
                                        {t('cancel', 'Отмена')}
                                    </Button>
                                ) : (
                                    <Button
                                        size="xs"
                                        variant="primary"
                                        onClick={() => onDownloadLyrics(entry)}
                                        className="shadow-none"
                                        leftIcon={<CloudDownload className="w-3.5 h-3.5" />}
                                    >
                                        {t('download', 'Скачать')}
                                    </Button>
                                )}
                            </div>

                            {isBusy && progress && (
                                <div className="space-y-1.5">
                                    <div className="flex items-center justify-between text-[11px] font-medium text-accent tabular-nums">
                                        <span className="flex items-center gap-1.5">
                                            <Loader2 className="w-3 h-3 animate-spin" />
                                            {progress.phase === 'downloading' && t('downloading_hymnal', 'Скачивание сборника…')}
                                            {progress.phase === 'verifying' && t('verifying_archive', 'Проверка целостности…')}
                                            {progress.phase === 'extracting' && t('extracting_archive', 'Распаковка архива…')}
                                        </span>
                                        <span>{progress.percent}%</span>
                                    </div>
                                    <div className="w-full h-1.5 bg-[var(--surface-well)] rounded-full overflow-hidden">
                                        <div
                                            className="h-full w-full bg-accent origin-left transition-transform duration-200"
                                            style={{ transform: `scaleX(${ratio})` }}
                                        />
                                    </div>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </section>
    );
});

RemoteCatalogSection.displayName = 'RemoteCatalogSection';
