import React from 'react';
import { Layers, Layout, Monitor, Music, Coins, Baby, Mic2, Megaphone, BookOpen, Plus } from 'lucide-react';
import { CustomSlideStackIcon } from '@/shared/ui';
import { ITemplate, ITemplateSlide, IBlock, ISlide } from '@/core/types';
import { GraceLibBin } from './GraceLibBin';
import { TemplatePreviewItem } from './TemplatePreviewItem';
import { TFunction } from 'i18next';
import { ITemplateNav, LibraryContextMenuData } from './types';
import { LibraryTemplateBlockView } from './LibraryTemplateBlockView';

export type { ITemplateNav };

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Monitor,
  Music,
  Coins,
  Baby,
  Mic2,
  Megaphone,
  BookOpen,
  Plus,
  Presentation: CustomSlideStackIcon,
  Layers,
  Layout,
};

interface ILibraryTemplatesSectionProps {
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

export const LibraryTemplatesSection: React.FC<ILibraryTemplatesSectionProps> = ({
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
  // Root view: All Templates & Blocks system bins
  if (currentNav.type === 'root') {
    return (
      <div className="grid grid-cols-1 gap-2">
        <GraceLibBin
          id="all-templates"
          name={t('all_templates', 'All Templates')}
          icon={Layers}
          isActive={false}
          onClick={() => pushTemplateNav({ id: 'all-templates', type: 'all', name: 'All Templates' })}
          description={t('all_templates_desc', 'Browse all available templates')}
        />
        <GraceLibBin
          id="blocks-bin"
          name={t('blocks', 'Blocks')}
          icon={Layout}
          isActive={false}
          onClick={() => pushTemplateNav({ id: 'blocks-bin', type: 'blocks', name: 'Blocks' })}
          description={t('blocks_desc', 'Filter templates by block types')}
        />
      </div>
    );
  }

  // All Templates view: List of template bins
  if (currentNav.type === 'all') {
    return (
      <div className="grid grid-cols-1 gap-2">
        {allTemplates.map((tmpl: ITemplate) => (
          <GraceLibBin
            key={tmpl.id}
            id={tmpl.id}
            name={isRu ? tmpl.nameRu : tmpl.name}
            icon={Layers}
            isActive={false}
            onClick={() => pushTemplateNav({
              id: tmpl.id,
              type: 'template',
              name: tmpl.name,
              nameRu: tmpl.nameRu,
            })}
            onContextMenu={(e) => {
              e.preventDefault();
              if (tmpl.isUserCreated || devMode) {
                setContextMenu({
                  x: e.clientX,
                  y: e.clientY,
                  item: { id: tmpl.id, name: tmpl.name, nameRu: tmpl.nameRu, type: 'template', isSystem: !tmpl.isUserCreated },
                  type: 'template',
                });
              }
            }}
            description={tmpl.isUserCreated ? t('user_template', 'User Template') : t('system_template', 'System Template')}
          />
        ))}
      </div>
    );
  }

  // Inside a Template bin: Slides + block bins if 2+ share a block
  if (currentNav.type === 'template') {
    const template = allTemplates.find((item) => item.id === currentNav.id);
    if (!template) return null;

    const slides = template.templateSlides || [];
    const groupedByBlock = slides.reduce((acc: Record<string, ITemplateSlide[]>, s: ITemplateSlide) => {
      const bId = s.categoryId || 'undefined';
      if (!acc[bId]) acc[bId] = [];
      acc[bId].push(s);
      return acc;
    }, {} as Record<string, ITemplateSlide[]>);

    const blockBins = Object.entries(groupedByBlock).filter(([bId, slds]) => bId !== 'undefined' && slds.length >= 2);
    const blockBinIds = new Set(blockBins.map(([bId]) => bId));
    const independentSlides = slides.filter((s) => !blockBinIds.has(s.categoryId || 'undefined'));

    return (
      <div className="space-y-4">
        {blockBins.length > 0 && (
          <div className="grid grid-cols-1 gap-2">
            {blockBins.map(([bId, slds]: [string, ITemplateSlide[]]) => {
              const block = blocks.find((b: IBlock) => b.id === bId);
              return (
                <GraceLibBin
                  key={bId}
                  id={bId}
                  name={block ? (isRu ? block.nameRu : block.name) : bId}
                  icon={block?.icon ? (ICON_MAP[block.icon] || Layout) : Layout}
                  isActive={false}
                  onClick={() => pushTemplateNav({
                    id: `${template.id}:${bId}`,
                    type: 'block',
                    name: block ? block.name : bId,
                    nameRu: block ? block.nameRu : undefined,
                  })}
                  count={slds.length}
                />
              );
            })}
          </div>
        )}
        <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3">
          {independentSlides.map((slide: ITemplateSlide) => (
            <TemplatePreviewItem
              key={slide.id}
              template={template}
              layoutSlide={slide}
              selectedBlock={blocks.find((b: IBlock) => b.id === (slide.categoryId || template.category))}
              selectedSlide={selectedSlide}
              lang={lang}
              isRu={isRu}
              activePresentationId={activePresentationId}
              onClick={handleTemplateClick}
              onOverride={(template.isUserCreated || devMode) ? handleOverrideTemplateSlide : undefined}
              blocks={blocks}
              t={t}
            />
          ))}
          {slides.length === 0 && (
            <TemplatePreviewItem
              template={template}
              selectedBlock={blocks.find((b: IBlock) => b.id === template.category)}
              selectedSlide={selectedSlide}
              lang={lang}
              isRu={isRu}
              activePresentationId={activePresentationId}
              onClick={handleTemplateClick}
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
              blocks={blocks}
              t={t}
            />
          )}
        </div>
      </div>
    );
  }

  // Blocks view: List of block bins
  if (currentNav.type === 'blocks') {
    return (
      <div className="grid grid-cols-1 gap-2">
        {blocks.map((block: IBlock) => {
          const count = allTemplates.reduce(
            (acc: number, tmpl: ITemplate) =>
              acc + (tmpl.templateSlides?.filter((s: ITemplateSlide) => s.categoryId === block.id).length || 0),
            0
          );
          return (
            <GraceLibBin
              key={block.id}
              id={block.id}
              name={isRu ? block.nameRu : block.name}
              icon={block.icon ? (ICON_MAP[block.icon] || CustomSlideStackIcon) : CustomSlideStackIcon}
              isActive={false}
              onClick={() => pushTemplateNav({
                id: block.id,
                type: 'block',
                name: block.name,
                nameRu: block.nameRu,
              })}
              count={count}
            />
          );
        })}
      </div>
    );
  }

  // Inside a Block bin (from Blocks view OR from Template view)
  if (currentNav.type === 'block') {
    return (
      <LibraryTemplateBlockView
        currentNav={currentNav}
        allTemplates={allTemplates}
        blocks={blocks}
        isRu={isRu}
        lang={lang}
        t={t}
        activePresentationId={activePresentationId}
        selectedSlide={selectedSlide}
        devMode={devMode}
        pushTemplateNav={pushTemplateNav}
        handleTemplateClick={handleTemplateClick}
        handleOverrideTemplateSlide={handleOverrideTemplateSlide}
        setContextMenu={setContextMenu}
      />
    );
  }

  return null;
};
