import { BOOK_ORDER, getBookName } from '@/core/data/bookData';

const EN_TO_RU_MAP: Record<string, string> = {
    q: 'й', w: 'ц', e: 'у', r: 'к', t: 'е', y: 'н', u: 'г', i: 'ш', o: 'щ', p: 'з', '[': 'х', ']': 'ъ',
    a: 'ф', s: 'ы', d: 'в', f: 'а', g: 'п', h: 'р', j: 'о', k: 'л', l: 'д', ';': 'ж', "'": 'э',
    z: 'я', x: 'ч', c: 'с', v: 'м', b: 'и', n: 'т', m: 'ь', ',': 'б', '.': 'ю', '`': 'е',
};

const RU_TO_EN_MAP: Record<string, string> = Object.fromEntries(
    Object.entries(EN_TO_RU_MAP).map(([en, ru]) => [ru, en])
);

/**
 * Converts text typed in the wrong keyboard layout (QWERTY <-> ЙЦУКЕН).
 */
export function convertKeyboardLayout(input: string): string {
    const lower = input.toLowerCase();
    const hasLatin = /[a-z]/.test(lower);
    const hasCyrillic = /[а-яё]/.test(lower);
    if (hasLatin && !hasCyrillic) {
        return Array.from(lower).map(ch => EN_TO_RU_MAP[ch] ?? ch).join('');
    }
    if (hasCyrillic && !hasLatin) {
        return Array.from(lower).map(ch => RU_TO_EN_MAP[ch] ?? ch).join('');
    }
    return lower;
}

/**
 * Normalizes a string for language-tolerant matching (lowercase, ё -> е).
 */
export function normalizeSearchText(text: string): string {
    return text
        .toLowerCase()
        .replace(/ё/g, 'е')
        .replace(/ß/g, 'ss')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Tokenizes text into a normalized array of words for indexing.
 * Removes punctuation, normalizes to lowercase and ё -> е.
 */
export function extractWords(text: string): string[] {
    if (!text) return [];

    return text
        .toLowerCase()
        .replace(/ё/g, 'е')
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .split(/\s+/)
        .filter(word => word.length >= 2);
}

/**
 * Levenshtein distance calculation for fuzzy matching.
 */
export function levenshteinDistance(s1: string, s2: string): number {
    const len1 = s1.length;
    const len2 = s2.length;
    const matrix: number[][] = [];

    for (let i = 0; i <= len1; i++) matrix[i] = [i];
    for (let j = 0; j <= len2; j++) matrix[0][j] = j;

    for (let i = 1; i <= len1; i++) {
        for (let j = 1; j <= len2; j++) {
            const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
            matrix[i][j] = Math.min(
                matrix[i - 1][j] + 1,      // deletion
                matrix[i][j - 1] + 1,      // insertion
                matrix[i - 1][j - 1] + cost // substitution
            );
        }
    }
    return matrix[len1][len2];
}

const BOOK_WISDOM_ALIASES: Record<string, string> = {
    // John & Epistles
    j: 'JHN', jn: 'JHN', joh: 'JHN', ин: 'JHN', иоан: 'JHN', иоанна: 'JHN', иоанн: 'JHN', ів: 'JHN', івана: 'JHN',
    '1j': '1JN', '1jn': '1JN', '1joh': '1JN', '1ин': '1JN', '1иоан': '1JN', '1иоанна': '1JN', '1иоанн': '1JN', '1ів': '1JN',
    '2j': '2JN', '2jn': '2JN', '2joh': '2JN', '2ин': '2JN', '2иоан': '2JN', '2иоанна': '2JN', '2иоанн': '2JN', '2ів': '2JN',
    '3j': '3JN', '3jn': '3JN', '3joh': '3JN', '3ин': '3JN', '3иоан': '3JN', '3иоанна': '3JN', '3иоанн': '3JN', '3ів': '3JN',
    // Pentateuch
    gn: 'GEN', ex: 'EXO', lv: 'LEV', nm: 'NUM', dt: 'DEU',
    быт: 'GEN', бытие: 'GEN', бытия: 'GEN', буття: 'GEN',
    исх: 'EXO', исход: 'EXO', исхода: 'EXO', вихід: 'EXO',
    лев: 'LEV', левит: 'LEV', левита: 'LEV',
    чис: 'NUM', числа: 'NUM', чисел: 'NUM',
    втор: 'DEU', второзаконие: 'DEU', второзакония: 'DEU', повтор: 'DEU',
    // Historical
    нав: 'JOS', навин: 'JOS', навина: 'JOS', иисуснавин: 'JOS', иисусанавина: 'JOS',
    суд: 'JDG', судьи: 'JDG', судей: 'JDG',
    руф: 'RUT', руфь: 'RUT', руфи: 'RUT',
    '1цар': '1SA', '1царств': '1SA', '1сам': '1SA',
    '2цар': '2SA', '2царств': '2SA', '2сам': '2SA',
    '3цар': '1KI', '3царств': '1KI',
    '4цар': '2KI', '4царств': '2KI',
    '1пар': '1CH', '1паралипоменон': '1CH', '1хр': '1CH',
    '2пар': '2CH', '2паралипоменон': '2CH', '2хр': '2CH',
    езд: 'EZR', ездра: 'EZR', ездры: 'EZR',
    неем: 'NEH', неемия: 'NEH', неемии: 'NEH',
    есф: 'EST', есфирь: 'EST', есфири: 'EST',
    // Writings
    иов: 'JOB', иова: 'JOB', йов: 'JOB',
    ps: 'PSA', пс: 'PSA', псалом: 'PSA', псалмы: 'PSA', псалтирь: 'PSA', псалтырь: 'PSA', псалмов: 'PSA',
    spr: 'PRO', прит: 'PRO', притч: 'PRO', притчи: 'PRO', притчей: 'PRO',
    еккл: 'ECC', екклесиаст: 'ECC', екклезиаст: 'ECC', екклесиаста: 'ECC',
    песн: 'SNG', песнь: 'SNG', песньпесней: 'SNG', песни: 'SNG',
    // Prophets
    ис: 'ISA', исаия: 'ISA', исаии: 'ISA', исайя: 'ISA', іс: 'ISA',
    иер: 'JER', иеремия: 'JER', иеремии: 'JER',
    плач: 'LAM', плачиеремии: 'LAM',
    иез: 'EZK', иезекииль: 'EZK', иезекииля: 'EZK',
    дан: 'DAN', даниил: 'DAN', даниила: 'DAN',
    ос: 'HOS', осия: 'HOS', осии: 'HOS',
    иоил: 'JOL', иоиль: 'JOL', иоиля: 'JOL',
    ам: 'AMO', амос: 'AMO', амоса: 'AMO',
    авд: 'OBA', авдий: 'OBA', авдия: 'OBA',
    ион: 'JON', иона: 'JON', ионы: 'JON',
    мих: 'MIC', михей: 'MIC', михея: 'MIC',
    наум: 'NAM', наума: 'NAM',
    авв: 'HAB', аввакум: 'HAB', аввакума: 'HAB',
    соф: 'ZEP', софония: 'ZEP', софонии: 'ZEP',
    агг: 'HAG', аггей: 'HAG', аггея: 'HAG',
    зах: 'ZEC', захария: 'ZEC', захарии: 'ZEC',
    мал: 'MAL', малахия: 'MAL', малахии: 'MAL',
    // Gospels & Acts
    mt: 'MAT', мф: 'MAT', мат: 'MAT', матф: 'MAT', матфей: 'MAT', матфея: 'MAT', мт: 'MAT',
    mk: 'MRK', мк: 'MRK', мар: 'MRK', марк: 'MRK', марка: 'MRK',
    lk: 'LUK', лк: 'LUK', лук: 'LUK', лука: 'LUK', луки: 'LUK',
    apg: 'ACT', деян: 'ACT', деяния: 'ACT', деяний: 'ACT', діяння: 'ACT',
    // Epistles & Revelation
    rom: 'ROM', рим: 'ROM', римлянам: 'ROM', римлян: 'ROM',
    '1кор': '1CO', '1коринфянам': '1CO', '1коринфян': '1CO',
    '2кор': '2CO', '2коринфянам': '2CO', '2коринфян': '2CO',
    гал: 'GAL', галатам: 'GAL', галатов: 'GAL',
    еф: 'EPH', ефесянам: 'EPH', ефесян: 'EPH',
    флп: 'PHP', фил: 'PHP', филиппийцам: 'PHP', филиппийцев: 'PHP',
    кол: 'COL', колоссянам: 'COL', колосянам: 'COL',
    '1фес': '1TH', '1фессалоникийцам': '1TH', '1сол': '1TH', '1солунянам': '1TH',
    '2фес': '2TH', '2фессалоникийцам': '2TH', '2сол': '2TH', '2солунянам': '2TH',
    '1тим': '1TI', '1тимофею': '1TI', '1тимофей': '1TI',
    '2тим': '2TI', '2тимофею': '2TI', '2тимофей': '2TI',
    тит: 'TIT', титa: 'TIT', титу: 'TIT',
    флм: 'PHM', филимону: 'PHM', филимон: 'PHM',
    евр: 'HEB', евреям: 'HEB', евреев: 'HEB', євр: 'HEB',
    иак: 'JAS', иакова: 'JAS', иаков: 'JAS', як: 'JAS', якова: 'JAS',
    '1пет': '1PE', '1петра': '1PE', '1петр': '1PE',
    '2пет': '2PE', '2петра': '2PE', '2петр': '2PE',
    иуд: 'JUD', иуды: 'JUD', иуда: 'JUD', юд: 'JUD',
    offb: 'REV', откр: 'REV', отк: 'REV', откровение: 'REV', откровения: 'REV', откровениеиоанна: 'REV', апокалипсис: 'REV', обявлення: 'REV',
};

function cleanBookInput(raw: string): string {
    return normalizeSearchText(raw)
        .replace(/^(\d)\s*[-–—]?\s*(?:е|я|ое|ая|st|nd|rd|th)(?=$|\s)/i, '$1')
        .replace(/(?:^|(?<=\s))(?:евангелие\s+от|послание\s+(?:апостола\s+павла\s+)?(?:к|ко)?|соборное\s+послание\s+(?:к|ко)?|книга\s+(?:пророка\s+)?|пророк(?:а)?|святого|апостола|св\.?|ап\.?|book\s+of|gospel\s+of|epistle\s+to)(?=$|\s)/gi, ' ')
        .replace(/[\s.,\-–—']/g, '');
}

let cachedCandidates: { id: string; matches: string[] }[] | null = null;

function getBookCandidates(): { id: string; matches: string[] }[] {
    if (cachedCandidates) return cachedCandidates;
    cachedCandidates = BOOK_ORDER.map(b => {
        const names = new Set<string>();
        names.add(b.id.toLowerCase());
        ['en', 'ru', 'uk', 'de'].forEach(l => {
            const name = normalizeSearchText(getBookName(b.id, l)).replace(/[\s.,\-']/g, '');
            names.add(name);
        });
        return { id: b.id, matches: Array.from(names) };
    });
    return cachedCandidates;
}

function resolveBookCore(query: string, lang: string): { id: string; name: string; isCorrected: boolean } | null {
    if (!query) return null;

    // 1. Direct 3-char standard ID match
    const upperQuery = query.toUpperCase();
    if (BOOK_ORDER.some(b => b.id === upperQuery)) {
        return { id: upperQuery, name: getBookName(upperQuery, lang), isCorrected: false };
    }

    const candidates = getBookCandidates();

    // 2. Exact candidate match
    for (const c of candidates) {
        if (c.matches.some(m => m === query)) {
            return { id: c.id, name: getBookName(c.id, lang), isCorrected: false };
        }
    }

    // 3. Curated aliases & Russian/Ukrainian/German/English inflections
    if (BOOK_WISDOM_ALIASES[query]) {
        const id = BOOK_WISDOM_ALIASES[query];
        return { id, name: getBookName(id, lang), isCorrected: false };
    }

    // 4. Exact prefix match (require at least 2 chars to avoid single-letter collisions)
    if (query.length >= 2) {
        for (const c of candidates) {
            if (c.matches.some(m => m.startsWith(query))) {
                return { id: c.id, name: getBookName(c.id, lang), isCorrected: true };
            }
        }
        for (const [alias, id] of Object.entries(BOOK_WISDOM_ALIASES)) {
            if (alias.startsWith(query)) {
                return { id, name: getBookName(id, lang), isCorrected: true };
            }
        }
    }

    // 5. Fuzzy Levenshtein match (for typos like "Genisis", "Иоана")
    let bestMatch: { id: string; distance: number } | null = null;
    const maxAllowedDist = query.length >= 6 ? 2 : 1;
    for (const c of candidates) {
        for (const m of c.matches) {
            if (Math.abs(m.length - query.length) > 2) continue;
            const dist = levenshteinDistance(query, m);
            if (dist <= maxAllowedDist && (!bestMatch || dist < bestMatch.distance)) {
                bestMatch = { id: c.id, distance: dist };
            }
        }
    }

    if (bestMatch) {
        return { id: bestMatch.id, name: getBookName(bestMatch.id, lang), isCorrected: true };
    }

    return null;
}

/**
 * Intelligent book name resolution.
 * Handles abbreviations, inflections, typos, natural phrasing, and wrong keyboard layout (QWERTY <-> ЙЦУКЕН).
 */
export function findBookIdFuzzy(input: string, lang: string = 'en'): { id: string; name: string; isCorrected: boolean } | null {
    const query = cleanBookInput(input);
    if (!query) return null;

    const direct = resolveBookCore(query, lang);
    if (direct) return direct;

    // Fallback: try opposite keyboard layout (e.g., "By" -> "Ин", "Hbv" -> "Рим")
    const converted = cleanBookInput(convertKeyboardLayout(input));
    if (converted && converted !== query) {
        const layoutMatch = resolveBookCore(converted, lang);
        if (layoutMatch) {
            return { ...layoutMatch, isCorrected: true };
        }
    }

    return null;
}
