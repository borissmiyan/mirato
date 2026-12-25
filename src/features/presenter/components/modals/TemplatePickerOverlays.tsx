import React from 'react';
import { ITemplate, IBlock } from '@/core/types';
import { NamingTemplateOverlay } from './TemplateNamingOverlay';
import {
  EditTemplatePropertiesOverlay,
  EditLayoutPropertiesOverlay,
} from './TemplateEditOverlays';
import { MoveBunchOverlay, BlockManagerOverlay } from './TemplateBlockOverlays';

interface TemplatePickerOverlaysProps {
  isDev: boolean;
  isRu: boolean;
  allBlocks: IBlock[];
  allTemplates: ITemplate[];
  // Naming
  isNamingTemplate: boolean;
  setIsNamingTemplate: (v: boolean) => void;
  namingTargetTemplate: ITemplate | null;
  newName: string;
  setNewName: (v: string) => void;
  newNameRu: string;
  setNewNameRu: (v: string) => void;
  targetBlockId: string | undefined;
  setTargetBlockId: (v: string | undefined) => void;
  confirmSaveTemplate: () => void;
  // Edit Template
  editingTemplate: ITemplate | null;
  setEditingTemplate: (v: ITemplate | null) => void;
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
  handleUpdateTemplateProperties: () => void;
  // Edit Layout
  editingLayout: { template: ITemplate; slide: { name?: string; nameRu?: string; categoryId?: string } } | null;
  setEditingLayout: (v: null) => void;
  editParentTemplateId: string | undefined;
  setEditParentTemplateId: (v: string | undefined) => void;
  handleUpdateLayoutProperties: () => void;
  // Move Bunch
  movingBunch: { template: ITemplate; sourceBlockId: string } | null;
  setMovingBunch: (v: null) => void;
  handleMoveBunch: (targetBId: string) => void;
  // Block Manager
  showBlockManager: boolean;
  setShowBlockManager: (v: boolean) => void;
  editingBlock: IBlock | null;
  setEditingBlock: (v: IBlock | null) => void;
  isAddingBlock: boolean;
  setIsAddingBlock: (v: boolean) => void;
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
}

export const TemplatePickerOverlays: React.FC<TemplatePickerOverlaysProps> = (props) => {
  return (
    <>
      {props.isNamingTemplate && (
        <NamingTemplateOverlay
          isDev={props.isDev}
          isRu={props.isRu}
          allBlocks={props.allBlocks}
          namingTargetTemplate={props.namingTargetTemplate}
          newName={props.newName}
          setNewName={props.setNewName}
          newNameRu={props.newNameRu}
          setNewNameRu={props.setNewNameRu}
          targetBlockId={props.targetBlockId}
          setTargetBlockId={props.setTargetBlockId}
          onCancel={() => props.setIsNamingTemplate(false)}
          onConfirm={props.confirmSaveTemplate}
        />
      )}

      {props.editingTemplate && (
        <EditTemplatePropertiesOverlay
          isRu={props.isRu}
          allBlocks={props.allBlocks}
          editName={props.editName}
          setEditName={props.setEditName}
          editNameRu={props.editNameRu}
          setEditNameRu={props.setEditNameRu}
          editId={props.editId}
          setEditId={props.setEditId}
          editBackgroundColor={props.editBackgroundColor}
          setEditBackgroundColor={props.setEditBackgroundColor}
          editCategoryId={props.editCategoryId}
          setEditCategoryId={props.setEditCategoryId}
          onCancel={() => props.setEditingTemplate(null)}
          onSave={props.handleUpdateTemplateProperties}
        />
      )}

      {props.editingLayout && (
        <EditLayoutPropertiesOverlay
          isRu={props.isRu}
          allBlocks={props.allBlocks}
          allTemplates={props.allTemplates}
          parentTemplateId={props.editingLayout.template.id}
          editName={props.editName}
          setEditName={props.setEditName}
          editNameRu={props.editNameRu}
          setEditNameRu={props.setEditNameRu}
          editCategoryId={props.editCategoryId}
          setEditCategoryId={props.setEditCategoryId}
          editParentTemplateId={props.editParentTemplateId}
          setEditParentTemplateId={props.setEditParentTemplateId}
          onCancel={() => {
            props.setEditingLayout(null);
            props.setEditParentTemplateId(undefined);
          }}
          onSave={props.handleUpdateLayoutProperties}
        />
      )}

      {props.movingBunch && (
        <MoveBunchOverlay
          isRu={props.isRu}
          allBlocks={props.allBlocks}
          onMoveBunch={props.handleMoveBunch}
          onCancel={() => props.setMovingBunch(null)}
        />
      )}

      {props.showBlockManager && (
        <BlockManagerOverlay
          isDev={props.isDev}
          isRu={props.isRu}
          allBlocks={props.allBlocks}
          editingBlock={props.editingBlock}
          isAddingBlock={props.isAddingBlock}
          blockFormName={props.blockFormName}
          setBlockFormName={props.setBlockFormName}
          blockFormNameRu={props.blockFormNameRu}
          setBlockFormNameRu={props.setBlockFormNameRu}
          blockFormColor={props.blockFormColor}
          setBlockFormColor={props.setBlockFormColor}
          blockFormIcon={props.blockFormIcon}
          setBlockFormIcon={props.setBlockFormIcon}
          openBlockForm={props.openBlockForm}
          saveBlock={props.saveBlock}
          requestDeleteBlock={props.requestDeleteBlock}
          onClose={() => {
            props.setShowBlockManager(false);
            props.setIsAddingBlock(false);
            props.setEditingBlock(null);
          }}
          onCancelForm={() => {
            props.setIsAddingBlock(false);
            props.setEditingBlock(null);
          }}
        />
      )}
    </>
  );
};
