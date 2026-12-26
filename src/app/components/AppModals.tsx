import React, { Suspense, lazy, useCallback, useMemo } from 'react';
import { useModalStore, ModalType } from '@/core/store/modalStore';

// audit-ignore: app root modal registry mounting feature modal
const SettingsModal = lazy(() => import('@/features/settings/components/SettingsModal'));
// audit-ignore: app root modal registry mounting feature modal
const QuickSearchModal = lazy(() => import('@/features/search/components/QuickSearchModal'));
// audit-ignore: app root modal registry mounting feature modal
const CustomizationPanel = lazy(() => import('@/features/presenter/components/slide-properties/CustomizationPanel'));
// audit-ignore: app root modal registry mounting feature modal
const BibleSelectionModal = lazy(() => import('@/features/presenter/components/modals/BibleSelectionModal'));
// audit-ignore: app root modal registry mounting feature modal
const TemplatePickerModal = lazy(() => import('@/features/presenter/components/modals/TemplatePickerModal'));
// audit-ignore: app root modal registry mounting feature modal
const AudioPickerModal = lazy(() => import('@/features/presenter/components/modals/AudioPickerModal'));
// audit-ignore: app root modal registry mounting feature modal
const AudioConflictModal = lazy(() => import('@/features/presenter/components/modals/AudioConflictModal'));
// audit-ignore: app root modal registry mounting feature modal
const SaveNestedConfirmModal = lazy(() => import('@/features/presenter/components/modals/SaveNestedConfirmModal'));
// audit-ignore: app root modal registry mounting feature modal
const PresentationImportModal = lazy(() => import('@/features/presenter/components/modals/PresentationImportModal'));
// audit-ignore: app root modal registry mounting feature modal
const PresentationPickerModal = lazy(() => import('@/features/presenter/components/modals/PresentationPickerModal'));
// audit-ignore: app root modal registry mounting feature modal
const HymnPickerModal = lazy(() => import('@/features/presenter/components/modals/HymnPickerModal'));
// audit-ignore: app root modal registry mounting feature modal
const BackgroundCropModal = lazy(() =>
    import('@/features/presenter/components/slide-properties/BackgroundCropModal').then((m) => ({ default: m.BackgroundCropModal }))
);
// audit-ignore: app root modal registry mounting feature modal
const HymnalModalsManager = lazy(() =>
    import('@/features/hymns/components/HymnalModals').then((m) => ({ default: m.HymnalModalsManager }))
);
// audit-ignore: app root modal registry mounting feature modal
const CanvasQuickActionsModal = lazy(() =>
    import('@/features/presenter/components/slide-editor/modals/CanvasQuickActionsModal').then((m) => ({ default: m.CanvasQuickActionsModal }))
);

interface AppModalsProps {
    settingsOpen: boolean;
    setSettingsOpen: (open: boolean) => void;
    searchOpen: boolean;
    setSearchOpen: (open: boolean) => void;
}

/**
 * Registry component for global app modals.
 * All modals are lazily code-split via React.lazy and unmounted immediately when closed
 * to minimize RAM usage, DOM nodes, and idle Dexie subscriptions on low-end PCs.
 */
export const AppModals: React.FC<AppModalsProps> = ({
    settingsOpen,
    setSettingsOpen,
    searchOpen,
    setSearchOpen
}) => {
    const stack = useModalStore((s) => s.stack);
    const openIds = useMemo(() => new Set(stack.map((m) => m.id)), [stack]);

    const handleCloseSettings = useCallback(() => setSettingsOpen(false), [setSettingsOpen]);
    const handleCloseSearch = useCallback(() => setSearchOpen(false), [setSearchOpen]);

    return (
        <Suspense fallback={null}>
            {/* Context/Feature Modals — mounted strictly while open */}
            {openIds.has(ModalType.CUSTOMIZATION) && <CustomizationPanel />}
            {openIds.has(ModalType.BIBLE_SELECTION) && <BibleSelectionModal />}
            {openIds.has(ModalType.TEMPLATE_PICKER) && <TemplatePickerModal />}
            {openIds.has(ModalType.AUDIO_PICKER) && <AudioPickerModal />}
            {openIds.has(ModalType.AUDIO_CONFLICT) && <AudioConflictModal />}
            {openIds.has(ModalType.SAVE_NESTED_CONFIRM) && <SaveNestedConfirmModal />}
            {openIds.has(ModalType.PRESENTATION_IMPORTER) && <PresentationImportModal />}
            {openIds.has(ModalType.PRESENTATION_PICKER) && <PresentationPickerModal />}
            {openIds.has(ModalType.HYMN_PICKER) && <HymnPickerModal />}
            {openIds.has(ModalType.IMAGE_CROP) && <BackgroundCropModal />}

            {/* Self-triggered managers (lazy-loaded chunks) */}
            <HymnalModalsManager />
            <CanvasQuickActionsModal />

            {/* Global Overlays — mounted strictly while open */}
            {settingsOpen && <SettingsModal isOpen={settingsOpen} onClose={handleCloseSettings} />}
            {searchOpen && <QuickSearchModal isOpen={searchOpen} onClose={handleCloseSearch} />}
        </Suspense>
    );
};
