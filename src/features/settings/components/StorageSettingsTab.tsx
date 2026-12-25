import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { db } from '@/core/db';
import { AlertCircle, Trash2, Info, HardDrive, Loader2, RotateCcw, Sparkles } from 'lucide-react';
import { useModalStore, ModalType } from '@/core/store/modalStore';
import { Button } from '@/shared/ui';
import { StorageOptimizationService } from '@/core/services/StorageOptimizationService';
import { IpcService } from '@/core/services/ipcService';
import { toast } from '@/core/utils/toast';
import { MANUAL_DB_RESET_FLAG } from '@/core/services/autoBackupService';
import { StorageBackupSection } from './StorageBackupSection';

const StorageSettingsTab: React.FC = () => {
    const { t } = useTranslation();
    const openModal = useModalStore((state) => state.openModal);
    const [isOptimizing, setIsOptimizing] = useState(false);
    const [isClearingCache, setIsClearingCache] = useState(false);
    const [isRestoring, setIsRestoring] = useState(false);
    const [optimizeStatus, setOptimizeStatus] = useState<string | null>(null);
    const [restoreStatus, setRestoreStatus] = useState<string | null>(null);

    const handleOptimizeStorage = async () => {
        openModal(ModalType.CONFIRM, {
            title: t('optimize_storage', 'Оптимизация хранилища'),
            message: t(
                'optimize_storage_confirm',
                'Очистить неиспользуемые медиа, удалить старые видео, перенести аудио на диск и сжать картинки в WebP 2K? Это освободит память и ускорит приложение.',
            ),
            onSelection: async (confirmed: boolean) => {
                if (!confirmed) return;
                setIsOptimizing(true);
                try {
                    const stats = await StorageOptimizationService.optimizeDatabase((step) => {
                        setOptimizeStatus(step);
                    });
                    const mbSaved = (stats.bytesSaved / (1024 * 1024)).toFixed(1);
                    toast.success(
                        t('optimize_success_title', 'Хранилище оптимизировано'),
                        t('optimize_success', {
                            defaultValue:
                                'Удалено видео: {{videosDeleted}}, сирот: {{orphansDeleted}}, сжато фото: {{imagesCompressed}}, перенесено аудио: {{audiosMigrated}}. Освобождено: ~{{mbSaved}} МБ.',
                            videosDeleted: stats.videosDeleted,
                            orphansDeleted: stats.orphansDeleted,
                            imagesCompressed: stats.imagesCompressed,
                            audiosMigrated: stats.audiosMigrated,
                            mbSaved,
                        }),
                    );
                } catch (err: unknown) {
                    console.error('Storage optimization error:', err);
                    const msg = err instanceof Error ? err.message : String(err);
                    toast.error(t('optimize_error', 'Ошибка при оптимизации хранилища: ') + msg);
                } finally {
                    setIsOptimizing(false);
                    setOptimizeStatus(null);
                }
            },
        });
    };

    const handleClearAppCache = async () => {
        openModal(ModalType.CONFIRM, {
            title: t('clear_cache_title', 'Очистить кэш приложения?'),
            message: t(
                'clear_cache_desc',
                'Будут очищены временные файлы Chromium, кэш скомпилированного кода и сетевые данные. Это безопасно и может устранить сбои отображения.',
            ),
            onSelection: async (confirmed: boolean) => {
                if (!confirmed) return;
                setIsClearingCache(true);
                try {
                    const res = await IpcService.clearAppCache();
                    if (res?.success) {
                        toast.success(t('cache_cleared', 'Кэш успешно очищен'));
                    } else {
                        toast.error(res?.error || t('cache_clear_failed', 'Не удалось очистить кэш'));
                    }
                } catch (err: unknown) {
                    const msg = err instanceof Error ? err.message : String(err);
                    toast.error(msg || t('cache_clear_failed', 'Ошибка при очистке кэша'));
                } finally {
                    setIsClearingCache(false);
                }
            },
        });
    };

    const handleRestoreMedia = async () => {
        openModal(ModalType.CONFIRM, {
            title: t('restore_media_title', 'Восстановить медиафайлы?'),
            message: t(
                'restore_media_confirm',
                'Поиск отсутствующих медиафайлов (фото, фоны, видео) в локальных папках приложения, архивах импорта и презентациях EKTP / PPTX. Это поможет вернуть слайды, если файлы были случайно удалены.',
            ),
            onSelection: async (confirmed: boolean) => {
                if (!confirmed) return;
                setIsRestoring(true);
                setRestoreStatus(t('scanning_media', 'Поиск медиафайлов…'));
                try {
                    const { MediaRestorationService } = await import('@/core/services/MediaRestorationService');
                    const stats = await MediaRestorationService.restoreMissingMedia(undefined, (status) => {
                        setRestoreStatus(status);
                    });
                    if (stats.restored > 0) {
                        toast.success(
                            t('restore_success_title', 'Медиа восстановлены'),
                            t('restore_success_desc', {
                                defaultValue: 'Восстановлено: {{restored}} из {{missing}} отсутствующих файлов.',
                                restored: stats.restored,
                                missing: stats.missing,
                            }),
                        );
                    } else if (stats.missing === 0) {
                        toast.success(t('no_missing_media', 'Все медиафайлы на месте, отсутствующих не обнаружено.'));
                    } else {
                        toast.warning(
                            t('restore_partial_title', 'Файлы не найдены'),
                            t('restore_partial_desc', {
                                defaultValue: 'Не удалось автоматически восстановить {{missing}} файлов из локальных архивов.',
                                missing: stats.missing,
                            }),
                        );
                    }
                } catch (err: unknown) {
                    console.error('Media restoration failed:', err);
                    const msg = err instanceof Error ? err.message : String(err);
                    toast.error(t('restore_error', 'Ошибка при восстановлении медиа: ') + msg);
                } finally {
                    setIsRestoring(false);
                    setRestoreStatus(null);
                }
            },
        });
    };

    const handleReset = () => {
        openModal(ModalType.CONFIRM, {
            title: t('reset_database_title'),
            message: t('reset_database_confirm'),
            variant: 'danger',
            confirmLabel: t('reset'),
            onSelection: async (confirmed: boolean) => {
                if (confirmed) {
                    localStorage.setItem(MANUAL_DB_RESET_FLAG, 'true');
                    await db.delete();
                    window.location.reload();
                }
            },
        });
    };

    return (
        <div className="space-y-4">
            {/* Storage Optimization Card */}
            <section className="bg-[var(--surface-card)] rounded-xl p-5 space-y-4">
                <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-lg bg-[var(--surface-well)] flex items-center justify-center text-accent shrink-0">
                        <HardDrive className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm font-bold text-stone-100 leading-tight">
                                {t('optimize_storage_title', 'Очистка и оптимизация хранилища')}
                            </h3>
                            <span className="px-2 py-0.5 rounded bg-[var(--surface-well)] text-[10px] font-bold uppercase text-stone-300">
                                WebP 2K
                            </span>
                            <span className="px-2 py-0.5 rounded bg-[var(--surface-well)] text-[10px] font-bold uppercase text-stone-300">
                                Audio AAC
                            </span>
                        </div>
                        <p className="text-xs text-stone-400 mt-1.5 leading-relaxed">
                            {t(
                                'optimize_storage_desc',
                                'Удаляет неиспользуемые медиа, переносит видео и аудиофайлы на диск с аппаратным сжатием, сжимает картинки в WebP 2K и освобождает системный кэш.',
                            )}
                        </p>
                    </div>
                </div>

                <div className="pt-3 border-t border-stone-800/80 flex flex-wrap items-center justify-end gap-2.5">
                    {IpcService.isElectron() && (
                        <Button
                            size="sm"
                            variant="secondary"
                            onClick={handleRestoreMedia}
                            disabled={isRestoring || isOptimizing}
                            className="h-9 px-3.5 border-0 bg-[var(--surface-card-hover)] hover:bg-[var(--surface-card-active)] gap-2"
                        >
                            {isRestoring ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                                <RotateCcw className="w-3.5 h-3.5 text-stone-300" />
                            )}
                            <span>{isRestoring ? (restoreStatus || t('restoring', 'Восстановление…')) : t('restore_media', 'Восстановить медиа')}</span>
                        </Button>
                    )}
                    {IpcService.isElectron() && (
                        <Button
                            size="sm"
                            variant="secondary"
                            onClick={handleClearAppCache}
                            disabled={isClearingCache || isRestoring || isOptimizing}
                            className="h-9 px-3.5 border-0 bg-[var(--surface-card-hover)] hover:bg-[var(--surface-card-active)] gap-2"
                        >
                            {isClearingCache ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                                <Trash2 className="w-3.5 h-3.5 text-stone-400" />
                            )}
                            <span>{isClearingCache ? t('clearing', 'Очистка…') : t('clear_cache', 'Очистить кэш')}</span>
                        </Button>
                    )}
                    <Button
                        size="sm"
                        variant="primary"
                        onClick={handleOptimizeStorage}
                        disabled={isOptimizing || isRestoring}
                        className="h-9 px-4 gap-2"
                    >
                        {isOptimizing ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                            <Sparkles className="w-3.5 h-3.5" />
                        )}
                        <span>{isOptimizing ? (optimizeStatus || t('optimizing', 'Оптимизация…')) : t('optimize_now', 'Оптимизировать')}</span>
                    </Button>
                </div>
            </section>

            {/* Auto-Backups & Disaster Recovery */}
            <StorageBackupSection />

            {/* Solid Matte Danger Zone */}
            <section className="bg-[var(--surface-card)] border border-red-900/40 rounded-xl p-5 space-y-4">
                <div className="flex items-start justify-between gap-4 flex-wrap sm:flex-nowrap">
                    <div className="flex items-start gap-3">
                        <div className="w-9 h-9 rounded-lg bg-red-950/60 flex items-center justify-center text-red-400 shrink-0">
                            <AlertCircle className="w-4 h-4" />
                        </div>
                        <div className="max-w-md">
                            <h3 className="text-sm font-bold text-red-200 leading-tight">{t('danger_zone')}</h3>
                            <p className="text-xs text-stone-400 mt-1 leading-relaxed">
                                {t('reset_database_desc')}
                            </p>
                        </div>
                    </div>

                    <Button
                        size="sm"
                        variant="danger"
                        onClick={handleReset}
                        className="h-9 px-4 gap-2 shrink-0"
                    >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{t('reset_database')}</span>
                    </Button>
                </div>

                <div className="p-3 bg-[var(--surface-well)] rounded-lg flex items-center gap-2.5">
                    <Info className="w-4 h-4 text-red-400 shrink-0" />
                    <p className="text-xs text-stone-400">
                        {t('data_reset_warning')}
                    </p>
                </div>
            </section>
        </div>
    );
};

export default StorageSettingsTab;
