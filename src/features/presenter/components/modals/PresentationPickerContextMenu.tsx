import React from 'react';
import { useTranslation } from 'react-i18next';
import { Edit2, Copy, Download, Trash2 } from 'lucide-react';
import { db } from '@/core/db';
import { IPresentationFile } from '@/core/types';
import { useModalStore, ModalType } from '@/core/store/modalStore';
import ContextMenu, { ContextMenuItem } from '@/shared/ui/ContextMenu';
import { getUniquePresentationName } from '@/core/utils/nameUtils';
import { GraceLibExportService } from '@/features/presenter/services/GraceLibExportService';
import { clonePresentationWithAudio, deleteAudioScopesForPresentation } from '@/features/presenter/services/presentationCloneService';

export interface PresentationContextMenuState {
    x: number;
    y: number;
    presentation: IPresentationFile;
}

interface PresentationPickerContextMenuProps {
    contextMenu: PresentationContextMenuState | null;
    selectedPresentationId: string | null;
    onClearSelection: () => void;
    onClose: () => void;
}

export const PresentationPickerContextMenu: React.FC<PresentationPickerContextMenuProps> = ({
    contextMenu,
    selectedPresentationId,
    onClearSelection,
    onClose,
}) => {
    const { t } = useTranslation();
    const openModal = useModalStore(s => s.openModal);

    if (!contextMenu) return null;

    return (
        <ContextMenu x={contextMenu.x} y={contextMenu.y} onClose={onClose}>
            <ContextMenuItem
                icon={<Edit2 className="w-3 h-3" />}
                label={t('rename', 'Rename')}
                onClick={() => {
                    openModal(ModalType.PROMPT, {
                        title: t('rename_presentation', 'New name:'),
                        defaultValue: contextMenu.presentation.name,
                        onSelection: (newName: string | null) => {
                            if (newName) {
                                db.presentationFiles.update(contextMenu.presentation.id, { name: newName });
                            }
                        }
                    });
                    onClose();
                }}
            />
            <ContextMenuItem
                icon={<Copy className="w-3 h-3" />}
                label={t('duplicate', 'Duplicate')}
                onClick={async () => {
                    const original = await db.presentationFiles.get(contextMenu.presentation.id);
                    if (original) {
                        const newName = await getUniquePresentationName(original.name);
                        const now = new Date();
                        await clonePresentationWithAudio(original.id, {
                            name: newName,
                            createdAt: now,
                            updatedAt: now,
                            lastOpened: now,
                        });
                    }
                    onClose();
                }}
            />
            <ContextMenuItem
                icon={<Download className="w-3 h-3" />}
                label={t('export', 'Export')}
                onClick={() => {
                    GraceLibExportService.exportItem(
                        contextMenu.presentation.id,
                        'presentation',
                        contextMenu.presentation.name
                    );
                    onClose();
                }}
            />
            <div className="h-px bg-white/5 my-1 mx-2" />
            <ContextMenuItem
                icon={<Trash2 className="w-3 h-3" />}
                label={t('delete', 'Delete')}
                danger
                onClick={() => {
                    openModal(ModalType.CONFIRM, {
                        title: t('confirm_delete', 'Confirm Delete'),
                        message: t('confirm_remove_presentation', 'Remove this presentation from library?'),
                        variant: 'danger',
                        onSelection: async (confirmed: boolean) => {
                            if (confirmed) {
                                await deleteAudioScopesForPresentation(contextMenu.presentation.id);
                                await db.presentationFiles.delete(contextMenu.presentation.id);
                                if (selectedPresentationId === contextMenu.presentation.id) {
                                    onClearSelection();
                                }
                            }
                        }
                    });
                    onClose();
                }}
            />
        </ContextMenu>
    );
};
