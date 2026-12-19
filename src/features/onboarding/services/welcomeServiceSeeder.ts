import { db } from '@/core/db';
import type { ICanvasSlide, IPresentationFile, IServiceFile } from '@/core/types';
import { WELCOME_SUNRISE_ARTWORK, makeShapeItem, makeTextItem } from './welcomeSlideHelpers';

export const WELCOME_SERVICE_ID = 'mirato-welcome-service';
export const WELCOME_PRESENTATION_ID = 'mirato-welcome-presentation';

/**
 * Builds a contemporary Editorial Church Studio Welcome Presentation using 100% built-in
 * Mirato canvas tools (CENTER-anchored `x: 50, y: 50`, `templateId: 'blank'`):
 *  - Slide 1: Asymmetric Swiss-editorial Hero with Lora serif + Inter sans & architectural vector rings
 *  - Slide 2: Layered sanctuary photography + matte editorial Scripture card with vertical accent bar
 *  - Slide 3: Borderless 3-column Bento Grid sermon outline with oversized numerals & vector shapes
 *  - Slide 4: Built-in `minimal_ring` editorial countdown timer on warm studio backdrop
 */
export function buildWelcomePresentation(lang: 'ru' | 'en' = 'ru'): IPresentationFile {
    const isRu = lang === 'ru';
    const now = new Date();

    // 1. HERO — Contemporary asymmetric Swiss-editorial layout
    const slide1: ICanvasSlide = {
        id: 'welcome-slide-hero',
        type: 'normal',
        order: 0,
        blockId: 'default',
        templateId: 'blank',
        label: isRu ? 'Добро пожаловать' : 'Welcome',
        backgroundOverride: [
            {
                id: 'bg-hero-grad',
                type: 'gradient',
                visible: true,
                opacity: 1,
                blendMode: 'normal',
                gradient: {
                    type: 'linear',
                    from: '#0c0a09',
                    to: '#1e1710',
                    angle: 128,
                    stops: [
                        { color: '#0c0a09', offset: 0 },
                        { color: '#14110e', offset: 58 },
                        { color: '#241b11', offset: 100 },
                    ],
                },
            },
        ],
        content: {
            variables: {},
            canvasItems: [
                // Architectural concentric vector rings on right negative space
                makeShapeItem('w-hero-ring-outer', isRu ? 'Внешнее кольцо' : 'Outer Ring', {
                    shapeType: 'circle', x: 84, y: 48, width: 44, height: 78, color: '#f59e0b', opacity: 0.11, innerRadius: 0.96, zIndex: 1,
                }),
                makeShapeItem('w-hero-ring-inner', isRu ? 'Внутреннее кольцо' : 'Inner Ring', {
                    shapeType: 'circle', x: 84, y: 48, width: 28, height: 50, color: '#f5f2eb', opacity: 0.08, innerRadius: 0.95, zIndex: 2,
                }),
                // Top-left editorial kicker pill
                makeShapeItem('w-hero-pill', isRu ? 'Плашка-бейдж' : 'Kicker Pill', {
                    shapeType: 'rect', x: 20.5, y: 23, width: 25, height: 5.8, color: '#231d16', borderRadius: 999, zIndex: 3,
                }),
                makeTextItem('w-hero-kicker', isRu ? 'Метка' : 'Kicker', {
                    content: 'MIRATO CHURCH EDITION',
                    x: 20.5, y: 23, width: 24, height: 4, fontSize: 17, fontFamily: 'Inter', fontWeight: '700',
                    color: '#f59e0b', letterSpacing: 3.5, align: 'center', shadow: false, zIndex: 4,
                }),
                // Main Editorial Serif Headline (left-aligned)
                makeTextItem('w-hero-title', isRu ? 'Заголовок' : 'Headline', {
                    content: isRu ? 'Субботнее\nбогослужение' : 'Sabbath\nWorship',
                    x: 41, y: 46, width: 66, height: 28, fontSize: 98, fontFamily: 'Lora', fontWeight: '700',
                    color: '#f5f2eb', align: 'left', lineHeight: 1.08, zIndex: 5,
                }),
                // Minimal horizontal warm accent rule
                makeShapeItem('w-hero-rule', isRu ? 'Линия-акцент' : 'Accent Rule', {
                    shapeType: 'rect', x: 11.5, y: 66, width: 7, height: 0.55, color: '#f59e0b', borderRadius: 99, zIndex: 6,
                }),
                // Clean subtitle
                makeTextItem('w-hero-sub', isRu ? 'Подзаголовок' : 'Subtitle', {
                    content: isRu
                        ? 'Откройте панель дизайна справа — любой слой\nна этом холсте можно свободно двигать и менять'
                        : 'Open the Design Panel on the right — every layer\non this canvas is live, draggable, and editable',
                    x: 38, y: 77, width: 60, height: 12, fontSize: 28, fontFamily: 'Inter', fontWeight: '400',
                    color: '#a8a29e', align: 'left', lineHeight: 1.4, shadow: false, zIndex: 7,
                }),
            ],
        },
        transition: { type: 'fade', duration: 0.6 },
    };

    // 2. PHOTOGRAPHY & SCRIPTURE — Layered sanctuary photo + matte editorial card
    const slide2: ICanvasSlide = {
        id: 'welcome-slide-photo',
        type: 'normal',
        order: 1,
        blockId: 'default',
        templateId: 'blank',
        label: isRu ? 'Фото и цитата' : 'Photo & Scripture',
        backgroundOverride: [
            {
                id: 'bg-photo-fallback',
                type: 'image',
                visible: false,
                opacity: 0,
                blendMode: 'normal',
                image: { id: 'welcome-sunrise-artwork', url: WELCOME_SUNRISE_ARTWORK, source: 'local', isFromDb: false },
            },
            {
                id: 'bg-photo-artwork',
                type: 'image',
                visible: true,
                opacity: 1,
                blendMode: 'normal',
                image: {
                    id: 'welcome-unsplash-valley',
                    url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1920&q=85',
                    source: 'unsplash',
                    isFromDb: false,
                },
                adjustments: {
                    brightness: 88, contrast: 106, exposure: 0, saturation: 105, vibrance: 0, hue: 0, blur: 0,
                    dimmingColor: '#0c0a09', dimmingOpacity: 0.28,
                },
            },
        ],
        content: {
            variables: {},
            canvasItems: [
                // Solid matte editorial card anchored left
                makeShapeItem('w-photo-card', isRu ? 'Карточка цитаты' : 'Quote Card', {
                    shapeType: 'rect',
                    x: 34,
                    y: 54,
                    width: 54,
                    height: 58,
                    color: '#12100e',
                    opacity: 0.92,
                    borderRadius: 28,
                    zIndex: 2,
                }),
                // Vertical warm accent bar inside card
                makeShapeItem('w-photo-accent', isRu ? 'Вертикальный акцент' : 'Accent Bar', {
                    shapeType: 'rect',
                    x: 11.2,
                    y: 54,
                    width: 0.45,
                    height: 38,
                    color: '#f59e0b',
                    borderRadius: 99,
                    zIndex: 3,
                }),
                // Reference kicker
                makeTextItem('w-photo-ref', isRu ? 'Ссылка Писания' : 'Scripture Reference', {
                    content: isRu ? 'ПСАЛОМ 117:24' : 'PSALM 118:24',
                    x: 36,
                    y: 35,
                    width: 44,
                    height: 5,
                    fontSize: 20,
                    fontFamily: 'Inter',
                    fontWeight: '700',
                    color: '#f59e0b',
                    letterSpacing: 4.5,
                    align: 'left',
                    shadow: false,
                    zIndex: 4,
                }),
                // Editorial Serif Scripture Quote
                makeTextItem('w-photo-verse', isRu ? 'Текст стиха' : 'Scripture Text', {
                    content: isRu
                        ? '«Сей день сотворил Господь:\nвозрадуемся и возвеселимся\nв оный!»'
                        : '“This is the day that the Lord\nhas made; let us rejoice\nand be glad in it.”',
                    x: 36,
                    y: 54,
                    width: 44,
                    height: 26,
                    fontSize: 44,
                    fontFamily: 'Lora',
                    fontWeight: '600',
                    color: '#f5f2eb',
                    align: 'left',
                    lineHeight: 1.32,
                    shadow: false,
                    zIndex: 5,
                }),
                // Subtle footer caption explaining the layers
                makeTextItem('w-photo-caption', isRu ? 'Подпись слоёв' : 'Layer Note', {
                    content: isRu
                        ? 'Фоновое фото + матовая карточка + типографика'
                        : 'Photo backdrop + matte card + editorial serif',
                    x: 36,
                    y: 74,
                    width: 44,
                    height: 5,
                    fontSize: 20,
                    fontFamily: 'Inter',
                    fontWeight: '400',
                    color: '#a8a29e',
                    align: 'left',
                    shadow: false,
                    zIndex: 6,
                }),
            ],
        },
        transition: { type: 'fade', duration: 0.6 },
    };

    // 3. BENTO GRID SERMON OUTLINE — Borderless tonal cards + oversized numerals + vector accents
    const bentoCards = [
        {
            idx: 1,
            num: '01',
            cx: 20.5,
            bg: '#1b1815',
            title: isRu ? 'Слышать Слово' : 'Hear the Word',
            copy: isRu ? 'Открывать сердце\nПисанию каждый день' : 'Open your heart to\nScripture every morning',
            copyColor: '#a8a29e',
            badge: {
                id: 'w-badge-1',
                name: isRu ? 'Фигура 1' : 'Vector Hexagon',
                shapeType: 'polygon' as const,
                polygonSides: 6,
                color: '#2c251d',
            },
        },
        {
            idx: 2,
            num: '02',
            cx: 50,
            bg: '#1b1815',
            title: isRu ? 'Доверять Богу' : 'Trust His Lead',
            copy: isRu ? 'Хранить мир в сердце\nв любых обстоятельствах' : 'Walk in steady peace\nthrough every season',
            copyColor: '#a8a29e',
            badge: {
                id: 'w-badge-2',
                name: isRu ? 'Кольцо 2' : 'Vector Ring',
                shapeType: 'circle' as const,
                innerRadius: 0.62,
                color: '#f59e0b',
                opacity: 0.45,
            },
        },
        {
            idx: 3,
            num: '03',
            cx: 79.5,
            bg: '#231d16',
            title: isRu ? 'Делиться светом' : 'Share His Light',
            copy: isRu ? 'Служить ближним\nлюбовью и заботой' : 'Serve your neighbors\nwith grace and kindness',
            copyColor: '#d6d3d1',
            badge: {
                id: 'w-badge-3',
                name: isRu ? 'Звезда 3' : 'Vector Star',
                shapeType: 'star' as const,
                starPoints: 4,
                color: '#f59e0b',
            },
        },
    ];

    const slide3: ICanvasSlide = {
        id: 'welcome-slide-shapes',
        type: 'normal',
        order: 2,
        blockId: 'default',
        templateId: 'blank',
        label: isRu ? 'План проповеди' : 'Sermon Outline',
        backgroundOverride: [
            {
                id: 'bg-shapes-grad',
                type: 'gradient',
                visible: true,
                opacity: 1,
                blendMode: 'normal',
                gradient: {
                    type: 'linear',
                    from: '#0c0a09',
                    to: '#161310',
                    angle: 155,
                    stops: [
                        { color: '#0c0a09', offset: 0 },
                        { color: '#161310', offset: 100 },
                    ],
                },
            },
        ],
        content: {
            variables: {},
            canvasItems: [
                makeTextItem('w-bento-kicker', isRu ? 'Рубрика' : 'Section Label', {
                    content: isRu ? 'ПЛАН ПРОПОВЕДИ' : 'SERMON OUTLINE',
                    x: 37,
                    y: 12,
                    width: 60,
                    height: 5,
                    fontSize: 18,
                    fontFamily: 'Inter',
                    fontWeight: '700',
                    color: '#f59e0b',
                    letterSpacing: 4.5,
                    align: 'left',
                    shadow: false,
                    zIndex: 2,
                }),
                makeTextItem('w-shapes-heading', isRu ? 'Тема проповеди' : 'Sermon Title', {
                    content: isRu ? 'Три шага живой веры' : 'Three Steps of Living Faith',
                    x: 47,
                    y: 22,
                    width: 80,
                    height: 11,
                    fontSize: 64,
                    fontFamily: 'Lora',
                    fontWeight: '700',
                    color: '#f5f2eb',
                    align: 'left',
                    shadow: false,
                    zIndex: 2,
                }),
                ...bentoCards.flatMap((c) => [
                    makeShapeItem(`w-card-${c.idx}`, isRu ? `Карточка ${c.idx}` : `Bento Card ${c.idx}`, {
                        shapeType: 'rect',
                        x: c.cx,
                        y: 61,
                        width: 27,
                        height: 54,
                        color: c.bg,
                        borderRadius: 28,
                        zIndex: 2,
                    }),
                    makeTextItem(`w-num-${c.idx}`, isRu ? `Номер ${c.num}` : `Numeral ${c.num}`, {
                        content: c.num,
                        x: c.cx - 5.5,
                        y: 44,
                        width: 10,
                        height: 10,
                        fontSize: 54,
                        fontFamily: 'Lora',
                        fontWeight: '700',
                        color: '#f59e0b',
                        align: 'left',
                        shadow: false,
                        zIndex: 3,
                    }),
                    makeShapeItem(c.badge.id, c.badge.name, {
                        shapeType: c.badge.shapeType,
                        polygonSides: c.badge.polygonSides,
                        innerRadius: c.badge.innerRadius,
                        starPoints: c.badge.starPoints,
                        x: c.cx + 8.5,
                        y: 44,
                        width: 3.4,
                        height: 6,
                        color: c.badge.color,
                        opacity: c.badge.opacity,
                        zIndex: 3,
                    }),
                    makeTextItem(`w-card-${c.idx}-title`, isRu ? `Заголовок ${c.idx}` : `Point ${c.idx} Title`, {
                        content: c.title,
                        x: c.cx,
                        y: 61,
                        width: 21,
                        height: 8,
                        fontSize: 32,
                        fontFamily: 'Inter',
                        fontWeight: '700',
                        color: '#f5f2eb',
                        align: 'left',
                        shadow: false,
                        zIndex: 4,
                    }),
                    makeTextItem(`w-card-${c.idx}-txt`, isRu ? `Описание ${c.idx}` : `Point ${c.idx} Copy`, {
                        content: c.copy,
                        x: c.cx,
                        y: 74,
                        width: 21,
                        height: 12,
                        fontSize: 22,
                        fontFamily: 'Inter',
                        fontWeight: '400',
                        color: c.copyColor,
                        align: 'left',
                        lineHeight: 1.4,
                        shadow: false,
                        zIndex: 4,
                    }),
                ]),
            ],
        },
        transition: { type: 'fade', duration: 0.5 },
    };

    // 4. EDITORIAL COUNTDOWN TIMER — Minimal Ring style on warm dark studio backdrop
    const slide4: ICanvasSlide = {
        id: 'welcome-slide-timer',
        type: 'normal',
        order: 3,
        blockId: 'timer',
        templateId: 'blank',
        label: isRu ? 'Таймер до начала' : 'Countdown Timer',
        backgroundOverride: [
            {
                id: 'bg-timer-grad',
                type: 'gradient',
                visible: true,
                opacity: 1,
                blendMode: 'normal',
                gradient: {
                    type: 'linear',
                    from: '#0c0a09',
                    to: '#201810',
                    angle: 145,
                    stops: [
                        { color: '#0c0a09', offset: 0 },
                        { color: '#15120f', offset: 60 },
                        { color: '#241b11', offset: 100 },
                    ],
                },
            },
        ],
        content: { variables: {}, canvasItems: [] },
        timerSettings: {
            duration: 300,
            style: 'flip_clock',
            endAction: 'none',
            subtitle: isRu ? 'До начала субботнего богослужения' : 'Sabbath worship begins shortly',
            prefix: '',
        },
        transition: { type: 'fade', duration: 0.5 },
    };

    return {
        id: WELCOME_PRESENTATION_ID,
        name: isRu ? 'Добро пожаловать в Mirato (демо)' : 'Welcome to Mirato (Demo)',
        isMaster: false,
        serviceId: WELCOME_SERVICE_ID,
        slides: [slide1, slide2, slide3, slide4],
        createdAt: now,
        updatedAt: now,
        lastOpened: now,
    };
}

/**
 * Creates or refreshes the Welcome Service & Welcome Presentation in Dexie
 * so the tour always displays the latest cleanly laid-out slides in the active language.
 */
export async function ensureWelcomeService(lang: 'ru' | 'en' = 'ru', forceRefresh = false): Promise<{
    serviceId: string;
    presentationId: string;
}> {
    const existingPres = await db.presentationFiles.get(WELCOME_PRESENTATION_ID);
    const existingService = await db.serviceFiles.get(WELCOME_SERVICE_ID);

    if (forceRefresh || !existingPres || !existingService) {
        const isRu = lang === 'ru';
        const now = new Date();
        const pres = buildWelcomePresentation(lang);
        const service: IServiceFile = {
            id: WELCOME_SERVICE_ID,
            name: isRu ? 'Субботнее богослужение (демо)' : 'Sabbath Worship (Demo)',
            nameRu: 'Субботнее богослужение (демо)',
            description: isRu
                ? 'Пример порядка субботнего богослужения для знакомства с Mirato'
                : 'Sample Sabbath worship service for the Mirato interactive tour',
            presentationIds: [WELCOME_PRESENTATION_ID],
            masterPresentationId: WELCOME_PRESENTATION_ID,
            createdAt: existingService?.createdAt ?? now,
            updatedAt: now,
            lastOpened: now,
        };

        await db.transaction('rw', [db.presentationFiles, db.serviceFiles], async () => {
            await db.presentationFiles.put(pres);
            await db.serviceFiles.put(service);
        });
    }

    return { serviceId: WELCOME_SERVICE_ID, presentationId: WELCOME_PRESENTATION_ID };
}
