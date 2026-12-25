import { TFunction } from 'i18next';
import { db } from '@/core/db';
import { IPresentationFile } from '@/core/types';
import { toast } from '@/core/utils/toast';
import { EktpService } from '../services/ektpService';
import { clonePresentationWithAudio, deleteAudioScopesForPresentation } from '../services/presentationCloneService';

async function attachPresentationToService(
    newId: string,
    activeServiceId: string | null,
    setActiveService: (id: string) => Promise<void>,
    setActivePresentation: (id: string) => Promise<void>
): Promise<void> {
    if (!activeServiceId) return;
    const service = await db.serviceFiles.get(activeServiceId);
    if (service) {
        await db.serviceFiles.update(activeServiceId, {
            presentationIds: [...service.presentationIds, newId]
        });
        await setActiveService(activeServiceId);
        await setActivePresentation(newId);
    }
}

export async function exportPresentationPackage(id: string, t: TFunction): Promise<void> {
    try {
        const pres = await db.presentationFiles.get(id);
        if (!pres) return;

        const { blob } = await EktpService.pack(pres.id);

        if ('showSaveFilePicker' in window) {
            try {
                const handle = await window.showSaveFilePicker?.({
                    suggestedName: `${pres.name}.mrtp`,
                    types: [{ description: 'Mirato Presentation Package', accept: { 'application/zip': ['.mrtp', '.ektp'] } }]
                });
                if (handle) {
                    const writable = await handle.createWritable();
                    await writable.write(blob);
                    await writable.close();
                    await db.presentationFiles.update(id, { fileHandle: handle });
                    toast.success(t('export_success', 'Presentation exported'), t('file_saved_to_disk', 'File saved to disk'));
                    return;
                }
            } catch (err: unknown) {
                if ((err as { name?: string })?.name === 'AbortError') return;
            }
        }
        EktpService.download(blob, pres.name);
    } catch (error) {
        console.error('Export failed:', error);
        toast.error(t('export_error', 'Export failed'));
    }
}

export async function importPresentationPackage(params: {
    activeServiceId: string | null;
    setActiveService: (id: string) => Promise<void>;
    setActivePresentation: (id: string) => Promise<void>;
    t: TFunction;
}): Promise<void> {
    const { activeServiceId, setActiveService, setActivePresentation, t } = params;
    try {
        const handles = await window.showOpenFilePicker?.({
            types: [{
                description: 'Presentation or PowerPoint',
                accept: { 'application/zip': ['.mrtp', '.ektp', '.pptx'] }
            }],
            multiple: false
        });
        const handle = handles?.[0];
        if (!handle) return;

        const file = await handle.getFile();
        const lowerName = file.name.toLowerCase();

        if (lowerName.endsWith('.mrtp') || lowerName.endsWith('.ektp')) {
            const presentationId = await EktpService.unpack(file);
            const presentation = await db.presentationFiles.get(presentationId);

            if (presentation) {
                const newId = `imported-${crypto.randomUUID()}`;
                const cloned = await clonePresentationWithAudio(presentationId, {
                    id: newId,
                    serviceId: activeServiceId || undefined,
                    updatedAt: new Date(),
                    fileHandle: handle
                });
                if (cloned) {
                    // Clean up the fresh unpacked orphan if it wasn't already owned by a service or library bin
                    if (!presentation.serviceId && !presentation.binId) {
                        await deleteAudioScopesForPresentation(presentationId);
                        await db.presentationFiles.delete(presentationId);
                    }
                    await attachPresentationToService(newId, activeServiceId, setActiveService, setActivePresentation);
                }
            }
            toast.success(t('import_success_ektp', 'Presentation imported'), t('ready_to_present', 'Ready to use in your workflow'));
        } else if (file.name.endsWith('.pptx')) {
            const { PptxImportService } = await import('@/features/presenter/services/PptxImportService.ts');
            const presentation: IPresentationFile = await PptxImportService.convert(file);
            const newId = `imported-pptx-${crypto.randomUUID()}`;

            await db.presentationFiles.add({
                ...presentation,
                id: newId,
                serviceId: activeServiceId || undefined,
                updatedAt: new Date(),
                fileHandle: handle
            });
            await attachPresentationToService(newId, activeServiceId, setActiveService, setActivePresentation);
            toast.success(t('import_success_pptx', 'PowerPoint presentation imported'));
        }
    } catch (error) {
        console.error('Import failed:', error);
        toast.error(t('import_error', 'Import failed'));
    }
}
