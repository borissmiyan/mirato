import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { db } from '@/core/db';
import { toast } from '@/core/utils/toast';
import { usePresentationStore } from '../store/presentationStore';
import {
    exportPresentationPackage,
    importPresentationPackage,
} from './presentationManagementUtils';

export const usePresentationManagement = (activeServiceId: string | null) => {
    const { t } = useTranslation();
    const {
        createPresentation,
        renamePresentation,
        setActiveService,
        setActivePresentation
    } = usePresentationStore(
        useShallow(s => ({
            createPresentation: s.createPresentation,
            renamePresentation: s.renamePresentation,
            setActiveService: s.setActiveService,
            setActivePresentation: s.setActivePresentation,
        }))
    );

    const handleCreatePresentation = async (name: string) => {
        if (!activeServiceId || !name.trim()) return;
        await createPresentation(name.trim(), { serviceId: activeServiceId, isMaster: false });
    };

    const handleRenamePresentation = async (id: string, newName: string) => {
        if (!newName.trim()) return;
        await renamePresentation(id, newName.trim());
    };

    const handleAddTag = async (presentationId: string, newTag: string) => {
        const trimmed = newTag.trim();
        if (!trimmed) return;
        const pres = await db.presentationFiles.get(presentationId);
        if (pres) {
            const currentTags = pres.tags || [];
            if (currentTags.some(tag => tag.toLowerCase() === trimmed.toLowerCase())) {
                toast.error(t('tag_exists', 'Tag already exists'));
                return;
            }
            await db.presentationFiles.update(presentationId, { tags: [...currentTags, trimmed] });
        }
    };

    const handleRemoveTag = async (presentationId: string, tagToRemove: string) => {
        const pres = await db.presentationFiles.get(presentationId);
        if (pres) {
            const updated = (pres.tags || []).filter(tag => tag !== tagToRemove);
            await db.presentationFiles.update(presentationId, { tags: updated });
        }
    };

    const handleToggleStar = async (presentationId: string) => {
        const pres = await db.presentationFiles.get(presentationId);
        if (pres) {
            await db.presentationFiles.update(presentationId, { isStarred: !pres.isStarred });
        }
    };

    const handleExportPresentation = async (id: string) => {
        await exportPresentationPackage(id, t);
    };

    const handleImportPresentation = async () => {
        await importPresentationPackage({
            activeServiceId,
            setActiveService,
            setActivePresentation,
            t,
        });
    };

    return {
        handleCreatePresentation,
        handleRenamePresentation,
        handleAddTag,
        handleRemoveTag,
        handleToggleStar,
        handleExportPresentation,
        handleImportPresentation,
    };
};
