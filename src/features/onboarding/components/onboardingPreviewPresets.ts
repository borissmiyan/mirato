import { DEFAULT_SETTINGS } from '@/features/presenter/store/defaultPresenterSettings';
import { BUILT_IN_HYMN_THEMES as ALL_HYMN_THEMES, DEFAULT_HYMN_THEME } from '@/features/hymns/services/hymnThemeConstants';
import type { ICanvasSlide, IPresentationFile, PresenterSettings } from '@/core/types';
import type {
    RemoteBibleCatalogEntry,
    RemoteHymnalPreviewItem,
} from '@/features/hymns/services/hymnalRemoteCatalog';

export interface CuratedSampleVerse {
    bookId: string;
    bookName: string;
    chapter: number;
    verseNumber: number;
    text: string;
}

export const CURATED_SAMPLE_VERSES: Record<string, CuratedSampleVerse> = {
    'rstm-ru': {
        bookId: 'ISA',
        bookName: 'Исаия',
        chapter: 53,
        verseNumber: 5,
        text: 'Но Он изъязвлен был за грехи наши и мучим за беззакония наши; наказание мира нашего было на Нём, и ранами Его мы исцелились.',
    },
    'rsti-ru': {
        bookId: 'ISA',
        bookName: 'Исаия',
        chapter: 53,
        verseNumber: 5,
        text: 'Но Он был изранен за преступления наши и сокрушён за беззакония наши; наказание, принёсшее нам мир, было на Нём, и ранами Его мы исцелились.',
    },
    'kjv-en': {
        bookId: 'ISA',
        bookName: 'Isaiah',
        chapter: 53,
        verseNumber: 5,
        text: 'But he was wounded for our transgressions, he was bruised for our iniquities: the chastisement of our peace was upon him; and with his stripes we are healed.',
    },
    'asv-en': {
        bookId: 'ISA',
        bookName: 'Isaiah',
        chapter: 53,
        verseNumber: 5,
        text: 'But he was wounded for our transgressions, he was bruised for our iniquities: the chastisement of our peace was upon him; and with his stripes we are healed.',
    },
};

export const EMERALD_HYMN_THEME =
    ALL_HYMN_THEMES.find((th) => th.id === 'builtin-emerald-peace') || DEFAULT_HYMN_THEME;

export const BIBLE_PREVIEW_SETTINGS: PresenterSettings = {
    ...DEFAULT_SETTINGS,
    background: [
        {
            id: 'onboarding-bible-bg',
            type: 'gradient',
            visible: true,
            opacity: 1,
            blendMode: 'normal',
            gradient: {
                type: 'linear',
                from: '#221c16',
                to: '#0a0908',
                angle: 145,
                cssGradient: 'linear-gradient(145deg, #221c16 0%, #14110e 52%, #0a0908 100%)',
            },
        },
    ],
    font: {
        ...DEFAULT_SETTINGS.font,
        family: 'Lora',
        size: 64,
        color: '#F5F3EF',
        shadow: true,
        shadowColor: 'rgba(0,0,0,0.65)',
        shadowBlur: 18,
        shadowOffsetX: 0,
        shadowOffsetY: 4,
    },
    reference: {
        ...DEFAULT_SETTINGS.reference,
        style: 'classic',
        position: 'bottom',
        color: '#F59E0B',
        opacity: 0.95,
        fontSize: 18,
        fontFamily: 'sans',
    },
    translationLabel: {
        ...DEFAULT_SETTINGS.translationLabel,
        enabled: true,
        color: '#E7E5E4',
        opacity: 0.5,
        fontSize: 13,
        fontFamily: 'sans',
    },
    display: {
        ...DEFAULT_SETTINGS.display,
        padding: {
            top: 40,
            bottom: 40,
            left: 56,
            right: 56,
        },
    },
};

export function resolveSampleVerse(bible: RemoteBibleCatalogEntry): CuratedSampleVerse {
    const curated = CURATED_SAMPLE_VERSES[bible.id];
    if (curated) return curated;
    if (bible.sampleVerse) {
        return {
            bookId: 'ISA',
            bookName: bible.language === 'ru' ? 'Исаия' : 'Isaiah',
            chapter: 53,
            verseNumber: 5,
            text: bible.sampleVerse.text,
        };
    }
    return bible.language === 'ru' ? CURATED_SAMPLE_VERSES['rstm-ru'] : CURATED_SAMPLE_VERSES['kjv-en'];
}

/** Builds a lightweight in-memory IPresentationFile so the real HymnSlideRenderer can render preview slides 1:1. */
export function buildVirtualHymnPresentation(
    hymnalId: string,
    hymn: RemoteHymnalPreviewItem
): IPresentationFile {
    const slides: ICanvasSlide[] = (hymn.s.length > 0 ? hymn.s : [hymn.t]).map((text, idx) => ({
        id: `preview-${hymnalId}-${hymn.n}-${idx}`,
        type: 'normal',
        order: idx,
        blockId: 'default',
        templateId: '',
        content: {
            variables: {
                content: text,
                title: idx === 0 ? hymn.t : '',
            },
            canvasItems: [
                {
                    id: `preview-text-${hymnalId}-${hymn.n}-${idx}`,
                    type: 'text',
                    x: 50,
                    y: 50,
                    width: 90,
                    height: 82,
                    rotation: 0,
                    opacity: 1,
                    zIndex: 1,
                    fills: [],
                    strokes: [],
                    locked: false,
                    visible: true,
                    text: {
                        content: text,
                        fontFamily: 'Lora',
                        fontSize: 62,
                        fontWeight: '400',
                        resizingMode: 'fixed',
                        color: '#FFFFFF',
                        alignHorizontal: 'center',
                        alignVertical: 'middle',
                    },
                },
            ],
        },
    }));

    return {
        id: `preview-pres-${hymnalId}-${hymn.n}`,
        name: `${hymn.n} — ${hymn.t}`,
        hymnalId,
        slides,
        createdAt: new Date(0),
        updatedAt: new Date(0),
    };
}
