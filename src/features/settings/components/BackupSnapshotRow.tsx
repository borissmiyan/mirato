import React from 'react';
import { useTranslation } from 'react-i18next';
import { ArchiveRestore, Copy, FolderOpen, Loader2, Share2, Trash2 } from 'lucide-react';
import type { BackupSnapshotMeta } from '@/core/services/autoBackupService';
import { Button, IconButton } from '@/shared/ui';

export function formatBackupBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} Б`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

export function formatBackupDate(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString();
}

interface BackupSnapshotRowProps {
    snapshot: BackupSnapshotMeta;
    isBusy: boolean;
    isRestoring: boolean;
    onRestore: (snapshot: BackupSnapshotMeta) => void;
    onCopy: (snapshot: BackupSnapshotMeta) => void;
    onShare: (snapshot: BackupSnapshotMeta) => void;
    onReveal: (snapshot: BackupSnapshotMeta) => void;
    onDelete: (snapshot: BackupSnapshotMeta) => void;
}

const BackupSnapshotRowComponent: React.FC<BackupSnapshotRowProps> = ({
    snapshot,
    isBusy,
    isRestoring,
    onRestore,
    onCopy,
    onShare,
    onReveal,
    onDelete,
}) => {
    const { t } = useTranslation();

    return (
        <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-[var(--surface-well)] border border-white/5 hover:border-white/10 transition-colors">
            <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-stone-100 truncate">
                    {formatBackupDate(snapshot.createdAt)}
                </div>
                <div className="text-[11px] text-stone-400 tabular-nums mt-0.5 flex items-center gap-1.5 flex-wrap">
                    <span>
                        {snapshot.presentationsCount} {t('presentations_short', 'през.')}
                    </span>
                    <span className="text-stone-600">·</span>
                    <span>
                        {snapshot.servicesCount} {t('services_short', 'служ.')}
                    </span>
                    {snapshot.audioScopesCount > 0 && (
                        <>
                            <span className="text-stone-600">·</span>
                            <span>
                                {snapshot.audioScopesCount} {t('audio_short', 'аудио')}
                            </span>
                        </>
                    )}
                    <span className="text-stone-600">·</span>
                    <span>{formatBackupBytes(snapshot.size)}</span>
                </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
                <Button
                    variant="secondary"
                    size="xs"
                    disabled={isBusy}
                    onClick={() => onRestore(snapshot)}
                    leftIcon={
                        isRestoring
                            ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            : <ArchiveRestore className="w-3.5 h-3.5" />
                    }
                    className="h-7 px-2.5"
                >
                    {t('restore', 'Восстановить')}
                </Button>

                <IconButton
                    icon={<Copy className="w-3.5 h-3.5" />}
                    label={t('copy_backup_file', 'Скопировать файл в буфер обмена')}
                    variant="ghost"
                    size="xs"
                    disabled={isBusy}
                    onClick={() => onCopy(snapshot)}
                />

                <IconButton
                    icon={<Share2 className="w-3.5 h-3.5" />}
                    label={t('share_backup', 'Поделиться')}
                    variant="ghost"
                    size="xs"
                    disabled={isBusy}
                    onClick={() => onShare(snapshot)}
                />

                <IconButton
                    icon={<FolderOpen className="w-3.5 h-3.5" />}
                    label={t('reveal_backup_in_folder', 'Показать файл в папке')}
                    variant="ghost"
                    size="xs"
                    disabled={isBusy}
                    onClick={() => onReveal(snapshot)}
                />

                <IconButton
                    icon={<Trash2 className="w-3.5 h-3.5 text-red-400" />}
                    label={t('delete_backup', 'Удалить бэкап')}
                    variant="ghost"
                    size="xs"
                    disabled={isBusy}
                    onClick={() => onDelete(snapshot)}
                />
            </div>
        </div>
    );
};

export const BackupSnapshotRow = React.memo(BackupSnapshotRowComponent);
