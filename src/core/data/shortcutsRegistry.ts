export type ShortcutSectionId =
    | 'navigation'
    | 'overrides'
    | 'management'
    | 'timeline'
    | 'canvas'
    | 'media'
    | 'text'
    | 'hymns'
    | 'scripture';

export interface ShortcutSectionMeta {
    id: ShortcutSectionId;
    titleKey: string;
    fallbackTitle: string;
}

export interface ShortcutDefinition {
    id: string;
    section: ShortcutSectionId;
    labelKey: string;
    fallbackLabel: string;
    /** Use 'MOD' for ⌘ (macOS) / Ctrl (Windows/Linux), '/' to separate alternatives */
    keys: string[];
    descriptionKey?: string;
    fallbackDescription?: string;
    /** Optional KeyboardEvent.code covered by this entry (for automated drift checks) */
    codes?: string[];
}

export const SHORTCUT_SECTIONS: ShortcutSectionMeta[] = [
    { id: 'navigation', titleKey: 'shortcuts_navigation', fallbackTitle: 'Навигация и эфир' },
    { id: 'overrides', titleKey: 'shortcuts_overrides', fallbackTitle: 'Перекрытия экрана' },
    { id: 'management', titleKey: 'shortcuts_management', fallbackTitle: 'Управление проектом' },
    { id: 'timeline', titleKey: 'shortcuts_timeline', fallbackTitle: 'Таймлайн' },
    { id: 'canvas', titleKey: 'shortcuts_canvas', fallbackTitle: 'Редактор холста' },
    { id: 'media', titleKey: 'media_pool.title', fallbackTitle: 'Медиа-пул' },
    { id: 'text', titleKey: 'shortcuts_text_editor', fallbackTitle: 'Текстовый редактор' },
    { id: 'hymns', titleKey: 'shortcuts_hymns', fallbackTitle: 'Режим гимнов' },
    { id: 'scripture', titleKey: 'shortcuts_scripture', fallbackTitle: 'Режим Писания' },
];

/**
 * Single Source of Truth for all keyboard shortcuts displayed in Settings -> Shortcuts
 * and verified against real keydown handlers by shortcutsRegistry.test.ts.
 */
export const SHORTCUTS_REGISTRY: ShortcutDefinition[] = [
    // ── Navigation & Live ────────────────────────────────────────
    { id: 'nav-next', section: 'navigation', labelKey: 'next_slide', fallbackLabel: 'Следующий слайд / стих', keys: ['→', '/', '↓'] },
    { id: 'nav-prev', section: 'navigation', labelKey: 'prev_slide', fallbackLabel: 'Предыдущий слайд / стих', keys: ['←', '/', '↑'] },
    { id: 'nav-go-live', section: 'navigation', labelKey: 'go_live', fallbackLabel: 'Вывести в эфир', keys: ['Enter'], descriptionKey: 'context_aware', fallbackDescription: 'Зависит от контекста' },
    { id: 'nav-go-live-first', section: 'navigation', labelKey: 'go_live_first', fallbackLabel: 'Запустить с первого слайда', keys: ['MOD', 'Enter'] },
    { id: 'nav-live-independent', section: 'navigation', labelKey: 'nav_live_independent', fallbackLabel: 'Независимая навигация в эфире', keys: ['MOD', '←', '→', '/', 'Alt / ⌥', '←', '→'] },
    { id: 'nav-toggle-media', section: 'navigation', labelKey: 'toggle_live_media', fallbackLabel: 'Пауза / Воспроизвести медиа в эфире', keys: ['Space'], descriptionKey: 'outside_canvas', fallbackDescription: 'Вне холста' },
    { id: 'nav-close-projector', section: 'navigation', labelKey: 'close_projector', fallbackLabel: 'Закрыть проектор', keys: ['Esc'] },
    { id: 'nav-search', section: 'navigation', labelKey: 'search_label', fallbackLabel: 'Поиск', keys: ['MOD', 'F'], codes: ['KeyF'] },
    { id: 'nav-sync-live', section: 'navigation', labelKey: 'sync_live', fallbackLabel: 'Синхронизировать превью с эфиром', keys: ['H'], descriptionKey: 'outside_canvas', fallbackDescription: 'Вне холста', codes: ['KeyH'] },
    { id: 'nav-quick-actions', section: 'navigation', labelKey: 'quick_actions', fallbackLabel: 'Палитра быстрых действий', keys: ['MOD', 'K', '/', 'MOD', '/'], codes: ['KeyK', 'Slash'] },

    // ── Live Overrides ───────────────────────────────────────────
    { id: 'override-blackout', section: 'overrides', labelKey: 'blackout', fallbackLabel: 'Затемнение (чёрный экран)', keys: ['B'], codes: ['KeyB'] },
    { id: 'override-whiteout', section: 'overrides', labelKey: 'whiteout', fallbackLabel: 'Белый экран', keys: ['W'], codes: ['KeyW'] },
    { id: 'override-logo', section: 'overrides', labelKey: 'logo_mode', fallbackLabel: 'Режим логотипа', keys: ['L'], descriptionKey: 'outside_canvas', fallbackDescription: 'Вне холста', codes: ['KeyL'] },

    // ── Project & Slide Management ───────────────────────────────
    { id: 'mgmt-save', section: 'management', labelKey: 'save', fallbackLabel: 'Сохранить', keys: ['MOD', 'S'], codes: ['KeyS'] },
    { id: 'mgmt-undo', section: 'management', labelKey: 'undo', fallbackLabel: 'Отменить', keys: ['MOD', 'Z'], codes: ['KeyZ'] },
    { id: 'mgmt-redo', section: 'management', labelKey: 'redo', fallbackLabel: 'Повторить', keys: ['MOD', 'Shift', 'Z', '/', 'MOD', 'Y'], codes: ['KeyY'] },
    { id: 'mgmt-duplicate', section: 'management', labelKey: 'duplicate', fallbackLabel: 'Дублировать', keys: ['MOD', 'D'], descriptionKey: 'last_interaction', fallbackDescription: 'Слайд, аудио или элемент холста', codes: ['KeyD'] },
    { id: 'mgmt-move-back', section: 'management', labelKey: 'move_back', fallbackLabel: 'Переместить назад / в начало', keys: ['MOD', '[', '/', 'MOD', 'Shift', '['], codes: ['BracketLeft'] },
    { id: 'mgmt-move-forth', section: 'management', labelKey: 'move_forth', fallbackLabel: 'Переместить вперёд / в конец', keys: ['MOD', ']', '/', 'MOD', 'Shift', ']'], codes: ['BracketRight'] },
    { id: 'mgmt-delete', section: 'management', labelKey: 'delete', fallbackLabel: 'Удалить', keys: ['Del', '/', '⌫'], descriptionKey: 'last_interaction', fallbackDescription: 'Слайд, аудио или элемент холста' },

    // ── Timeline ─────────────────────────────────────────────────
    { id: 'tl-copy', section: 'timeline', labelKey: 'copy_slides', fallbackLabel: 'Копировать слайды / аудио', keys: ['MOD', 'C'], codes: ['KeyC'] },
    { id: 'tl-cut', section: 'timeline', labelKey: 'cut_slides', fallbackLabel: 'Вырезать слайды', keys: ['MOD', 'X'], codes: ['KeyX'] },
    { id: 'tl-paste', section: 'timeline', labelKey: 'paste_slides', fallbackLabel: 'Вставить слайды / аудио', keys: ['MOD', 'V'], codes: ['KeyV'] },
    { id: 'tl-select-one', section: 'timeline', labelKey: 'select_individual', fallbackLabel: 'Выбрать отдельный слайд', keys: ['MOD', 'Click'] },
    { id: 'tl-select-range', section: 'timeline', labelKey: 'select_range', fallbackLabel: 'Выбрать диапазон слайдов', keys: ['Shift', 'Click'] },
    { id: 'tl-select-all', section: 'timeline', labelKey: 'select_all_slides', fallbackLabel: 'Выделить все слайды', keys: ['MOD', 'A'], descriptionKey: 'timeline_hover', fallbackDescription: 'Курсор над таймлайном', codes: ['KeyA'] },
    { id: 'tl-deselect-all', section: 'timeline', labelKey: 'deselect_all', fallbackLabel: 'Снять выделение', keys: ['Alt / ⌥', 'D'], descriptionKey: 'timeline_hover', fallbackDescription: 'Курсор над таймлайном' },
    { id: 'tl-insert-before', section: 'timeline', labelKey: 'insert_before', fallbackLabel: 'Вставить перед выбранным', keys: ['MOD', 'Click on +'], descriptionKey: 'insert_before_desc', fallbackDescription: 'Удерживайте при клике на «+»' },

    // ── Canvas Editor ────────────────────────────────────────────
    { id: 'canvas-select-tool', section: 'canvas', labelKey: 'select_tool', fallbackLabel: 'Инструмент «Выбор»', keys: ['V'], codes: ['KeyV'] },
    { id: 'canvas-hand-tool', section: 'canvas', labelKey: 'hand_tool', fallbackLabel: 'Инструмент «Рука» (панорама)', keys: ['H'], descriptionKey: 'viewport_hover', fallbackDescription: 'Курсор над холстом' },
    { id: 'canvas-pan', section: 'canvas', labelKey: 'canvas_pan', fallbackLabel: 'Панорамирование холста', keys: ['Space', 'Click'], descriptionKey: 'viewport_hover', fallbackDescription: 'Курсор над холстом' },
    { id: 'canvas-pen', section: 'canvas', labelKey: 'pen_tool', fallbackLabel: 'Инструмент «Перо»', keys: ['P'], codes: ['KeyP'] },
    { id: 'canvas-eyedropper', section: 'canvas', labelKey: 'eyedropper_tool', fallbackLabel: 'Пипетка (цвет)', keys: ['I'], codes: ['KeyI'] },
    { id: 'canvas-add-text', section: 'canvas', labelKey: 'add_text', fallbackLabel: 'Добавить текст', keys: ['T'], codes: ['KeyT'] },
    { id: 'canvas-add-rect', section: 'canvas', labelKey: 'add_rectangle', fallbackLabel: 'Добавить прямоугольник', keys: ['R'], codes: ['KeyR'] },
    { id: 'canvas-add-circle', section: 'canvas', labelKey: 'add_circle', fallbackLabel: 'Добавить круг', keys: ['O'], codes: ['KeyO'] },
    { id: 'canvas-add-line', section: 'canvas', labelKey: 'add_line', fallbackLabel: 'Добавить линию', keys: ['L'], descriptionKey: 'viewport_hover', fallbackDescription: 'Курсор над холстом' },
    { id: 'canvas-select-all', section: 'canvas', labelKey: 'select_all_canvas', fallbackLabel: 'Выделить все элементы', keys: ['MOD', 'A'] },
    { id: 'canvas-multi-select', section: 'canvas', labelKey: 'multi_select', fallbackLabel: 'Множественный выбор', keys: ['Shift', 'Click', '/', 'MOD', 'Click'] },
    { id: 'canvas-edit-item', section: 'canvas', labelKey: 'direct_edit', fallbackLabel: 'Редактировать текст / вектор / дочерний элемент', keys: ['Enter', '/', 'Double Click'] },
    { id: 'canvas-select-parent', section: 'canvas', labelKey: 'select_parent_group', fallbackLabel: 'Выбрать родительскую группу', keys: ['Shift', 'Enter'] },
    { id: 'canvas-exit-edit', section: 'canvas', labelKey: 'exit_editing', fallbackLabel: 'Завершить редактирование', keys: ['Esc'] },
    { id: 'canvas-nudge', section: 'canvas', labelKey: 'nudge_selection', fallbackLabel: 'Сдвиг элемента', keys: ['↑', '↓', '←', '→'], descriptionKey: 'nudge_1_px', fallbackDescription: 'Шаг 1 px' },
    { id: 'canvas-fast-nudge', section: 'canvas', labelKey: 'fast_nudge_selection', fallbackLabel: 'Быстрый сдвиг', keys: ['Shift', 'Arrows'], descriptionKey: 'nudge_10_px', fallbackDescription: 'Шаг 10 px' },
    { id: 'canvas-opacity', section: 'canvas', labelKey: 'canvas_opacity', fallbackLabel: 'Прозрачность (10%–100%)', keys: ['0–9'] },
    { id: 'canvas-copy-style', section: 'canvas', labelKey: 'copy_style', fallbackLabel: 'Копировать стиль', keys: ['MOD', 'Alt / ⌥', 'C'] },
    { id: 'canvas-paste-style', section: 'canvas', labelKey: 'paste_style', fallbackLabel: 'Вставить стиль', keys: ['MOD', 'Alt / ⌥', 'V'] },
    { id: 'canvas-group', section: 'canvas', labelKey: 'group_selection', fallbackLabel: 'Сгруппировать', keys: ['MOD', 'G'], codes: ['KeyG'] },
    { id: 'canvas-ungroup', section: 'canvas', labelKey: 'ungroup_selection', fallbackLabel: 'Разгруппировать', keys: ['MOD', 'Shift', 'G'] },
    { id: 'canvas-autolayout', section: 'canvas', labelKey: 'toggle_autolayout', fallbackLabel: 'Auto Layout', keys: ['Shift', 'A'] },
    { id: 'canvas-mask', section: 'canvas', labelKey: 'toggle_mask', fallbackLabel: 'Маска / Снять маску', keys: ['MOD', 'M'], codes: ['KeyM'] },
    { id: 'canvas-flatten', section: 'canvas', labelKey: 'flatten_shapes', fallbackLabel: 'Объединить в путь (Flatten)', keys: ['MOD', 'E'], codes: ['KeyE'] },
    { id: 'canvas-lock', section: 'canvas', labelKey: 'toggle_lock', fallbackLabel: 'Заблокировать / Разблокировать', keys: ['MOD', 'Shift', 'L'] },
    { id: 'canvas-visibility', section: 'canvas', labelKey: 'toggle_visibility', fallbackLabel: 'Скрыть / Показать', keys: ['MOD', 'Shift', 'H'] },
    { id: 'canvas-flip-h', section: 'canvas', labelKey: 'flip_horizontal', fallbackLabel: 'Отразить по горизонтали', keys: ['Shift', 'H'] },
    { id: 'canvas-flip-v', section: 'canvas', labelKey: 'flip_vertical', fallbackLabel: 'Отразить по вертикали', keys: ['Shift', 'V'] },
    { id: 'canvas-align', section: 'canvas', labelKey: 'align_elements', fallbackLabel: 'Выравнивание (лево/право/верх/низ/центр)', keys: ['Alt / ⌥', 'A / D / W / S / H / V'] },
    { id: 'canvas-distribute', section: 'canvas', labelKey: 'distribute_elements', fallbackLabel: 'Распределить по гор. / верт.', keys: ['Alt / ⌥', 'Shift', 'H', '/', 'V'] },
    { id: 'canvas-tidy', section: 'canvas', labelKey: 'tidy_up', fallbackLabel: 'Упорядочить (Tidy Up)', keys: ['MOD', 'Alt / ⌥', 'Shift', 'T'] },
    { id: 'canvas-component', section: 'canvas', labelKey: 'create_component', fallbackLabel: 'Создать компонент / Отвязать', keys: ['MOD', 'Alt / ⌥', 'K', '/', 'MOD', 'Alt / ⌥', 'Shift', 'B'] },
    { id: 'canvas-zoom-in', section: 'canvas', labelKey: 'zoom_in', fallbackLabel: 'Увеличить масштаб', keys: ['MOD', '+'] },
    { id: 'canvas-zoom-out', section: 'canvas', labelKey: 'zoom_out', fallbackLabel: 'Уменьшить масштаб', keys: ['MOD', '-'] },
    { id: 'canvas-zoom-fit', section: 'canvas', labelKey: 'reset_zoom', fallbackLabel: 'Вписать слайд (Fit)', keys: ['Shift', '1'], codes: ['Digit1'] },
    { id: 'canvas-zoom-selection', section: 'canvas', labelKey: 'zoom_selection', fallbackLabel: 'Масштаб по выделению', keys: ['Shift', '2'], codes: ['Digit2'] },
    { id: 'canvas-zoom-100', section: 'canvas', labelKey: 'zoom_100', fallbackLabel: 'Масштаб 100%', keys: ['MOD', '0', '/', 'Shift', '0'], codes: ['Digit0'] },
    { id: 'canvas-rulers', section: 'canvas', labelKey: 'toggle_rulers', fallbackLabel: 'Показать / Скрыть линейки', keys: ['Shift', 'R'] },
    { id: 'canvas-measure', section: 'canvas', labelKey: 'measure_distances', fallbackLabel: 'Измерить расстояния', keys: ['Alt / ⌥', 'Hover'], descriptionKey: 'measure_desc', fallbackDescription: 'Удерживайте Alt при выделенном элементе' },

    // ── Media Pool ───────────────────────────────────────────────
    { id: 'media-select', section: 'media', labelKey: 'select_individual', fallbackLabel: 'Выбрать файл', keys: ['Click'] },
    { id: 'media-multi', section: 'media', labelKey: 'multi_select_toggle', fallbackLabel: 'Множественный выбор', keys: ['MOD', 'Click'] },
    { id: 'media-range', section: 'media', labelKey: 'select_range', fallbackLabel: 'Выбрать диапазон', keys: ['Shift', 'Click'] },
    { id: 'media-select-all', section: 'media', labelKey: 'select_all_media', fallbackLabel: 'Выделить все файлы', keys: ['MOD', 'A'] },
    { id: 'media-quicklook', section: 'media', labelKey: 'quick_look', fallbackLabel: 'Быстрый просмотр (Quick Look)', keys: ['Enter', '/', 'Shift', 'Space'] },
    { id: 'media-delete', section: 'media', labelKey: 'delete_selected', fallbackLabel: 'Удалить выбранные', keys: ['Del', '/', '⌫'] },

    // ── Text Editor ──────────────────────────────────────────────
    { id: 'text-save', section: 'text', labelKey: 'save_and_exit', fallbackLabel: 'Сохранить и выйти', keys: ['MOD', 'Enter'] },
    { id: 'text-paste', section: 'text', labelKey: 'paste_format', fallbackLabel: 'Вставить с форматированием', keys: ['MOD', 'V'] },
    { id: 'text-paste-plain', section: 'text', labelKey: 'paste_plain', fallbackLabel: 'Вставить без форматирования', keys: ['MOD', 'Shift', 'V'] },
    { id: 'text-clear-format', section: 'text', labelKey: 'clear_format', fallbackLabel: 'Очистить форматирование', keys: ['MOD', 'Alt / ⌥', 'Shift', 'C'] },
    { id: 'text-bold', section: 'text', labelKey: 'bold', fallbackLabel: 'Полужирный', keys: ['MOD', 'B'] },
    { id: 'text-italic', section: 'text', labelKey: 'italic', fallbackLabel: 'Курсив', keys: ['MOD', 'I'] },
    { id: 'text-underline', section: 'text', labelKey: 'underline', fallbackLabel: 'Подчёркнутый', keys: ['MOD', 'U'] },

    // ── Hymns Mode ───────────────────────────────────────────────
    { id: 'hymns-verse-nav', section: 'hymns', labelKey: 'hymns_nav_verses', fallbackLabel: 'Переключение куплетов', keys: ['↑', '↓', '←', '→'] },
    { id: 'hymns-verse-preview', section: 'hymns', labelKey: 'hymns_preview_verse', fallbackLabel: 'Предпросмотр куплета', keys: ['Ctrl', 'Arrows'] },
    { id: 'hymns-switch-hymn', section: 'hymns', labelKey: 'hymns_switch_hymn', fallbackLabel: 'Переключение между гимнами', keys: ['Shift', '↑', '↓', '/', 'MOD', '↑', '↓'] },
    { id: 'hymns-go-live', section: 'hymns', labelKey: 'hymns_go_live', fallbackLabel: 'Вывести куплет в эфир', keys: ['Enter'] },

    // ── Scripture Mode ───────────────────────────────────────────
    { id: 'scripture-history', section: 'scripture', labelKey: 'history', fallbackLabel: 'История стихов', keys: ['MOD', 'H'] },
    { id: 'scripture-copy', section: 'scripture', labelKey: 'copy_verse', fallbackLabel: 'Копировать текст стиха', keys: ['MOD', 'Shift', 'C'] },
];

export function resolveShortcutKeys(keys: string[], isMac: boolean): string[] {
    const mod = isMac ? '⌘' : 'Ctrl';
    return keys.map((k) => (k === 'MOD' ? mod : k));
}
