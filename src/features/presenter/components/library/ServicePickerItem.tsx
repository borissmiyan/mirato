import React from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Edit3, Trash2, Upload } from 'lucide-react';
import { CustomServiceIcon, PickerOptionCard } from '@/shared/ui';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Input';
import { cn } from '@/core/utils/cn';
import { IServiceFile } from '@/core/types';

export interface ServicePickerItemProps {
  service: IServiceFile;
  isCurrent: boolean;
  isRu: boolean;
  isRenaming: boolean;
  renameValue: string;
  onRenameValueChange: (val: string) => void;
  onSaveRename: () => void;
  onCancelRename: () => void;
  onSelect: () => void;
  onStartRename: () => void;
  onExport: () => void;
  onDelete: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
}

export const ServicePickerItem: React.FC<ServicePickerItemProps> = React.memo(({
  service,
  isCurrent,
  isRu,
  isRenaming,
  renameValue,
  onRenameValueChange,
  onSaveRename,
  onCancelRename,
  onSelect,
  onStartRename,
  onExport,
  onDelete,
  onContextMenu,
}) => {
  const { t } = useTranslation();
  const serviceTitle = isRu ? (service.nameRu || service.name) : service.name;

  if (isRenaming) {
    return (
      <div
        className={cn(
          'w-full flex items-center gap-1.5 p-2 rounded-xl border',
          isCurrent ? 'bg-accent/10 border-accent/20' : 'bg-white/5 border-white/10'
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <Input
          size="xs"
          autoFocus
          value={renameValue}
          onChange={(e) => onRenameValueChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onSaveRename();
            if (e.key === 'Escape') onCancelRename();
          }}
          className="flex-1"
        />
        <Button size="xs" square variant="ghost" onClick={onSaveRename} title={t('save', 'Save')}>
          <Check className="w-3.5 h-3.5 text-accent" />
        </Button>
      </div>
    );
  }

  return (
    <PickerOptionCard
      title={serviceTitle}
      subtitle={t('presentations_count', { count: service.presentationIds.length, defaultValue: '{{count}} presentations' })}
      leading={<CustomServiceIcon className="w-4 h-4" />}
      isActive={isCurrent}
      onClick={onSelect}
      onContextMenu={onContextMenu}
      hoverActions={
        <>
          <Button
            size="xs"
            square
            variant="ghost"
            onClick={(e) => { e.stopPropagation(); onExport(); }}
            title={t('export_service', 'Export (.ekt)')}
          >
            <Upload className="w-3.5 h-3.5 text-stone-400 hover:text-accent" />
          </Button>
          <Button
            size="xs"
            square
            variant="ghost"
            onClick={(e) => { e.stopPropagation(); onStartRename(); }}
            title={t('rename', 'Rename')}
          >
            <Edit3 className="w-3.5 h-3.5 text-stone-400" />
          </Button>
          <Button
            size="xs"
            square
            variant="ghost"
            onClick={(e) => { e.stopPropagation(); onDelete(); }}
            title={t('delete', 'Delete')}
          >
            <Trash2 className="w-3.5 h-3.5 text-stone-400 hover:text-red-400" />
          </Button>
        </>
      }
    />
  );
});

ServicePickerItem.displayName = 'ServicePickerItem';
