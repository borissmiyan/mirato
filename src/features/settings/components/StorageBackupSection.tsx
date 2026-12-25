import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FolderOpen, History, Loader2, Save, Upload } from 'lucide-react';
import { AutoBackupService, BackupSnapshotMeta } from '@/core/services/autoBackupService';
import { IpcService } from '@/core/services/ipcService';
import { ModalType, useModalStore } from '@/core/store/modalStore';
import { toast } from '@/core/utils/toast';
import { Button } from '@/shared/ui';
import { BackupSnapshotRow, formatBackupBytes, formatBackupDate } from './BackupSnapshotRow';

export const StorageBackupSection: React.FC = () => {
    const { t } = useTranslation();
    const openModal = useModalStore((s) => s.openModal);
    const [snapshots, setSnapshots] = useState<BackupSnapshotMeta[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [isCreating, setIsCreating] = useState(false);
    const [isImporting, setIsImporting] = useState(false);
    const [restoringFile, setRestoringFile] = useState<string | null>(null);

    const loadSnapshots = useCallback(async () => {
        if (!IpcService.isElectron()) return;
        setIsLoading(true);
        try {
            const list = await AutoBackupService.listSnapshots();
            setSnapshots(list.filter((s) => s.servicesCount > 0 || s.presentationsCount > 0));
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        loadSnapshots();
    }, [loadSnapshots]);

    const totalSize = useMemo(
        () => snapshots.reduce((sum, s) => sum + s.size, 0),
        [snapshots]
    );

    const isBusy = isCreating || isImporting || restoringFile !== null;

    const handleCreateNow = useCallback(async () => {
        setIsCreating(true);
        try {
            const ok = await AutoBackupService.createSnapshot();
            if (ok) {
                toast.success(t('backup_created_success', 'Резервная копия создана'));
                await loadSnapshots();
            } else {
                toast.warning(t('backup_skipped_empty', 'Нет пользовательских презентаций для резервного копирования'));
            }
        } finally {
            setIsCreating(false);
        }
    }, [loadSnapshots, t]);

    const handleImportFile = useCallback(async () => {
        setIsImporting(true);
        try {
            const { canceled, result } = await AutoBackupService.importSnapshotFromDialog();
            if (canceled || !result) return;
            toast.success(
                t('restore_backup_success', 'Данные восстановлены'),
                t('restore_backup_summary', {
                    defaultValue: 'Восстановлено {{presentations}} презентаций и {{services}} служений.',
                    presentations: result.presentationsCount,
                    services: result.servicesCount,
                })
            );
            window.location.reload();
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : String(err);
            toast.error(t('restore_backup_failed', 'Ошибка восстановления: ') + msg);
        } finally {
            setIsImporting(false);
        }
    }, [t]);

    const handleOpenFolder = useCallback(() => {
        void AutoBackupService.openBackupsFolder();
    }, []);

    const handleRestore = useCallback((snap: BackupSnapshotMeta) => {
        openModal(ModalType.CONFIRM, {
            title: t('restore_backup_title', 'Восстановить из резервной копии?'),
            message: t('restore_backup_confirm', {
                defaultValue: 'Будет восстановлено {{presentations}} презентаций и {{services}} служений из копии от {{date}}.',
                presentations: snap.presentationsCount,
                services: snap.servicesCount,
                date: formatBackupDate(snap.createdAt),
            }),
            confirmLabel: t('restore', 'Восстановить'),
            onSelection: async (confirmed: boolean) => {
                if (!confirmed) return;
                setRestoringFile(snap.filename);
                try {
                    const res = await AutoBackupService.restoreFromSnapshotFile(snap.filename);
                    toast.success(
                        t('restore_backup_success', 'Данные восстановлены'),
                        t('restore_backup_summary', {
                            defaultValue: 'Восстановлено {{presentations}} презентаций и {{services}} служений.',
                            presentations: res.presentationsCount,
                            services: res.servicesCount,
                        })
                    );
                    window.location.reload();
                } catch (err: unknown) {
                    const msg = err instanceof Error ? err.message : String(err);
                    toast.error(t('restore_backup_failed', 'Ошибка восстановления: ') + msg);
                } finally {
                    setRestoringFile(null);
                }
            },
        });
    }, [openModal, t]);

    const handleCopy = useCallback(async (snap: BackupSnapshotMeta) => {
        const ok = await AutoBackupService.copySnapshotToClipboard(snap.filename);
        if (ok) {
            toast.success(t('backup_copied_success', 'Файл бэкапа скопирован в буфер обмена'));
        } else {
            toast.error(t('backup_copy_failed', 'Не удалось скопировать файл бэкапа'));
        }
    }, [t]);

    const handleShare = useCallback(async (snap: BackupSnapshotMeta) => {
        const res = await AutoBackupService.shareSnapshot(snap.filename);
        if (res.canceled) return;
        if (!res.success) {
            toast.error(t('backup_share_failed', 'Не удалось поделиться бэкапом'));
        } else if (res.mode === 'save-dialog') {
            toast.success(t('backup_exported_success', 'Копия бэкапа сохранена'));
        }
    }, [t]);

    const handleReveal = useCallback((snap: BackupSnapshotMeta) => {
        void AutoBackupService.revealSnapshot(snap.filename);
    }, []);

    const handleDelete = useCallback((snap: BackupSnapshotMeta) => {
        openModal(ModalType.CONFIRM, {
            title: t('delete_backup_title', 'Удалить резервную копию?'),
            message: t('delete_backup_confirm', {
                defaultValue: 'Копия от {{date}} ({{size}}) будет удалена с диска без возможности восстановления.',
                date: formatBackupDate(snap.createdAt),
                size: formatBackupBytes(snap.size),
            }),
            variant: 'danger',
            confirmLabel: t('delete', 'Удалить'),
            onSelection: async (confirmed: boolean) => {
                if (!confirmed) return;
                const ok = await AutoBackupService.deleteSnapshot(snap.filename);
                if (ok) {
                    toast.success(t('backup_deleted_success', 'Резервная копия удалена'));
                    await loadSnapshots();
                } else {
                    toast.error(t('backup_delete_failed', 'Не удалось удалить резервную копию'));
                }
            },
        });
    }, [loadSnapshots, openModal, t]);

    if (!IpcService.isElectron()) return null;

    return (
        <section className="bg-[var(--surface-card)] rounded-xl p-5 space-y-4">
            <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-[var(--surface-well)] flex items-center justify-center text-accent shrink-0">
                    <History className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-bold text-stone-100 leading-tight">
                            {t('auto_backups_title', 'Резервные копии данных')}
                        </h3>
                        {snapshots.length > 0 && (
                            <span className="px-2 py-0.5 rounded bg-[var(--surface-well)] text-[10px] font-bold uppercase text-stone-300 tabular-nums">
                                {snapshots.length} · {formatBackupBytes(totalSize)}
                            </span>
                        )}
                    </div>
                    <p className="text-xs text-stone-400 mt-1.5 leading-relaxed">
                        {t(
                            'auto_backups_desc',
                            'Все локальные снимки служений, презентаций и аудиодорожек. Можно восстановить, удалить, открыть в папке или сохранить копию для переноса на другой компьютер.'
                        )}
                    </p>
                </div>
            </div>

            {isLoading ? (
                <div className="flex items-center gap-2 text-xs text-stone-400 py-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{t('loading', 'Загрузка...')}</span>
                </div>
            ) : snapshots.length === 0 ? (
                <p className="text-xs text-stone-500 py-1">
                    {t('no_backups_available', 'Резервных копий пока нет. Нажмите «Создать бэкап», чтобы сохранить текущие презентации.')}
                </p>
            ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {snapshots.map((snap) => (
                        <BackupSnapshotRow
                            key={snap.filename}
                            snapshot={snap}
                            isBusy={isBusy}
                            isRestoring={restoringFile === snap.filename}
                            onRestore={handleRestore}
                            onCopy={handleCopy}
                            onShare={handleShare}
                            onReveal={handleReveal}
                            onDelete={handleDelete}
                        />
                    ))}
                </div>
            )}

            <div className="pt-3 border-t border-stone-800/80 flex flex-wrap items-center justify-end gap-2">
                <Button
                    variant="secondary"
                    size="sm"
                    disabled={isBusy}
                    onClick={handleOpenFolder}
                    leftIcon={<FolderOpen className="w-3.5 h-3.5" />}
                    className="h-9 px-3.5"
                >
                    {t('open_backups_folder', 'Открыть папку')}
                </Button>

                <Button
                    variant="secondary"
                    size="sm"
                    disabled={isBusy}
                    onClick={handleImportFile}
                    leftIcon={isImporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    className="h-9 px-3.5"
                >
                    {t('import_backup_file', 'Загрузить файл')}
                </Button>

                <Button
                    variant="primary"
                    size="sm"
                    disabled={isBusy}
                    onClick={handleCreateNow}
                    leftIcon={isCreating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    className="h-9 px-4"
                >
                    {t('create_backup_now', 'Создать бэкап')}
                </Button>
            </div>
        </section>
    );
};
