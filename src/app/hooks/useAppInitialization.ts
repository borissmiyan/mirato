import { useEffect } from 'react';
import { IpcService } from '@/core/services/ipcService';
import { EktmpService } from '@/features/presenter/services/ektmpService';
import { useLoadingStore } from '@/core/store/loadingStore';
import { db } from '@/core/db';
import { hymnThemeService } from '@/features/hymns/services/hymnThemeService';
import { ErrorLoggingService } from '@/core/services/errorLoggingService';
import {
    restorePersistedPresentationState,
    seedDevFullHymnsIfNeeded,
    startBackgroundHymnLibrarySync,
} from './appInitHelpers';

/**
 * Hook to handle application-level initialization logic.
 * Seeds templates, initializes store state from persisted IDs, and syncs theme.
 * Reports progress to the global LoadingScreen.
 */
export function useAppInitialization(themeAccent: string) {
    const setPhase = useLoadingStore(s => s.setPhase);
    const setProgress = useLoadingStore(s => s.setProgress);
    const setLoaded = useLoadingStore(s => s.setLoaded);

    useEffect(() => {
        const performInit = async () => {
            try {
                // Phase 1: Database Initialization
                setPhase('database');
                setProgress(10);
                await db.waitForFullReady();
                setProgress(25);

                // Phase 1.5: Disaster Recovery — auto-restore from latest non-empty backup if IndexedDB was reset on upgrade
                const { AutoBackupService } = await import('@/core/services/autoBackupService');
                const recovered = await AutoBackupService.autoRecoverIfEmpty();
                if (recovered && (recovered.servicesCount > 0 || recovered.presentationsCount > 0)) {
                    const { toast } = await import('@/core/utils/toast');
                    toast.success(
                        'Данные восстановлены из резервной копии',
                        `${recovered.presentationsCount} презентаций, ${recovered.servicesCount} служений`
                    );
                }
                setProgress(30);

                // Phase 2: Template Seeding
                setPhase('templates');
                if (IpcService.isElectron()) {
                    await IpcService.templates.seedBundled();
                }
                setProgress(50);
                await EktmpService.syncFileSystemTemplates();
                setProgress(70);

                // Phase 3: Font Warming
                setPhase('fonts');
                await document.fonts.ready;
                setProgress(85);

                // Extra tick for smooth UI transition
                await new Promise(r => setTimeout(r, 300));

                // Phase 4: Store State Restoration
                await restorePersistedPresentationState(setProgress);

                // Phase 5: Hymn Theme Init (fast) — full hymnal filesystem sync runs in background
                await hymnThemeService.initializeDefaultTheme();

                // Dev-only: auto-import full 385-hymn .mrt service on Electron localhost
                await seedDevFullHymnsIfNeeded(setProgress);

                // Phase 6: Maintenance (Log Rotation - 30 days & Auto Disaster Recovery Backup)
                ErrorLoggingService.clearOldLogs(30).catch(e => console.warn('[ErrorLogs] Rotation failed:', e));
                import('@/core/services/autoBackupService').then(({ AutoBackupService }) => {
                    AutoBackupService.runScheduledBackup().catch(e => console.warn('[AutoBackup] Check failed:', e));
                });

                // Final Step: Complete — enter app immediately, sync hymnals reactively in background
                setPhase('ready');
                setProgress(100);
                setTimeout(() => setLoaded(true), 300);

                // Background Hymn Library Sync (non-blocking; Dexie useLiveQuery updates UI as hymnals load)
                startBackgroundHymnLibrarySync();
            } catch (err) {
                await recoverFromCorruption(err);
            } finally {
                setLoaded(true);
            }
        };

        const recoverFromCorruption = async (err: unknown) => {
            console.error('Application initialization failed:', err);
            try {
                const [{ toast }, { default: i18n }, { AutoBackupService }] = await Promise.all([
                    import('@/core/utils/toast'),
                    import('@/core/i18n'),
                    import('@/core/services/autoBackupService'),
                ]);
                toast.error(
                    i18n.t('db_init_error_title', 'Database initialization error'),
                    i18n.t('db_init_error_desc', 'Attempting to recover from local backup.')
                );

                if (!db.isOpen()) {
                    try {
                        await db.open();
                    } catch (reopenErr) {
                        console.error('[DB Recovery] Reopen failed:', reopenErr);
                    }
                }

                if (db.isOpen()) {
                    const recovered = await AutoBackupService.autoRecoverIfEmpty();
                    if (recovered && (recovered.servicesCount > 0 || recovered.presentationsCount > 0)) {
                        toast.success(
                            i18n.t('backup_recovered_title', 'Data restored from backup'),
                            `${recovered.presentationsCount} / ${recovered.servicesCount}`
                        );
                    }
                } else {
                    const snapshots = await AutoBackupService.listSnapshots().catch(() => []);
                    if (snapshots.length > 0) {
                        toast.info(
                            i18n.t('backup_available_title', 'Local backups are available'),
                            i18n.t('backup_available_desc', 'Open Settings -> Backups to restore your data.')
                        );
                    }
                }
            } catch (recoveryErr) {
                console.error('[DB Recovery] Recovery handler failed:', recoveryErr);
            }
        };

        performInit();
    }, [setPhase, setProgress, setLoaded]);

    // Sync theme accent to the document (immediate)
    useEffect(() => {
        document.documentElement.setAttribute('data-theme', themeAccent);
    }, [themeAccent]);
}
