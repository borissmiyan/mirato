export interface CreditLinkEntry {
    title: string;
    subtitle: string;
    href?: string;
}

export type CompactTrackLink = [
    hymnNumber: number,
    title: string,
    ytIdOrUrl: string,
    sourceLabel: string,
];

export type CreditsTrackLinksMap = Record<string, {
    minus?: CompactTrackLink[];
    plus?: CompactTrackLink[];
}>;

export const CREDITS_HYMNAL_LABELS: Record<string, string> = {
    'hymns-of-hope-ru': 'Гимны Надежды',
    'psalmy-siona-ru': 'Псалмы Сиона',
    'istochnik-hvaly-ru': 'Источник хвалы',
    'rodnik-hvaly-ru': 'Родник хвалы и вдохновения',
    'blizhe-byt-k-tebe-ru': 'Ближе быть к Тебе',
    'poyuschie-serdechki-ru': 'Поющие сердечки',
    'pesn-vozrozhdeniya-3300-ru': 'Песнь возрождения',
};

export function resolveTrackCreditUrl(ytIdOrUrl: string): string {
    if (!ytIdOrUrl) return '';
    if (ytIdOrUrl.includes('://')) return ytIdOrUrl;
    return `https://www.youtube.com/watch?v=${ytIdOrUrl}`;
}

export const TEXT_SOURCE_CREDITS: CreditLinkEntry[] = [
    {
        title: '«Гимны Надежды» (1–385) — Издательство «Источник Жизни» (2000)',
        subtitle: 'religion.wikireading.ru — полные тексты сборника Церкви АСД',
        href: 'https://religion.wikireading.ru/111660',
    },
    {
        title: '«Источник хвалы» (1–258) — ЕАД АСД',
        subtitle: 'hymnal.esd.adventist.org — официальный портал сборника (тексты, слайды, клавиры)',
        href: 'https://hymnal.esd.adventist.org',
    },
    {
        title: '«Псалмы Сиона», «Родник хвалы и вдохновения», «Поющие сердечки»',
        subtitle: 'noty-bratstvo.org и открытая база hymns-sda — тексты и нотные сборники АСД',
        href: 'https://noty-bratstvo.org',
    },
    {
        title: '«Ближе быть к Тебе» (378 песен)',
        subtitle: 'Молодёжное служение АСД — открытая база текстов и аккордов hymns-sda',
    },
    {
        title: '«Песнь возрождения» (1–3300) — МСЦ ЕХБ',
        subtitle: 'blagovestnik.org и открытый архив slavic_songs_pesni_vozrozhdeniia',
        href: 'https://blagovestnik.org',
    },
];

export const MINUS_CHANNEL_CREDITS: CreditLinkEntry[] = [
    {
        title: 'Татьяна Кузьмина',
        subtitle: 'YouTube-канал — 383 инструментальные фонограммы «Гимнов Надежды»',
        href: 'https://www.youtube.com/channel/UCHC6lJm81duSkz-lr9siETg',
    },
    {
        title: 'Канал «Благословение»',
        subtitle: 'YouTube — инструментальные фонограммы гимнов № 351 и № 370',
        href: 'https://www.youtube.com/watch?v=jpdF5E-iw7U',
    },
    {
        title: 'Официальный портал ЕАД АСД — «Источник хвалы»',
        subtitle: 'hymnal.esd.adventist.org/document_groups/4141 — официальные MP3-минусовки',
        href: 'https://hymnal.esd.adventist.org/document_groups/4141',
    },
    {
        title: 'Фонограммы «Родник хвалы и вдохновения»',
        subtitle: 'YouTube-канал — инструментальные минусовки для сборника «Родник хвалы»',
        href: 'https://www.youtube.com/channel/UCnhSXse52zoZa68RKHxJChQ/videos',
    },
];

export const PLUS_PLAYLIST_CREDITS: CreditLinkEntry[] = [
    {
        title: 'Светлана Малова — «Гимны Надежды»',
        subtitle: 'YouTube-плейлист вокальных исполнений',
        href: 'https://www.youtube.com/playlist?list=PLPOjgzgaujuf6o1SKiV4PfJ6sDBnOhgEv',
    },
    {
        title: 'Адвентисты каждый день — «Гимны Надежды» (Плюс)',
        subtitle: 'YouTube-плейлист вокальных записей',
        href: 'https://www.youtube.com/playlist?list=PLZKp7pgV-p6_6KRznVeaCJeaU4QL9jADz',
    },
    {
        title: 'Музичне оформлення — «Гимны Надежды» (с голосом)',
        subtitle: 'YouTube-плейлист вокальных записей',
        href: 'https://www.youtube.com/playlist?list=PLcV6-pLZRAYm2WQ2CXyqb53MQ0oxtf6vs',
    },
    {
        title: 'Олег Буркацкий — «Гимны Надежды»',
        subtitle: 'YouTube-плейлист вокальных исполнений',
        href: 'https://www.youtube.com/playlist?list=PL3RLFQEmp_0KlH70nuEH0q8qIaRltYg_l',
    },
    {
        title: 'Hope Media Central Asia — «Источник хвалы»',
        subtitle: 'YouTube-плейлист студийных вокальных записей',
        href: 'https://www.youtube.com/playlist?list=PLYypAdiDSM2CsSJ69PTPf6Xdq6GGP-73k',
    },
    {
        title: 'Advent Music UA — «Источник хвалы»',
        subtitle: 'YouTube-плейлист вокальных исполнений',
        href: 'https://www.youtube.com/playlist?list=PLfy9N42h34qpL1Ebr7WuEs9xbaeQyA29E',
    },
    {
        title: 'Адвентисты каждый день — «Источник хвалы» (Плюс)',
        subtitle: 'YouTube-плейлист вокальных записей',
        href: 'https://www.youtube.com/playlist?list=PLZKp7pgV-p6_uucGh6kripYbbyWT60YhK',
    },
    {
        title: 'Сборник «Источник хвалы» — вокальный плейлист',
        subtitle: 'YouTube-плейлист исполнений сборника',
        href: 'https://www.youtube.com/playlist?list=PL-bEWcBmezVaL7TUoaTgNUtDuRIjDfsew',
    },
    {
        title: 'Adventech — «Псалмы Сиона»',
        subtitle: 'YouTube-плейлист хоровых и вокальных записей',
        href: 'https://www.youtube.com/playlist?list=PL03D88D8062398425',
    },
    {
        title: 'МОЛВА — «Псалмы Сиона» (с голосом)',
        subtitle: 'YouTube-плейлист молодёжных и хоровых исполнений',
        href: 'https://www.youtube.com/playlist?list=PLjBt26q9xBXo8pQa6q52p9jqHejautWUK',
    },
    {
        title: '«Псалмы Сиона» — дополнительный плейлист',
        subtitle: 'YouTube-плейлист вокальных записей',
        href: 'https://www.youtube.com/playlist?list=PL877Wyrt_6rHuoSt1gtgVeIsIJb2ZGNoU',
    },
    {
        title: 'Dionisi Malai — «Ближе быть к Тебе»',
        subtitle: 'YouTube-плейлист вокальных исполнений',
        href: 'https://www.youtube.com/playlist?list=PLZph6P1w1OWCE2y_VOPt8IMGbMcDqnqOI',
    },
    {
        title: 'Андрей Немо — «Родник хвалы и вдохновения»',
        subtitle: 'YouTube-плейлист вокальных записей и караоке',
        href: 'https://www.youtube.com/playlist?list=PLxPZQx_jcuX7WtgXhZ-HCSREkIbRX371v',
    },
    {
        title: '«Родник хвалы и вдохновения» — вокальный плейлист',
        subtitle: 'YouTube-плейлист исполнений сборника',
        href: 'https://www.youtube.com/playlist?list=PL8ltyWOxp7gTOVVSOJPjCfAhnoVMnCzbN',
    },
    {
        title: 'ДОБРОДАРИК — «Поющие сердечки»',
        subtitle: 'YouTube-плейлист детских христианских песен',
        href: 'https://www.youtube.com/playlist?list=PLbISZFr0YpWCO1ofRGA1jBxF3iTrm2R5E',
    },
];

export const BIBLE_SOURCE_CREDITS: CreditLinkEntry[] = [
    {
        title: 'Синодальный перевод и переводы Священного Писания',
        subtitle: 'Открытые библейские модули MyBible / Zefania XML для богослужебного и образовательного использования',
        href: 'https://mybible.zone',
    },
    {
        title: 'King James Version (1769) и American Standard Version (1901)',
        subtitle: 'Общественное достояние (Public Domain)',
    },
];
