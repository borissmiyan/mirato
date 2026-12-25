import React from 'react';
import { useTranslation } from 'react-i18next';
import { X, Pencil, Trash2, FolderPlus } from 'lucide-react';
import { IBlock } from '@/core/types';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Input';

interface MoveBunchOverlayProps {
  isRu: boolean;
  allBlocks: IBlock[];
  onMoveBunch: (targetBId: string) => void;
  onCancel: () => void;
}

export const MoveBunchOverlay: React.FC<MoveBunchOverlayProps> = ({
  isRu,
  allBlocks,
  onMoveBunch,
  onCancel,
}) => {
  const { t } = useTranslation();

  return (
    <div className="absolute inset-0 z-100 flex items-center justify-center bg-black/50 backdrop-blur-md animate-apple-modal">
      <div className="bg-stone-900 border border-white/10 rounded-3xl w-full max-w-sm p-6 shadow-2xl">
        <h3 className="text-sm font-black text-white uppercase tracking-wider mb-4 text-center">
          {t('move_to_block')}
        </h3>
        <div className="grid grid-cols-2 gap-2 max-h-60 overflow-y-auto no-scrollbar">
          {allBlocks.map(block => (
            <button
              type="button"
              key={block.id}
              onClick={() => onMoveBunch(block.id)}
              className="px-3.5 py-3 rounded-2xl bg-white/5 hover:bg-accent/10 border border-white/5 hover:border-accent/20 transition-all text-left cursor-pointer apple-press"
            >
              <span className="text-[10px] font-black uppercase text-stone-400 hover:text-accent tracking-wider">
                {block.icon} {isRu ? block.nameRu : block.name}
              </span>
            </button>
          ))}
        </div>
        <Button
          variant="secondary"
          size="sm"
          className="w-full mt-4 justify-center"
          onClick={onCancel}
        >
          {t('cancel')}
        </Button>
      </div>
    </div>
  );
};

interface BlockManagerOverlayProps {
  isDev: boolean;
  isRu: boolean;
  allBlocks: IBlock[];
  editingBlock: IBlock | null;
  isAddingBlock: boolean;
  blockFormName: string;
  setBlockFormName: (v: string) => void;
  blockFormNameRu: string;
  setBlockFormNameRu: (v: string) => void;
  blockFormColor: string;
  setBlockFormColor: (v: string) => void;
  blockFormIcon: string;
  setBlockFormIcon: (v: string) => void;
  openBlockForm: (block?: IBlock) => void;
  saveBlock: () => void;
  requestDeleteBlock: (block: IBlock) => void;
  onClose: () => void;
  onCancelForm: () => void;
}

export const BlockManagerOverlay: React.FC<BlockManagerOverlayProps> = ({
  isDev,
  isRu,
  allBlocks,
  editingBlock,
  isAddingBlock,
  blockFormName,
  setBlockFormName,
  blockFormNameRu,
  setBlockFormNameRu,
  blockFormColor,
  setBlockFormColor,
  blockFormIcon,
  setBlockFormIcon,
  openBlockForm,
  saveBlock,
  requestDeleteBlock,
  onClose,
  onCancelForm,
}) => {
  const { t } = useTranslation();

  return (
    <div className="absolute inset-0 z-100 flex items-center justify-center bg-black/50 backdrop-blur-md animate-apple-modal">
      <div className="bg-stone-900 border border-white/10 rounded-3xl w-full max-w-md p-6 shadow-2xl max-h-[75dvh] flex flex-col">
        <div className="flex items-center justify-between mb-4 shrink-0">
          <h3 className="text-sm font-black text-white uppercase tracking-wide">
            {t('manage_blocks')}
          </h3>
          <Button
            variant="ghost"
            size="xs"
            square
            onClick={onClose}
            className="text-stone-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar space-y-2 mb-4 min-h-0">
          {allBlocks.map(block => (
            <div key={block.id} className="flex items-center gap-3 px-3.5 py-2.5 bg-white/4 rounded-2xl border border-white/5 group hover:border-white/10 transition-colors">
              <span className="text-base shrink-0">{block.icon}</span>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-white truncate">{isRu ? block.nameRu : block.name}</p>
                {isDev && <p className="text-[9px] text-stone-500 font-medium">#{block.id}</p>}
              </div>
              <div className="w-4 h-4 rounded-full shrink-0 border border-white/10" style={{ backgroundColor: block.color }} />
              <Button
                variant="ghost"
                size="xs"
                square
                onClick={() => openBlockForm(block)}
                className="opacity-0 group-hover:opacity-100 text-stone-400 hover:text-accent transition-all"
                aria-label={t('edit_block')}
              >
                <Pencil className="w-3.5 h-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="xs"
                square
                onClick={() => requestDeleteBlock(block)}
                className="opacity-0 group-hover:opacity-100 text-stone-400 hover:text-red-400 transition-all"
                aria-label={t('delete_block')}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            </div>
          ))}
        </div>

        {(isAddingBlock || editingBlock) ? (
          <div className="bg-black/30 rounded-2xl border border-white/5 p-4 space-y-3 shrink-0">
            <h4 className="text-[10px] font-black text-stone-400 uppercase tracking-wider">
              {editingBlock ? t('edit_block') : t('add_block')}
            </h4>
            <div className="flex gap-2">
              <Input
                autoFocus
                size="sm"
                value={blockFormName}
                onChange={(e) => setBlockFormName(e.target.value)}
                placeholder={t('block_name')}
                className="flex-1"
              />
              <Input
                size="sm"
                value={blockFormNameRu}
                onChange={(e) => setBlockFormNameRu(e.target.value)}
                placeholder={t('block_name_ru')}
                className="flex-1"
              />
            </div>
            <div className="flex gap-2">
              <div className="w-24">
                <label className="text-[8px] font-bold text-stone-500 uppercase mb-1 block">
                  {t('block_icon')}
                </label>
                <Input
                  size="sm"
                  value={blockFormIcon}
                  onChange={(e) => setBlockFormIcon(e.target.value)}
                  className="text-center"
                  maxLength={4}
                />
              </div>
              <div className="flex-1">
                <label className="text-[8px] font-bold text-stone-500 uppercase mb-1 block">
                  {t('block_color')}
                </label>
                <div className="flex gap-2 items-center">
                  <input
                    type="color"
                    value={blockFormColor}
                    onChange={(e) => setBlockFormColor(e.target.value)}
                    className="w-8 h-8 rounded-xl border border-white/10 cursor-pointer bg-transparent shrink-0"
                  />
                  <Input
                    size="sm"
                    value={blockFormColor}
                    onChange={(e) => setBlockFormColor(e.target.value)}
                    className="font-mono text-xs"
                  />
                </div>
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <Button variant="secondary" size="sm" className="flex-1 justify-center" onClick={onCancelForm}>
                {t('cancel')}
              </Button>
              <Button
                variant="primary"
                size="sm"
                className="flex-1 justify-center"
                onClick={saveBlock}
                disabled={!blockFormName.trim()}
              >
                {t('save')}
              </Button>
            </div>
          </div>
        ) : (
          <Button
            variant="secondary"
            size="md"
            onClick={() => openBlockForm()}
            className="w-full justify-center gap-2 border-dashed border-white/15"
          >
            <FolderPlus className="w-4 h-4 text-accent" />
            {t('add_block')}
          </Button>
        )}
      </div>
    </div>
  );
};
