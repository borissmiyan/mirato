import React from 'react';
import { Layers } from 'lucide-react';
import { TFunction } from 'i18next';
import { ITemplate, ITemplateSlide, IBlock, ISlide } from '@/core/types';
import { GraceLibExportService } from '@/features/presenter/services/GraceLibExportService';
import { GraceLibBin } from './GraceLibBin';
import { TemplatePreviewItem } from './TemplatePreviewItem';
import { ITemplateNav, LibraryContextMenuData } from './types';

export interface LibraryTemplateBlockViewProps {
  currentNav: ITemplateNav;
  allTemplates: ITemplate[];
  blocks: IBlock[];
  isRu: boolean;
  lang: string;
  t: TFunction;
  activePresentationId: string | null;
  selectedSlide: ISlide | undefined;
  devMode: boolean;
  pushTemplateNav: (nav: ITemplateNav) => void;
  handleTemplateClick: (template: ITemplate, templateSlideId?: string, isBefore?: boolean) => void;
  handleOverrideTemplateSlide: (template: ITemplate, layoutSlideId: string) => void;
  setContextMenu: (menu: LibraryContextMenuData | null) => void;
}

export const LibraryTemplateBlockView: React.FC<LibraryTemplateBlockViewProps> = ({
  currentNav,
  allTemplates,
  blocks,
  isRu,
  lang,
  t,
  activePresentationId,
  selectedSlide,
  devMode,
  pushTemplateNav,
  handleTemplateClick,
  handleOverrideTemplateSlide,
  setContextMenu,
}) => {
  const isFromTemplate = currentNav.id.includes(':');
  let blockId = currentNav.id;
  let targetTemplateId: string | undefined;

  if (isFromTemplate) {
    [targetTemplateId, blockId] = currentNav.id.split(':');
  }

  const activeBlock = blocks.find((b: IBlock) => b.id === blockId);

  const allSlidesForBlock: Array<{ template: ITemplate; slide: ITemplateSlide }> = [];
  allTemplates.forEach((tmpl: ITemplate) => {
    if (targetTemplateId && tmpl.id !== targetTemplateId) return;
    tmpl.templateSlides?.forEach((s: ITemplateSlide) => {
      if (s.categoryId === blockId) {
        allSlidesForBlock.push({ template: tmpl, slide: s });
      }
    });
  });

  if (!targetTemplateId) {
    const groupedByTemplate: Record<string, typeof allSlidesForBlock> = {};
    allSlidesForBlock.forEach((item) => {
      if (!groupedByTemplate[item.template.id]) groupedByTemplate[item.template.id] = [];
      groupedByTemplate[item.template.id].push(item);
    });

    const templateBins = Object.entries(groupedByTemplate).filter(([, items]) => items.length >= 2);
    const templateBinIds = new Set(templateBins.map(([tId]) => tId));
    const independentItems = allSlidesForBlock.filter((item) => !templateBinIds.has(item.template.id));

    return (
      <div className="space-y-4">
        {templateBins.length > 0 && (
          <div className="grid grid-cols-1 gap-2">
            {templateBins.map(([tId, items]) => (
              <GraceLibBin
                key={tId}
                id={tId}
                name={isRu ? items[0].template.nameRu : items[0].template.name}
                icon={Layers}
                isActive={false}
                onClick={() => pushTemplateNav({
                  id: `${tId}:${blockId}`,
                  type: 'block',
                  name: items[0].template.name,
                  nameRu: items[0].template.nameRu,
                })}
                count={items.length}
              />
            ))}
          </div>
        )}
        <div className="grid grid-cols-1 @[280px]:grid-cols-2 @[420px]:grid-cols-3 gap-3">
          {independentItems.map(({ template, slide }) => (
            <TemplatePreviewItem
              key={slide.id}
              template={template}
              layoutSlide={slide}
              selectedBlock={activeBlock}
              selectedSlide={selectedSlide}
              lang={lang}
              isRu={isRu}
              activePresentationId={activePresentationId}
              onClick={handleTemplateClick}
              onOverride={(template.isUserCreated || devMode) ? handleOverrideTemplateSlide : undefined}
              onContextMenu={(e, tmpl, s) => {
                e.preventDefault();
                if (template.isUserCreated || devMode) {
                  setContextMenu({
                    x: e.clientX,
                    y: e.clientY,
                    item: { templateId: tmpl.id, slide: s },
                    type: 'template-slide',
                  });
                }
              }}
              onExport={() => GraceLibExportService.exportItem(template.id, 'template', template.name)}
              blocks={blocks}
              t={t}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 @[280px]:grid-cols-2 @[420px]:grid-cols-3 gap-3">
      {allSlidesForBlock.map(({ template, slide }) => (
        <TemplatePreviewItem
          key={slide.id}
          template={template}
          layoutSlide={slide}
          selectedBlock={activeBlock}
          selectedSlide={selectedSlide}
          lang={lang}
          isRu={isRu}
          activePresentationId={activePresentationId}
          onClick={handleTemplateClick}
          onOverride={(template.isUserCreated || devMode) ? handleOverrideTemplateSlide : undefined}
          onExport={() => GraceLibExportService.exportItem(template.id, 'template', template.name)}
          blocks={blocks}
          t={t}
        />
      ))}
    </div>
  );
};
