import { IHymnal } from '@/core/types/hymn';

export const formatHymnCountWord = (count: number): string => {
    const mod10 = count % 10;
    const mod100 = count % 100;
    return mod10 === 1 && mod100 !== 11
        ? 'гимн'
        : (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20))
            ? 'гимна'
            : 'гимнов';
};

export const formatHymnCountLabel = (count: number | undefined, language?: string): string => {
    const safeCount = typeof count === 'number' && Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
    const word = formatHymnCountWord(safeCount);
    const langTag = (language || 'ru').toUpperCase();
    return `${safeCount} ${word} • ${langTag}`;
};

export const formatLanguageLabel = (lang: string): string => {
    const code = (lang || 'ru').toLowerCase();
    const map: Record<string, string> = {
        ru: 'Русский',
        en: 'English',
        de: 'Deutsch',
        uk: 'Українська',
        es: 'Español',
        fr: 'Français',
    };
    return map[code] ?? code.toUpperCase();
};

export const formatHymnalCountLabel = (count: number): string => {
    const mod10 = count % 10;
    const mod100 = count % 100;
    const word = mod10 === 1 && mod100 !== 11
        ? 'сборник'
        : (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20))
            ? 'сборника'
            : 'сборников';
    return `${count} ${word}`;
};

export function calculateHymnalPickerPosition(triggerRect: DOMRect, filteredHymnals: IHymnal[]) {
    const spacing = 8;
    const menuHeight = 520;
    const windowHeight = window.innerHeight;
    const windowWidth = window.innerWidth;

    // Dynamic width based on hymnal titles
    const maxNameLen = filteredHymnals.reduce((max, h) => Math.max(max, h.name?.length || 0), 0);
    const contentWidth = Math.round(150 + maxNameLen * 8.5);
    const minWidth = Math.max(triggerRect.width, 320);
    const maxWidth = Math.min(Math.max(triggerRect.width * 2, 540), windowWidth - 32);
    const width = Math.min(Math.max(contentWidth, minWidth), maxWidth);

    let left = Math.max(16, triggerRect.left);
    if (left + width > windowWidth - 16) {
        left = Math.max(16, windowWidth - width - 16);
    }

    if (triggerRect.top > menuHeight + spacing) {
        return {
            bottom: windowHeight - triggerRect.top + spacing,
            left,
            width,
        };
    }
    return {
        top: triggerRect.bottom + spacing,
        left,
        width,
    };
}
