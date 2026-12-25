import { TFunction } from 'i18next';
import { ICanvasItem } from '@/core/types';
import { CanvasTool } from '@/core/store/uiAtoms';
import { tidyUpItems } from '@/core/utils/tidyUpUtils';
import { groupAsBooleanOperation, IBooleanOperation } from '@/core/utils/canvasBooleanGroups';
import { createCanvasItem } from '@/features/presenter/components/slide-properties/helpers';
import { IQuickActionCommand } from './quickActionsData';

interface QuickActionsBuilderParams {
  t: TFunction;
  previewSlideId: string | null;
  canvasItems: ICanvasItem[];
  selectedIds: string[];
  selectedItems: ICanvasItem[];
  showRulers: boolean;
  showGrid: boolean;
  setCanvasTool: (tool: CanvasTool) => void;
  setSelectedIds: (ids: string[]) => void;
  setShowRulers: (v: boolean) => void;
  setShowGrid: (v: boolean) => void;
  setZoom: (updater: number | ((z: number) => number)) => void;
  addCanvasItem: (slideId: string, item: ICanvasItem) => void;
  updateCanvasItems: (slideId: string, updates: { id: string; updates: Partial<ICanvasItem> }[]) => Promise<void>;
  updateCanvasItemsOrder: (slideId: string, items: ICanvasItem[]) => Promise<void>;
  takeSnapshot: (slideId: string) => Promise<void>;
}

export function buildQuickActionCommands({
  t,
  previewSlideId,
  canvasItems,
  selectedIds,
  selectedItems,
  showRulers,
  showGrid,
  setCanvasTool,
  setSelectedIds,
  setShowRulers,
  setShowGrid,
  setZoom,
  addCanvasItem,
  updateCanvasItems,
  updateCanvasItemsOrder,
  takeSnapshot,
}: QuickActionsBuilderParams): IQuickActionCommand[] {
  const runBooleanOp = (op: IBooleanOperation) => async () => {
    if (!previewSlideId || selectedItems.length < 2) return;
    const updated = groupAsBooleanOperation(canvasItems, selectedIds, op);
    await updateCanvasItemsOrder(previewSlideId, updated);
    await takeSnapshot(previewSlideId);
  };

  return [
    {
      id: 'tool-select',
      title: t('tool_select', 'Move / Select Tool'),
      shortcut: 'V',
      category: t('tools', 'Инструменты'),
      action: () => setCanvasTool('select'),
    },
    {
      id: 'tool-pan',
      title: t('tool_pan', 'Hand / Pan Tool'),
      shortcut: 'H',
      category: t('tools', 'Инструменты'),
      action: () => setCanvasTool('pan'),
    },
    {
      id: 'tool-pen',
      title: t('tool_pen', 'Pen Tool (Векторное перо)'),
      shortcut: 'P',
      category: t('tools', 'Инструменты'),
      action: () => setCanvasTool('pen'),
    },
    {
      id: 'add-text',
      title: t('add_text', 'Add Text'),
      shortcut: 'T',
      category: t('insert', 'Вставка'),
      action: () => {
        if (!previewSlideId) return;
        const item = createCanvasItem('text');
        addCanvasItem(previewSlideId, item);
        setSelectedIds([item.id]);
      },
    },
    {
      id: 'add-rect',
      title: t('add_rectangle', 'Add Rectangle'),
      shortcut: 'R',
      category: t('insert', 'Вставка'),
      action: () => {
        if (!previewSlideId) return;
        const item = createCanvasItem('shape');
        if (item.shape) item.shape.shapeType = 'rect';
        addCanvasItem(previewSlideId, item);
        setSelectedIds([item.id]);
      },
    },
    {
      id: 'add-circle',
      title: t('add_circle', 'Add Circle / Donut'),
      shortcut: 'O',
      category: t('insert', 'Вставка'),
      action: () => {
        if (!previewSlideId) return;
        const item = createCanvasItem('shape');
        if (item.shape) item.shape.shapeType = 'circle';
        addCanvasItem(previewSlideId, item);
        setSelectedIds([item.id]);
      },
    },
    {
      id: 'tidy-up',
      title: t('tidy_up', 'Tidy Up (Упорядочить с равными отступами)'),
      shortcut: '⌥⇧⌘T',
      category: t('layout', 'Макет'),
      action: async () => {
        if (!previewSlideId || selectedItems.length < 2) return;
        const tidied = tidyUpItems(selectedItems);
        const updates = tidied.map((item) => ({ id: item.id, updates: { x: item.x, y: item.y } }));
        if (updates.length > 0) {
          await updateCanvasItems(previewSlideId, updates);
          await takeSnapshot(previewSlideId);
        }
      },
    },
    {
      id: 'bool-union',
      title: t('bool_union', 'Boolean: Union (Объединить контуры)'),
      category: t('boolean', 'Булевы операции'),
      action: runBooleanOp('union'),
    },
    {
      id: 'bool-subtract',
      title: t('bool_subtract', 'Boolean: Subtract (Вычесть контуры)'),
      category: t('boolean', 'Булевы операции'),
      action: runBooleanOp('subtract'),
    },
    {
      id: 'bool-intersect',
      title: t('bool_intersect', 'Boolean: Intersect (Пересечение)'),
      category: t('boolean', 'Булевы операции'),
      action: runBooleanOp('intersect'),
    },
    {
      id: 'bool-exclude',
      title: t('bool_exclude', 'Boolean: Exclude (Исключить)'),
      category: t('boolean', 'Булевы операции'),
      action: runBooleanOp('exclude'),
    },
    {
      id: 'comp-create',
      title: t('create_component', 'Create Master Component'),
      shortcut: '⌥⌘K',
      category: t('components', 'Компоненты'),
      action: async () => {
        if (!previewSlideId || selectedIds.length === 0) return;
        const updates = selectedIds.map((id) => ({ id, updates: { isMasterComponent: true } }));
        await updateCanvasItems(previewSlideId, updates);
        await takeSnapshot(previewSlideId);
      },
    },
    {
      id: 'comp-detach',
      title: t('detach_instance', 'Detach Instance (Отвязать от мастер-компонента)'),
      shortcut: '⌥⇧⌘B',
      category: t('components', 'Компоненты'),
      action: async () => {
        if (!previewSlideId || selectedIds.length === 0) return;
        const updates = selectedIds.map((id) => ({
          id,
          updates: { masterComponentId: undefined, componentOverrides: undefined },
        }));
        await updateCanvasItems(previewSlideId, updates);
        await takeSnapshot(previewSlideId);
      },
    },
    {
      id: 'view-rulers',
      title: t('toggle_rulers', 'Toggle Rulers (Линейки)'),
      shortcut: '⇧R',
      category: t('view', 'Вид'),
      action: () => setShowRulers(!showRulers),
    },
    {
      id: 'view-grid',
      title: t('toggle_grid', 'Toggle Grid (Сетка)'),
      category: t('view', 'Вид'),
      action: () => setShowGrid(!showGrid),
    },
    {
      id: 'zoom-in',
      title: t('zoom_in', 'Zoom In (Приблизить)'),
      shortcut: '⌘+',
      category: t('view', 'Вид'),
      action: () => setZoom((z) => Math.min(z + 0.1, 4)),
    },
    {
      id: 'zoom-out',
      title: t('zoom_out', 'Zoom Out (Отдалить)'),
      shortcut: '⌘-',
      category: t('view', 'Вид'),
      action: () => setZoom((z) => Math.max(z - 0.1, 0.1)),
    },
    {
      id: 'zoom-reset',
      title: t('zoom_100', 'Zoom to 100%'),
      shortcut: '⌘0',
      category: t('view', 'Вид'),
      action: () => setZoom(1.0),
    },
  ];
}
