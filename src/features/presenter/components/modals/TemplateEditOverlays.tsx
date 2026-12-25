import React from 'react';
import { useTranslation } from 'react-i18next';
import { ITemplate, IBlock } from '@/core/types';
import DropdownSelector from '@/shared/ui/DropdownSelector';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Input';

interface EditTemplatePropertiesOverlayProps {
  isRu: boolean;
  allBlocks: IBlock[];
  editName: string;
  setEditName: (v: string) => void;
  editNameRu: string;
  setEditNameRu: (v: string) => void;
  editId: string;
  setEditId: (v: string) => void;
  editBackgroundColor: string;
  setEditBackgroundColor: (v: string) => void;
  editCategoryId: string | undefined;
  setEditCategoryId: (v: string | undefined) => void;
  onCancel: () => void;
  onSave: () => void;
}

export const EditTemplatePropertiesOverlay: React.FC<EditTemplatePropertiesOverlayProps> = ({
  isRu,
  allBlocks,
  editName,
  setEditName,
  editNameRu,
  setEditNameRu,
  editId,
  setEditId,
  editBackgroundColor,
  setEditBackgroundColor,
  editCategoryId,
  setEditCategoryId,
  onCancel,
  onSave,
}) => {
  const { t } = useTranslation();

  return (
    <div className="absolute inset-0 z-100 flex items-center justify-center bg-black/50 backdrop-blur-md animate-apple-modal">
      <div className="bg-stone-900 border border-white/10 rounded-3xl w-full max-w-sm p-6 shadow-2xl">
        <h3 className="text-sm font-black text-white uppercase tracking-wider mb-4">
          {t('edit_properties')}
        </h3>
        <div className="space-y-4">
          <div>
            <label className="text-[9px] font-bold uppercase tracking-wider text-stone-500 mb-1.5 block">
              {t('template_name')}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <Input
                autoFocus
                size="sm"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder={t('common:name')}
              />
              <Input
                size="sm"
                value={editNameRu}
                onChange={(e) => setEditNameRu(e.target.value)}
                placeholder={`${t('common:name')} (RU)`}
              />
            </div>
          </div>
          <div>
            <label className="text-[9px] font-bold uppercase tracking-wider text-stone-500 mb-1.5 block">
              {t('template_id')}
            </label>
            <Input
              size="sm"
              value={editId}
              onChange={(e) => setEditId(e.target.value)}
              className="font-sans tabular-nums text-xs text-stone-400"
              placeholder="template-id"
            />
          </div>
          <div className="flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <label className="text-[9px] font-bold uppercase tracking-wider text-stone-500 mb-1.5 block">
                {t('category')}
              </label>
              <DropdownSelector
                value={editCategoryId || ''}
                onChange={(val) => setEditCategoryId(val || undefined)}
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
            <div className="shrink-0">
              <label className="text-[9px] font-bold uppercase tracking-wider text-stone-500 mb-1.5 block">
                {t('background')}
              </label>
              <div className="flex items-center gap-2 bg-black/40 border border-white/10 rounded-xl p-1.5 min-h-[40px]">
                <input
                  type="color"
                  value={editBackgroundColor}
                  onChange={(e) => setEditBackgroundColor(e.target.value)}
                  className="w-7 h-7 rounded-xl border-0 bg-transparent cursor-pointer overflow-hidden p-0"
                />
                <span className="text-[10px] font-sans tabular-nums text-stone-400 pr-1">
                  {editBackgroundColor.toUpperCase()}
                </span>
              </div>
            </div>
          </div>
        </div>
        <div className="flex gap-3 mt-6">
          <Button variant="secondary" size="sm" className="flex-1 justify-center" onClick={onCancel}>
            {t('cancel')}
          </Button>
          <Button variant="primary" size="sm" className="flex-1 justify-center" onClick={onSave}>
            {t('save')}
          </Button>
        </div>
      </div>
    </div>
  );
};

interface EditLayoutPropertiesOverlayProps {
  isRu: boolean;
  allBlocks: IBlock[];
  allTemplates: ITemplate[];
  parentTemplateId: string;
  editName: string;
  setEditName: (v: string) => void;
  editNameRu: string;
  setEditNameRu: (v: string) => void;
  editCategoryId: string | undefined;
  setEditCategoryId: (v: string | undefined) => void;
  editParentTemplateId: string | undefined;
  setEditParentTemplateId: (v: string | undefined) => void;
  onCancel: () => void;
  onSave: () => void;
}

export const EditLayoutPropertiesOverlay: React.FC<EditLayoutPropertiesOverlayProps> = ({
  isRu,
  allBlocks,
  allTemplates,
  parentTemplateId,
  editName,
  setEditName,
  editNameRu,
  setEditNameRu,
  editCategoryId,
  setEditCategoryId,
  editParentTemplateId,
  setEditParentTemplateId,
  onCancel,
  onSave,
}) => {
  const { t } = useTranslation();

  return (
    <div className="absolute inset-0 z-100 flex items-center justify-center bg-black/50 backdrop-blur-md animate-apple-modal">
      <div className="bg-stone-900 border border-white/10 rounded-3xl w-full max-w-sm p-6 shadow-2xl">
        <h3 className="text-sm font-black text-white uppercase tracking-wider mb-4">
          {t('edit_layout')}
        </h3>
        <div className="space-y-3">
          <Input
            autoFocus
            size="sm"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') onSave(); }}
            placeholder={t('common:name')}
          />
          <Input
            size="sm"
            value={editNameRu}
            onChange={(e) => setEditNameRu(e.target.value)}
            placeholder={`${t('common:name')} (RU)`}
          />
          <div>
            <label className="text-[9px] font-bold uppercase tracking-wider text-stone-500 mb-1.5 block">
              {t('select_block_category')}
            </label>
            <DropdownSelector
              value={editCategoryId || ''}
              onChange={(val) => setEditCategoryId(val || undefined)}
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
          <div>
            <label className="text-[9px] font-bold uppercase tracking-wider text-stone-500 mb-1.5 block">
              {t('move_layout_to_template')}
            </label>
            <DropdownSelector
              value={editParentTemplateId || parentTemplateId}
              onChange={(val) => setEditParentTemplateId(val)}
              options={allTemplates.filter(tmpl => tmpl.id !== 'blank-dark').map(tmpl => ({
                value: tmpl.id,
                label: `${isRu ? tmpl.nameRu : tmpl.name}${tmpl.id === parentTemplateId ? ' ●' : ''}`
              }))}
              size="sm"
            />
          </div>
        </div>
        <div className="flex gap-3 mt-6">
          <Button variant="secondary" size="sm" className="flex-1 justify-center" onClick={onCancel}>
            {t('cancel')}
          </Button>
          <Button variant="primary" size="sm" className="flex-1 justify-center" onClick={onSave}>
            {t('save')}
          </Button>
        </div>
      </div>
    </div>
  );
};
