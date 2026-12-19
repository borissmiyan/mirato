import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    Command,
    Plus,
    MousePointer2,
    MonitorOff,
    Type,
    Layers,
    BookOpen,
} from 'lucide-react';
import { CustomHymnalIcon, CustomSlideStackIcon, SearchInput } from '@/shared/ui';
import {
    SHORTCUT_SECTIONS,
    SHORTCUTS_REGISTRY,
    resolveShortcutKeys,
    type ShortcutSectionId,
} from '@/core/data/shortcutsRegistry';
import { cn } from '@/core/utils/cn';

const SECTION_ICONS: Record<ShortcutSectionId, React.ElementType> = {
    navigation: MousePointer2,
    overrides: MonitorOff,
    management: CustomSlideStackIcon,
    timeline: Layers,
    canvas: MousePointer2,
    media: Plus,
    text: Type,
    hymns: CustomHymnalIcon,
    scripture: BookOpen,
};

interface ShortcutItemProps {
    label: string;
    keys: string[];
    description?: string;
}

const MouseIcon: React.FC<{ button: 'left' | 'right' | 'middle'; double?: boolean }> = ({ button, double }) => (
    <div className="relative inline-flex items-center">
        <div className="w-5 h-7 border border-stone-600 rounded-lg flex flex-col overflow-hidden bg-[var(--surface-well)]">
            <div className="h-3.5 flex border-b border-stone-700">
                <div className={cn('w-1.5 border-r border-stone-700', button === 'left' ? 'bg-accent' : 'bg-transparent')} />
                <div className={cn('flex-1 border-r border-stone-700 flex items-center justify-center', button === 'middle' ? 'bg-accent' : 'bg-transparent')}>
                    <div className="w-px h-2 bg-stone-500 rounded-full" />
                </div>
                <div className={cn('w-1.5', button === 'right' ? 'bg-accent' : 'bg-transparent')} />
            </div>
            <div className="flex-1 bg-[var(--surface-card)]" />
        </div>
        {double && (
            <div className="absolute -top-1 -right-1.5 w-3.5 h-3.5 bg-accent rounded-full flex items-center justify-center">
                <span className="text-[7px] font-black text-accent-foreground">x2</span>
            </div>
        )}
    </div>
);

const Kbd: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    if (typeof children === 'string' && children.toLowerCase().includes('click')) {
        const isDouble = children.toLowerCase().includes('double');
        const isRight = children.toLowerCase().includes('right');
        const isMiddle = children.toLowerCase().includes('middle');
        const button = isRight ? 'right' : isMiddle ? 'middle' : 'left';
        return <MouseIcon button={button} double={isDouble} />;
    }
    return (
        <kbd className="min-w-[24px] h-6 px-2 inline-flex items-center justify-center bg-[var(--surface-well)] rounded-lg text-[11px] font-semibold text-stone-200">
            {children}
        </kbd>
    );
};

const ShortcutItem: React.FC<ShortcutItemProps> = React.memo(({ label, keys, description }) => {
    const groups: string[][] = [];
    let currentGroup: string[] = [];

    keys.forEach((key) => {
        if (key === '/') {
            if (currentGroup.length > 0) groups.push(currentGroup);
            currentGroup = [];
        } else {
            currentGroup.push(key);
        }
    });
    if (currentGroup.length > 0) groups.push(currentGroup);

    return (
        <div className="p-3 min-h-[48px] flex items-center justify-between rounded-xl hover:bg-[var(--surface-card-hover)] transition-colors gap-3">
            <div className="min-w-0">
                <div className="text-xs font-semibold text-stone-200 leading-tight">{label}</div>
                {description && <div className="text-[11px] text-stone-500 mt-0.5 leading-tight">{description}</div>}
            </div>
            <div className="flex items-center gap-1.5 flex-wrap justify-end shrink-0">
                {groups.map((group, groupIdx) => (
                    <React.Fragment key={groupIdx}>
                        <div className="flex items-center gap-1 whitespace-nowrap shrink-0">
                            {group.map((key, keyIdx) => (
                                <React.Fragment key={keyIdx}>
                                    <Kbd>{key}</Kbd>
                                    {keyIdx < group.length - 1 && <span className="text-stone-600 text-[10px] font-bold">+</span>}
                                </React.Fragment>
                            ))}
                        </div>
                        {groupIdx < groups.length - 1 && <span className="text-stone-600 text-[10px] font-bold">/</span>}
                    </React.Fragment>
                ))}
            </div>
        </div>
    );
});
ShortcutItem.displayName = 'ShortcutItem';

const ShortcutsSettings: React.FC = () => {
    const { t } = useTranslation();
    const [search, setSearch] = useState('');
    const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;

    const groupedSections = useMemo(() => {
        const q = search.trim().toLowerCase();
        return SHORTCUT_SECTIONS.map((sec) => {
            const sectionTitle = t(sec.titleKey, sec.fallbackTitle);
            const items = SHORTCUTS_REGISTRY
                .filter((item) => item.section === sec.id)
                .map((item) => {
                    const label = t(item.labelKey, item.fallbackLabel);
                    const description = item.descriptionKey
                        ? t(item.descriptionKey, item.fallbackDescription ?? '')
                        : undefined;
                    const resolvedKeys = resolveShortcutKeys(item.keys, isMac);
                    return {
                        id: item.id,
                        label,
                        description,
                        keys: resolvedKeys,
                        searchText: `${label} ${description ?? ''} ${resolvedKeys.join(' ')} ${sectionTitle}`.toLowerCase(),
                    };
                })
                .filter((item) => !q || item.searchText.includes(q));

            return {
                id: sec.id,
                title: sectionTitle,
                icon: SECTION_ICONS[sec.id],
                items,
            };
        }).filter((sec) => sec.items.length > 0);
    }, [t, isMac, search]);

    return (
        <div className="space-y-4">
            <SearchInput
                size="sm"
                placeholder={t('shortcuts_search_placeholder', 'Поиск горячих клавиш...')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onClear={() => setSearch('')}
            />

            {groupedSections.length === 0 ? (
                <p className="text-xs text-stone-500 text-center p-6">
                    {t('no_results', 'Ничего не найдено')}
                </p>
            ) : (
                groupedSections.map((section) => {
                    const Icon = section.icon;
                    return (
                        <section key={section.id} className="bg-[var(--surface-card)] rounded-xl p-4 space-y-3">
                            <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-lg bg-[var(--surface-well)] flex items-center justify-center text-accent shrink-0">
                                    <Icon className="w-4 h-4" />
                                </div>
                                <h3 className="text-xs font-bold text-stone-200">{section.title}</h3>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-1">
                                {section.items.map((item) => (
                                    <ShortcutItem
                                        key={item.id}
                                        label={item.label}
                                        keys={item.keys}
                                        description={item.description}
                                    />
                                ))}
                            </div>
                        </section>
                    );
                })
            )}

            <section className="p-4 rounded-xl bg-[var(--surface-card)] flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-[var(--surface-well)] flex items-center justify-center text-accent shrink-0">
                    <Command className="w-4 h-4" />
                </div>
                <div className="space-y-0.5">
                    <h4 className="text-xs font-bold text-stone-200">{t('shortcuts_savvy', 'Контекстные сочетания')}</h4>
                    <p className="text-xs text-stone-400 leading-relaxed">
                        {t('shortcuts_tip_desc', 'Большинство сочетаний работают контекстно — в зависимости от активной панели (холст, таймлайн, медиа-пул, гимны или Писание).')}
                    </p>
                </div>
            </section>
        </div>
    );
};

export default ShortcutsSettings;
