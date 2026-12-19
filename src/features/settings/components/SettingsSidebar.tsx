// @harness-ignore: touch-target (desktop-only compact toolbar/panel control)
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    Globe, BookOpen, Monitor, Info, Layers, Command, Smartphone, HardDrive, Tv, Search, X, Heart,
} from 'lucide-react';
import { CustomHymnalIcon } from '@/shared/ui';
import { cn } from '@/core/utils/cn';

export type SettingsTabId =
    | 'general'
    | 'shortcuts'
    | 'data'
    | 'hymns'
    | 'displays'
    | 'stage'
    | 'overrides'
    | 'remote'
    | 'storage'
    | 'credits'
    | 'about';

interface SettingsSidebarProps {
    activeTab: SettingsTabId;
    setActiveTab: (tab: SettingsTabId) => void;
}

interface SidebarItem {
    id: SettingsTabId;
    label: string;
    ariaLabel?: string;
    keywords: string;
    icon: React.ComponentType<{ className?: string }>;
}

interface SidebarGroup {
    title: string;
    items: SidebarItem[];
}

const SettingsSidebar: React.FC<SettingsSidebarProps> = ({ activeTab, setActiveTab }) => {
    const { t } = useTranslation();
    const [query, setQuery] = useState('');

    const groups = useMemo<SidebarGroup[]>(() => [
        {
            title: t('settings_group_app', 'Приложение'),
            items: [
                {
                    id: 'general',
                    label: t('general'),
                    keywords: 'язык language тема theme акцент accent история history разработчик dev обрезать crop appearance внешний вид',
                    icon: Globe,
                },
                {
                    id: 'shortcuts',
                    label: t('shortcuts', 'Горячие клавиши'),
                    keywords: 'клавиши hotkeys shortcuts keyboard управление',
                    icon: Command,
                },
            ],
        },
        {
            title: t('settings_group_library', 'Библиотека'),
            items: [
                {
                    id: 'data',
                    label: t('settings_tab_bible_translations', 'Переводы Библий'),
                    ariaLabel: `${t('settings_tab_bible_translations', 'Переводы Библий')} (${t('data')})`,
                    keywords: 'библия bible переводы translations параллельный secondary импорт данные data',
                    icon: BookOpen,
                },
                {
                    id: 'hymns',
                    label: t('hymns_and_audio_title', 'Гимны и аудио'),
                    keywords: 'гимны hymns сборники аудио audio минус плюс фонограммы каталог',
                    icon: CustomHymnalIcon,
                },
            ],
        },
        {
            title: t('settings_group_live', 'Эфир и экраны'),
            items: [
                {
                    id: 'displays',
                    label: t('displays'),
                    keywords: 'экраны displays мониторы проектор projector hdmi',
                    icon: Monitor,
                },
                {
                    id: 'stage',
                    label: t('stage_screen_title', 'Экран Сцены'),
                    keywords: 'сцена stage монитор часы clock таймер следующий слайд',
                    icon: Tv,
                },
                {
                    id: 'overrides',
                    label: t('overrides', 'Перекрытия'),
                    keywords: 'перекрытия overrides чёрный белый логотип logo black white',
                    icon: Layers,
                },
                {
                    id: 'remote',
                    label: t('remote_control_title', 'Удалённое управление'),
                    keywords: 'пульт remote mirashare телефон qr pin wifi',
                    icon: Smartphone,
                },
            ],
        },
        {
            title: t('settings_group_system', 'Система'),
            items: [
                {
                    id: 'storage',
                    label: t('storage_short', 'Хранилище'),
                    keywords: 'хранилище storage кэш cache оптимизация восстановить медиа сброс reset база',
                    icon: HardDrive,
                },
                {
                    id: 'credits',
                    label: t('hymnal_credits_title', 'Источники и благодарности'),
                    keywords: 'источники благодарности авторы credits publishers минусовки плюсовки тексты права',
                    icon: Heart,
                },
                {
                    id: 'about',
                    label: t('about_app'),
                    keywords: 'о приложении about версия version изменения changelog',
                    icon: Info,
                },
            ],
        },
    ], [t]);

    const normalizedQuery = query.trim().toLowerCase();

    const filteredGroups = useMemo(() => {
        if (!normalizedQuery) return groups;
        return groups
            .map((g) => ({
                ...g,
                items: g.items.filter(
                    (item) =>
                        item.label.toLowerCase().includes(normalizedQuery) ||
                        item.keywords.toLowerCase().includes(normalizedQuery),
                ),
            }))
            .filter((g) => g.items.length > 0);
    }, [groups, normalizedQuery]);

    return (
        <aside className="w-60 bg-[var(--surface-panel)] border-r border-stone-800 flex flex-col shrink-0 select-none">
            {/* Solid Studio Header */}
            <div className="px-4 pt-4 pb-3 border-b border-stone-800/80 space-y-3 shrink-0">
                <h1 className="px-1 text-[16px] font-bold text-stone-100 tracking-tight leading-tight">
                    {t('settings')}
                </h1>

                {/* Instant Settings Filter */}
                <div className="relative">
                    <Search className="w-3.5 h-3.5 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={t('settings_search_placeholder', 'Поиск настроек…')}
                        className="w-full h-9 pl-8 pr-7 rounded-xl bg-[var(--surface-card)] text-xs text-stone-100 placeholder:text-stone-500 border border-transparent focus:border-stone-700 focus:outline-none transition-colors"
                    />
                    {query && (
                        <button
                            type="button"
                            onClick={() => setQuery('')}
                            aria-label={t('clear', 'Очистить')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-stone-500 hover:text-stone-200 cursor-pointer"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>
            </div>

            {/* Scrollable Grouped Navigation */}
            <nav className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-4">
                {filteredGroups.map((group) => (
                    <div key={group.title} className="space-y-1">
                        <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-stone-500">
                            {group.title}
                        </div>
                        {group.items.map((tab) => {
                            const Icon = tab.icon;
                            const isActive = activeTab === tab.id;

                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    aria-label={tab.ariaLabel}
                                    onClick={() => setActiveTab(tab.id)}
                                    className={cn(
                                        'w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer',
                                        isActive
                                            ? 'bg-[var(--surface-card-active)] text-white font-semibold'
                                            : 'text-stone-300 hover:bg-[var(--surface-card-hover)] hover:text-white font-medium',
                                    )}
                                >
                                    <div
                                        className={cn(
                                            'w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors',
                                            isActive
                                                ? 'bg-accent text-accent-foreground'
                                                : 'bg-[var(--surface-well)] text-stone-400',
                                        )}
                                    >
                                        <Icon className="w-3.5 h-3.5" />
                                    </div>
                                    <span className="text-[13px] leading-tight truncate">{tab.label}</span>
                                </button>
                            );
                        })}
                    </div>
                ))}

                {filteredGroups.length === 0 && (
                    <div className="px-3 py-6 text-center text-xs text-stone-500">
                        {t('no_results', 'Ничего не найдено')}
                    </div>
                )}
            </nav>
        </aside>
    );
};

export default SettingsSidebar;
