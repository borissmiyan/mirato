import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/core/utils/toast';
import { usePresenterStore } from '@/features/presenter/store/presenterStore';
import { useShallow } from 'zustand/react/shallow';
import { IpcService } from '@/core/services/ipcService';
import { ILogoGroup } from '@/core/types';
import {
    fetchNewFolderLogos,
    importLogosFromDirectory,
    importSingleLogoFile,
    removeLogoFromGroupInStore,
} from './logoImportHelpers';

export const useLogoSettings = () => {
    const { t } = useTranslation();
    const {
        settings, addCustomLogo, removeCustomLogo, setActiveLogo,
        addLogoGroup, removeLogoGroup, addLogosToGroup, moveLogoToGroup
    } = usePresenterStore(useShallow(state => ({
        settings: state.settings,
        addCustomLogo: state.addCustomLogo,
        removeCustomLogo: state.removeCustomLogo,
        setActiveLogo: state.setActiveLogo,
        addLogoGroup: state.addLogoGroup,
        removeLogoGroup: state.removeLogoGroup,
        addLogosToGroup: state.addLogosToGroup,
        moveLogoToGroup: state.moveLogoToGroup
    })));

    const [isImporting, setIsImporting] = useState(false);
    const [showCreateGroup, setShowCreateGroup] = useState(false);
    const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
    const [importTargetGroupId, setImportTargetGroupId] = useState<string | null>(null);

    const activeLogoId = settings.logo.activeLogoId;
    const customGroups = settings.logo.customGroups ?? [];

    const handleSelectFile = async (groupId?: string) => {
        if (!IpcService.isElectron()) {
            console.error('LogoSettings: Electron is not available');
            return;
        }
        try {
            const newLogo = await importSingleLogoFile(
                t('select_logo_title', 'Select Church Logo'),
                groupId
            );
            if (!newLogo) return;
            if (groupId) addLogosToGroup([newLogo], groupId);
            else addCustomLogo(newLogo);
        } catch (err) {
            console.error('LogoSettings: selectFile failed:', err);
            toast.error(t('error', 'Error'), t('logo_upload_failed', 'Failed to upload logo'));
        }
    };

    const handleImportFolder = async (groupId?: string) => {
        if (!IpcService.isElectron()) return;
        setIsImporting(true);
        setImportTargetGroupId(groupId ?? null);
        try {
            const folderPath = await IpcService.selectFolder();
            if (folderPath) {
                const dbLogos = await importLogosFromDirectory(folderPath);
                if (groupId) {
                    addLogosToGroup(dbLogos, groupId);
                } else {
                    const folderName = folderPath.split('/').pop() || 'Imported';
                    const groupIdNew = crypto.randomUUID();
                    const newGroup: ILogoGroup = {
                        id: groupIdNew,
                        name: folderName,
                        nameRu: folderName,
                        logos: dbLogos.map(l => ({ ...l, groupId: groupIdNew })),
                        isUserCreated: true,
                        folderPath,
                    };
                    addLogoGroup(newGroup);
                }
            }
        } finally {
            setIsImporting(false);
            setImportTargetGroupId(null);
        }
    };

    const handleRefreshFolder = async (group: ILogoGroup) => {
        if (!group.folderPath || !IpcService.isElectron()) return;
        setIsImporting(true);
        try {
            const dbLogos = await fetchNewFolderLogos(group);
            if (dbLogos.length > 0) {
                addLogosToGroup(dbLogos, group.id);
            }
        } finally {
            setIsImporting(false);
        }
    };

    const handleCreateGroup = (name: string) => {
        const newGroup: ILogoGroup = {
            id: crypto.randomUUID(),
            name,
            nameRu: name,
            logos: [],
            isUserCreated: true,
        };
        addLogoGroup(newGroup);
        setShowCreateGroup(false);
    };

    const toggleCollapse = (groupId: string) => {
        setCollapsedGroups(prev => {
            const next = new Set(prev);
            if (next.has(groupId)) next.delete(groupId);
            else next.add(groupId);
            return next;
        });
    };

    const handleRemoveFromGroup = (logoId: string, groupId: string) => {
        removeLogoFromGroupInStore(logoId, groupId);
    };

    return {
        t, settings, activeLogoId, customGroups,
        isImporting, showCreateGroup, collapsedGroups, importTargetGroupId,
        setShowCreateGroup, handleSelectFile, handleImportFolder, handleRefreshFolder,
        handleCreateGroup, toggleCollapse, handleRemoveFromGroup,
        removeCustomLogo, setActiveLogo, moveLogoToGroup, removeLogoGroup,
    };
};
