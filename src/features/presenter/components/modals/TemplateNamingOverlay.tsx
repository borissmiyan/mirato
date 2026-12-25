import React from 'react';
import { useTranslation } from 'react-i18next';
import { ITemplate, IBlock } from '@/core/types';
import DropdownSelector from '@/shared/ui/DropdownSelector';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Input';

interface NamingTemplateOverlayProps {
  isDev: boolean;
  isRu: boolean;
  allBlocks: IBlock[];
  namingTargetTemplate: ITemplate | null;
  newName: string;
  setNewName: (v: string) => void;
  newNameRu: string;
  setNewNameRu: (v: string) => void;
  targetBlockId: string | undefined;
  setTargetBlockId: (v: string | undefined) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

export const NamingTemplateOverlay: React.FC<NamingTemplateOverlayProps> = ({
  isDev,
  isRu,
  allBlocks,
  namingTargetTemplate,
  newName,
  setNewName,
  newNameRu,
  setNewNameRu,
  targetBlockId,
  setTargetBlockId,
  onCancel,
  onConfirm,
}) => {
  const { t } = useTranslation();

  return (
    <div className="absolute inset-0 z-100 flex items-center justify-center bg-black/50 backdrop-blur-md animate-apple-modal">
      <div className="bg-stone-900 border border-white/10 rounded-3xl w-full max-w-sm p-6 shadow-2xl">
        <h3 className="text-sm font-black text-white uppercase tracking-wider mb-4">
          {namingTargetTemplate ? t('name_layout') : t('name_template')}
        </h3>
        <div className="space-y-3">
          <Input
            autoFocus
            size="sm"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onConfirm();
              if (e.key === 'Escape') onCancel();
            }}
            placeholder={`${t('common:name')}...`}
          />
          {isDev && (
            <Input
              size="sm"
              value={newNameRu}
              onChange={(e) => setNewNameRu(e.target.value)}
              placeholder={`${t('common:name')} (RU)...`}
            />
          )}
          <div>
            <label className="text-[9px] font-bold uppercase tracking-wider text-stone-500 mb-1.5 block">
              {t('select_block_category')}
            </label>
            <DropdownSelector
              value={targetBlockId || ''}
              onChange={(val) => setTargetBlockId(val || undefined)}
              options={[
                { value: '', label: t('no_block') },
                ...allBlocks.map(b => ({
                  value: b.id,
                  label: `${b.icon} ${isRu ? b.nameRu : b.name}`
                }))
              ]}
              size="sm"
            />
          </div>
        </div>
        <div className="flex gap-3 mt-6">
          <Button variant="secondary" size="sm" className="flex-1 justify-center" onClick={onCancel}>
            {t('cancel')}
          </Button>
          <Button
            variant="primary"
            size="sm"
            className="flex-1 justify-center"
            onClick={onConfirm}
            disabled={!newName.trim()}
          >
            {t('save')}
          </Button>
        </div>
      </div>
    </div>
  );
};
