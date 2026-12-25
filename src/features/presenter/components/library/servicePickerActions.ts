import type { TFunction } from 'i18next';
import { db } from '@/core/db';
import { ModalType } from '@/core/store/modalStore';
import { IServiceFile, IPresentationFile } from '@/core/types';
import { EktService } from '../../services/ektService';
import { toast } from '@/core/utils/toast';

export const computeServicePickerPosition = (
  triggerRect: DOMRect | null | undefined,
  filteredServices: IServiceFile[],
  isRu: boolean
) => {
  if (!triggerRect) return { bottom: '16px', left: '16px', width: '340px' };
  const spacing = 8;
  const windowHeight = window.innerHeight;
  const windowWidth = window.innerWidth;
  const menuHeight = 520;
  const bottom = windowHeight - triggerRect.top + spacing;

  const maxNameLen = filteredServices.reduce((max, s) => {
    const title = isRu ? (s.nameRu || s.name) : s.name;
    return Math.max(max, title?.length || 0);
  }, 0);
  const contentWidth = Math.round(150 + maxNameLen * 8.5);
  const minWidth = Math.max(triggerRect.width, 320);
  const maxWidth = Math.min(Math.max(triggerRect.width * 2, 540), windowWidth - 32);
  const width = Math.min(Math.max(contentWidth, minWidth), maxWidth);

  let left = Math.max(16, triggerRect.left);
  if (left + width > windowWidth - 16) {
    left = Math.max(16, windowWidth - width - 16);
  }

  if (triggerRect.top < menuHeight + spacing) {
    return { top: triggerRect.bottom + spacing, left, width };
  }
  return { bottom, left, width };
};

export const createServiceInDb = async (name: string): Promise<string> => {
  const serviceId = crypto.randomUUID();
  const masterId = crypto.randomUUID();
  const now = new Date();

  const masterPres: IPresentationFile = {
    id: masterId,
    name: `${name} (Master)`,
    serviceId,
    isMaster: true,
    createdAt: now,
    updatedAt: now,
    lastOpened: now,
    slides: [],
  };
  await db.presentationFiles.add(masterPres);

  await db.serviceFiles.add({
    id: serviceId,
    name,
    nameRu: name,
    description: '',
    presentationIds: [masterId],
    masterPresentationId: masterId,
    createdAt: now,
    updatedAt: now,
    lastOpened: now,
  });

  return serviceId;
};

export const exportServiceFile = async (id: string, t: TFunction): Promise<void> => {
  try {
    const service = await db.serviceFiles.get(id);
    if (!service) return;

    const blob = await EktService.pack(id);

    if (window.showSaveFilePicker) {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: `${service.name}.mrt`,
          types: [{ description: 'Mirato Service File', accept: { 'application/zip': ['.mrt', '.ekt'] } }],
        });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        await db.serviceFiles.update(id, { fileHandle: handle });
        toast.success(t('export_success', 'Service exported'));
        return;
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    EktService.download(blob, service.name);
  } catch (error) {
    console.error('Export failed:', error);
    toast.error(t('export_error', 'Export failed'));
  }
};

export const importServiceFile = async ({
  t,
  openModal,
  onServiceCreated,
  onClose,
}: {
  t: TFunction;
  openModal: (type: ModalType, props?: Record<string, unknown>) => void;
  onServiceCreated?: (serviceId: string) => void;
  onClose: () => void;
}): Promise<void> => {
  try {
    if (!window.showOpenFilePicker) throw new Error('File System Access API not supported');
    const [handle] = await window.showOpenFilePicker({
      types: [{ description: 'Mirato Service File', accept: { 'application/zip': ['.mrt', '.ekt'] } }],
      multiple: false,
    });
    const file = await handle.getFile();
    const pending = await EktService.prepareImport(file);

    if (pending.conflict) {
      openModal(ModalType.CONFIRM, {
        title: t('import_conflict', 'Service already exists'),
        message: t('import_conflict_message', 'A service with this ID already exists. Do you want to replace it or create a copy?'),
        confirmLabel: t('replace', 'Replace'),
        cancelLabel: t('create_copy', 'Create Copy'),
        variant: 'warning',
        onSelection: async (confirmed: boolean) => {
          const resolution = confirmed ? 'replace' : 'create_new';
          const newServiceId = await EktService.commitImport(pending, resolution);
          if (onServiceCreated) onServiceCreated(newServiceId);
          toast.success(t('import_success_ekt', 'Service imported'));
          onClose();
        },
      });
    } else {
      const newServiceId = await EktService.commitImport(pending, 'create_new');
      if (onServiceCreated) onServiceCreated(newServiceId);
      toast.success(t('import_success_ekt', 'Service imported'));
      onClose();
    }
  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'AbortError') return;
    console.error('Import failed:', error);
    toast.error(t('import_error', 'Import failed'));
  }
};
