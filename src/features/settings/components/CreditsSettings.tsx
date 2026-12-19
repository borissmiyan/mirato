import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpen, ExternalLink, Heart, ShieldCheck } from 'lucide-react';
import { db } from '@/core/db';
import {
    BIBLE_SOURCE_CREDITS,
    MINUS_CHANNEL_CREDITS,
    PLUS_PLAYLIST_CREDITS,
    TEXT_SOURCE_CREDITS,
    type CreditLinkEntry,
} from '@/core/data/creditsCatalog';
import {
    CustomHymnalIcon,
    CustomVinylMinusIcon,
    CustomVinylPlusIcon,
} from '@/shared/ui';
import { CreditsTrackLinksBrowser } from './CreditsTrackLinksBrowser';

/**
 * Dedicated Settings -> Credits & Sources section listing every site, publisher,
 * YouTube channel, playlist, and individual track link used for lyrics, minus, and plus audio.
 */
const CreditsSettings: React.FC = () => {
    const { t } = useTranslation();
    const hymnals = useLiveQuery(() => db.hymnals.toArray(), []);

    const dynamicPublishers = useMemo<CreditLinkEntry[]>(() => {
        if (!hymnals) return [];
        const known = new Set([
            'источник жизни',
            'еад асд',
            'мсц ехб',
            'молодёжное служение асд',
            'церковь асд',
        ]);
        const list: CreditLinkEntry[] = [];
        for (const h of hymnals) {
            const pub = h.publisher?.trim();
            if (!pub) continue;
            const key = pub.toLowerCase();
            if (known.has(key)) continue;
            known.add(key);
            list.push({ title: h.name, subtitle: pub });
        }
        return list;
    }, [hymnals]);

    const sections: Array<{
        id: string;
        title: string;
        icon: React.ReactNode;
        items: CreditLinkEntry[];
    }> = [
        {
            id: 'texts',
            title: t('credits_section_texts', 'Тексты сборников гимнов (сайты и издательства)'),
            icon: <CustomHymnalIcon className="w-4 h-4 text-accent" />,
            items: [...TEXT_SOURCE_CREDITS, ...dynamicPublishers],
        },
        {
            id: 'minus',
            title: t('credits_section_minus', 'Фонограммы — минусовки (каналы и сайты)'),
            icon: <CustomVinylMinusIcon className="w-4 h-4 text-accent" />,
            items: MINUS_CHANNEL_CREDITS,
        },
        {
            id: 'plus',
            title: t('credits_section_plus', 'Вокальные записи — плюсовки (YouTube-плейлисты)'),
            icon: <CustomVinylPlusIcon className="w-4 h-4 text-amber-400" />,
            items: PLUS_PLAYLIST_CREDITS,
        },
        {
            id: 'bibles',
            title: t('credits_section_bibles', 'Переводы Библии'),
            icon: <BookOpen className="w-4 h-4 text-accent" />,
            items: BIBLE_SOURCE_CREDITS,
        },
    ];

    return (
        <div className="space-y-6">
            {/* Gratitude Intro */}
            <section className="bg-[var(--surface-card)] rounded-xl p-4 flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--surface-well)] flex items-center justify-center text-accent shrink-0">
                    <Heart className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-bold text-stone-100 leading-tight">
                        {t('credits_intro_title', 'Благодарим всех, кто служит музыкой и Словом')}
                    </h3>
                    <p className="text-xs text-stone-400 mt-1 leading-relaxed">
                        {t(
                            'credits_intro_desc',
                            'Mirato объединяет тексты Писания, сборники гимнов и фонограммы благодаря многолетнему труду издательств, музыкантов, хоров и волонтёров. Ниже указаны прямые ссылки на каждый сайт, канал, плейлист и отдельный ролик.'
                        )}
                    </p>
                </div>
            </section>

            {/* Credit Categories */}
            {sections.map((section) => (
                <section key={section.id} className="space-y-2.5">
                    <div className="flex items-center gap-2 px-1 text-xs font-bold text-stone-300">
                        {section.icon}
                        <span>{section.title}</span>
                    </div>

                    <div className="bg-[var(--surface-card)] rounded-xl divide-y divide-stone-800/70 overflow-hidden">
                        {section.items.map((item) => {
                            const content = (
                                <div className="p-4 min-h-[56px] flex items-center justify-between gap-3">
                                    <div className="min-w-0 flex-1">
                                        <p className="text-sm font-bold text-stone-100 leading-snug">
                                            {item.title}
                                        </p>
                                        <p className="text-xs text-stone-400 mt-1 leading-relaxed">
                                            {item.subtitle}
                                        </p>
                                    </div>
                                    {item.href && (
                                        <div className="w-9 h-9 rounded-lg bg-[var(--surface-well)] flex items-center justify-center text-accent shrink-0">
                                            <ExternalLink className="w-4 h-4" />
                                        </div>
                                    )}
                                </div>
                            );

                            if (item.href) {
                                return (
                                    <a
                                        key={`${item.title}-${item.href}`}
                                        href={item.href}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="block hover:bg-[var(--surface-card-hover)] transition-colors"
                                    >
                                        {content}
                                    </a>
                                );
                            }

                            return <div key={item.title}>{content}</div>;
                        })}
                    </div>
                </section>
            ))}

            {/* Per-Track Direct Video & Audio Links Browser (3,197+ links) */}
            <CreditsTrackLinksBrowser />

            {/* Non-commercial Notice */}
            <section className="bg-[var(--surface-panel)] rounded-xl p-4 flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-[var(--surface-card)] flex items-center justify-center text-stone-400 shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                </div>
                <p className="text-xs text-stone-400 leading-relaxed">
                    {t(
                        'hymnal_credits_notice',
                        'Все материалы используются исключительно для некоммерческого богослужебного пения в церквях. Исключительные права на тексты и записи принадлежат их авторам, издательствам и исполнителям.'
                    )}
                </p>
            </section>
        </div>
    );
};

export default CreditsSettings;
