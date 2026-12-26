import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db';
import { X, Plus, Check, Download } from 'lucide-react';
import { CustomServiceIcon } from '@/shared/ui';
import { useTranslation } from 'react-i18next';
import { useModalStore, ModalType } from '@/core/store/modalStore';
import { IServiceFile } from '@/core/types';
import { toast } from '@/core/utils/toast';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Input';
import { SearchInput } from '@/shared/ui/SearchInput';
import { ServiceContextMenu } from './ServiceContextMenu';
import {
  computeServicePickerPosition,
  createServiceInDb,
  exportServiceFile,
  importServiceFile,
} from './servicePickerActions';
import { deleteAudioScopesForPresentation } from '@/features/presenter/services/presentationCloneService';
import { ServicePickerItem } from './ServicePickerItem';

interface ServicePickerProps {
  currentServiceId: string | null;
  onSelect: (serviceId: string) => void;
  onClose: () => void;
  triggerRect?: DOMRect | null;
  onServiceCreated?: (serviceId: string) => void;
}

const ServicePicker: React.FC<ServicePickerProps> = ({
  currentServiceId,
  onSelect,
  onClose,
  triggerRect,
  onServiceCreated,
}) => {
  const { t, i18n } = useTranslation();
  const openModal = useModalStore((s) => s.openModal);
  const [search, setSearch] = useState('');
  const [addingNew, setAddingNew] = useState(false);
  const [newName, setNewName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    service: IServiceFile;
  } | null>(null);
  const isRu = i18n.language?.substring(0, 2) === 'ru';

  const liveServices = useLiveQuery(() => db.serviceFiles.orderBy('updatedAt').reverse().toArray());
  const services = useMemo(() => liveServices || [], [liveServices]);

  const filteredServices = useMemo(() => {
    if (!search) return services;
    const q = search.toLowerCase();
    return services.filter(
      (s) => s.name.toLowerCase().includes(q) || (s.nameRu && s.nameRu.toLowerCase().includes(q))
    );
  }, [services, search]);

  const position = useMemo(
    () => computeServicePickerPosition(triggerRect, filteredServices, isRu),
    [triggerRect, filteredServices, isRu]
  );

  const handleCreateService = async () => {
    if (!newName.trim()) {
      setAddingNew(false);
      return;
    }

    const serviceId = await createServiceInDb(newName);
    setNewName('');
    setAddingNew(false);
    if (onServiceCreated) onServiceCreated(serviceId);
  };

  const handleCancelAddNew = () => {
    setAddingNew(false);
    setNewName('');
  };

  const handleRenameService = async (id: string) => {
    if (!renameValue.trim()) {
      setRenamingId(null);
      return;
    }
    await db.serviceFiles.update(id, { name: renameValue, nameRu: renameValue });
    setRenamingId(null);
    setRenameValue('');
  };

  const handleDeleteService = async (id: string) => {
    openModal(ModalType.CONFIRM, {
      title: t('confirm_delete', 'Confirm Delete'),
      message: t('confirm_delete_service', 'Delete this service and all its presentations?'),
      variant: 'danger',
      onSelection: async (confirmed: boolean) => {
        if (confirmed) {
          const service = await db.serviceFiles.get(id);
          if (service) {
            const presIds = new Set<string>(service.presentationIds || []);
            if (service.masterPresentationId) presIds.add(service.masterPresentationId);
            await db.transaction('rw', [db.serviceFiles, db.presentationFiles, db.audioScopes], async () => {
              for (const presId of presIds) {
                await deleteAudioScopesForPresentation(presId);
                await db.presentationFiles.delete(presId);
              }
              await db.serviceFiles.delete(id);
            });
          }
          toast.success(t('service_deleted', 'Service deleted'));
        }
      },
    });
  };

  const handleExportService = (id: string) => exportServiceFile(id, t);

  const handleImportService = () =>
    importServiceFile({ t, openModal, onServiceCreated, onClose });

  return createPortal(
    <div className="fixed inset-0 z-9999 pointer-events-none">
      <button
        type="button"
        aria-label={t('close_menu', 'Close menu')}
        className="absolute inset-0 w-full h-full bg-transparent border-0 cursor-default pointer-events-auto"
        onClick={onClose}
      />

      <div
        className="absolute bg-stone-900 border border-white/10 rounded-xl shadow-2xl flex flex-col max-h-[520px] overflow-hidden animate-in fade-in zoom-in-95 duration-150 pointer-events-auto"
        style={position}
      >
        {/* Header */}
        <div className="p-3 border-b border-white/5 flex items-center justify-between bg-stone-950/40">
          <h3 className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">
            {t('services', 'Services')}
          </h3>
          <div className="flex items-center gap-1">
            {!addingNew && (
              <Button
                size="xs"
                square
                variant="ghost"
                onClick={() => setAddingNew(true)}
                title={t('new_service', 'New Service')}
              >
                <Plus className="w-3.5 h-3.5" />
              </Button>
            )}
            <Button
              size="xs"
              square
              variant="ghost"
              onClick={onClose}
              title={t('close_menu', 'Close menu')}
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        {/* Search */}
        <div className="p-2 border-b border-white/5 bg-stone-950/20">
          <SearchInput
            size="xs"
            autoFocus
            placeholder={t('search_services', 'Search services...')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch('')}
          />
        </div>

        {/* New Service Inline Input */}
        {addingNew && (
          <div className="p-2 border-b border-white/5 bg-stone-950/10">
            <div className="flex items-center gap-2 animate-in slide-in-from-top-2 duration-200">
              <Input
                size="xs"
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreateService();
                  if (e.key === 'Escape') handleCancelAddNew();
                }}
                placeholder={t('service_name', 'Service Name...')}
                className="flex-1"
              />
              <Button size="xs" square variant="primary" onClick={handleCreateService} title={t('create', 'Create')}>
                <Check className="w-3.5 h-3.5" />
              </Button>
              <Button size="xs" square variant="ghost" onClick={handleCancelAddNew} title={t('cancel', 'Cancel')}>
                <X className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        )}

        {/* Services List */}
        <div className="flex-1 overflow-y-auto no-scrollbar p-1.5 flex flex-col gap-0.5 min-h-[120px] min-h-0">
          {liveServices === undefined ? null : filteredServices.length === 0 ? (
            <div className="py-8 flex flex-col items-center justify-center gap-2.5">
              <CustomServiceIcon className="w-8 h-8 text-stone-500/60" />
              <p className="text-xs font-medium text-stone-500 tracking-tight">
                {search ? t('no_results', 'No results') : t('no_services', 'No services yet')}
              </p>
            </div>
          ) : (
            filteredServices.map((service) => (
              <div key={service.id}>
                <ServicePickerItem
                  service={service}
                  isCurrent={currentServiceId === service.id}
                  isRu={isRu}
                  isRenaming={renamingId === service.id}
                  renameValue={renameValue}
                  onRenameValueChange={setRenameValue}
                  onSaveRename={() => handleRenameService(service.id)}
                  onCancelRename={() => setRenamingId(null)}
                  onSelect={() => {
                    onSelect(service.id);
                    onClose();
                  }}
                  onStartRename={() => {
                    setRenamingId(service.id);
                    setRenameValue(service.name);
                  }}
                  onExport={() => handleExportService(service.id)}
                  onDelete={() => handleDeleteService(service.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setContextMenu({ x: e.clientX, y: e.clientY, service });
                  }}
                />
              </div>
            ))
          )}
        </div>

        {/* Footer: Import */}
        <div className="p-2 border-t border-white/5 bg-stone-950/40 shrink-0">
          <Button
            size="sm"
            variant="ghost"
            className="w-full text-xs font-bold uppercase tracking-wider"
            leftIcon={<Download className="w-4 h-4" />}
            onClick={handleImportService}
          >
            {t('import_service', 'Import Service (.ekt)')}
          </Button>
        </div>

        {contextMenu && (
          <ServiceContextMenu
            contextMenu={contextMenu}
            onClose={() => setContextMenu(null)}
            setRenamingId={setRenamingId}
            setRenameValue={setRenameValue}
            handleExportService={handleExportService}
            handleDeleteService={handleDeleteService}
          />
        )}
      </div>
    </div>,
    document.body
  );
};

export default ServicePicker;
