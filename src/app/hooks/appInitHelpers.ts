import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { db } from '@/core/db';
import { hymnLibraryService } from '@/features/hymns/services/hymnLibraryService';
import { toast } from 'sonner';
import i18n from '@/core/i18n';
import { useModalStore, ModalType } from '@/core/store/modalStore';

export async function restorePersistedPresentationState(setProgress: (progress: number) => void): Promise<void> {
    const {
        activeServiceId,
        activePresentationId,
        selectedPresentationId,
        previewSlideId: persistedPreviewSlideId,
        setActiveService,
        setActivePresentation,
        activeService,
        activePresentation,
        selectedPresentation,
    } = usePresentationStore.getState();

    if (activeServiceId && !activeService) {
        await setActiveService(activeServiceId, activePresentationId);
    } else if (activePresentationId && !activePresentation) {
        await setActivePresentation(activePresentationId);
    }
    setProgress(92);

    const afterRestore = usePresentationStore.getState();
    if (persistedPreviewSlideId && afterRestore.activePresentation?.slides?.some(s => s.id === persistedPreviewSlideId)) {
        usePresentationStore.setState({
            previewSlideId: persistedPreviewSlideId,
            selectedSlideIds: [persistedPreviewSlideId],
        });
    }
    setProgress(95);

    if (selectedPresentationId && !selectedPresentation && selectedPresentationId !== afterRestore.activePresentationId) {
        const { setPreviewSlide } = usePresentationStore.getState();
        const previewSlideId = usePresentationStore.getState().previewSlideId;
        setPreviewSlide(previewSlideId, selectedPresentationId);
    }
}

export async function seedDevFullHymnsIfNeeded(setProgress: (progress: number) => void): Promise<void> {
    if (!import.meta.env.DEV || import.meta.env.MODE === 'test') return;

    const fullServiceName = 'Гимны Надежды (1–385)';
    const pilotServiceName = 'Гимны Надежды (пилот 67–74)';
    const seedVersion = 'full-385-v2';
    const installedVersion = localStorage.getItem('dev-full-hymns-ver');
    const existingFull = await db.serviceFiles
        .filter(s => s.name === fullServiceName)
        .first();

    if (existingFull && installedVersion === seedVersion) return;

    try {
        const oldPilot = await db.serviceFiles
            .filter(s => s.name === pilotServiceName)
            .first();
        if (oldPilot) {
            await db.audioScopes.where('presentationId').anyOf(oldPilot.presentationIds).delete();
            await db.presentationFiles.where('id').anyOf(oldPilot.presentationIds).delete();
            await db.serviceFiles.delete(oldPilot.id);
        }
        if (existingFull) {
            await db.audioScopes.where('presentationId').anyOf(existingFull.presentationIds).delete();
            await db.presentationFiles.where('id').anyOf(existingFull.presentationIds).delete();
            await db.serviceFiles.delete(existingFull.id);
        }

        const res = await fetch(`/__dev-hymns-full.mrt?v=${seedVersion}`);
        if (res.ok) {
            const blob = await res.blob();
            const { EktService } = await import('@/features/presenter/services/ektService');
            const pending = await EktService.prepareImport(blob, (info) => {
                if (info.total > 0) {
                    const frac = info.current / info.total;
                    const pct = info.phase === 'media'
                        ? Math.round(70 + frac * 15)
                        : Math.round(85 + frac * 12);
                    setProgress(Math.min(98, pct));
                }
            });
            const importedId = await EktService.commitImport(
                pending,
                pending.conflict ? 'replace' : 'create_new'
            );
            localStorage.setItem('dev-full-hymns-ver', seedVersion);
            if (!usePresentationStore.getState().activeServiceId) {
                await usePresentationStore.getState().setActiveService(importedId);
            }
        }
    } catch (seedErr) {
        console.warn('[DevFullHymns] Failed to auto-import 1-385 .mrt service:', seedErr);
    }
}

export function startBackgroundHymnLibrarySync(): void {
    hymnLibraryService.syncFileSystemHymnals()
        .then(({ orphanScopeIds }) => {
            // Pre-warm lightweight in-memory hymn index (~2-3 MB) so opening HymnPickerModal is instant
            import('@/features/hymns/services/hymnIndexCache')
                .then(({ ensureHymnIndexLoaded }) => ensureHymnIndexLoaded())
                .catch(() => {});
            if (orphanScopeIds.length > 0) {
                toast.warning(i18n.t('hymns.sync.orphan_scopes_warning', {
                    count: orphanScopeIds.length,
                }), {
                    duration: 8000,
                    description: i18n.t('hymns.sync.orphan_scopes_description'),
                    action: {
                        label: i18n.t('hymns.sync.view_orphans_btn'),
                        onClick: () => useModalStore.getState().openModal(ModalType.ORPHAN_AUDIO_SCOPES),
                    },
                });
            }
        })
        .catch(e => console.warn('[HymnSync] Background hymnal sync failed:', e));
}
