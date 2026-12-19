import { db } from '@/core/db';
import { IAudioScope, IPresentationFile, ISlide, HymnalAudioVariant } from '@/core/types';
import { IpcService } from '@/core/services/ipcService';
import {
    buildHymnalAudioFileId,
    resolveCanonicalAudioHymnalId,
} from './hymnalAudioCatalog';
import { ensureHymnIndexLoaded, IndexedHymnEntry } from './hymnIndexCache';

interface CandidateRef {
    hymnalId: string;
    hymnOrder: number;
    normTitle: string;
}

let cachedIndexSource: IndexedHymnEntry[] | null = null;
let cachedCandidatesByTitle: Map<string, CandidateRef[]> | null = null;
let cachedAllCandidates: CandidateRef[] = [];

function getIndexedCandidates(entries: IndexedHymnEntry[]): {
    byTitle: Map<string, CandidateRef[]>;
    all: CandidateRef[];
} {
    if (cachedIndexSource === entries && cachedCandidatesByTitle) {
        return { byTitle: cachedCandidatesByTitle, all: cachedAllCandidates };
    }
    const byTitle = new Map<string, CandidateRef[]>();
    const all: CandidateRef[] = [];
    for (const e of entries) {
        if (!e.hymnalId || typeof e.order !== 'number') continue;
        const normTitle = normalizeHymnTitleForAudioFallback(e.title);
        if (normTitle.length < 5) continue;
        const ref: CandidateRef = { hymnalId: e.hymnalId, hymnOrder: e.order, normTitle };
        all.push(ref);
        const list = byTitle.get(normTitle);
        if (list) list.push(ref);
        else byTitle.set(normTitle, [ref]);
    }
    cachedIndexSource = entries;
    cachedCandidatesByTitle = byTitle;
    cachedAllCandidates = all;
    return { byTitle, all };
}

export interface ResolvedHymnAudioTrack {
    fileId: string;
    variant: HymnalAudioVariant;
    sourceHymnalId: string;
    sourceHymnNumber: number;
    availableVariants: { minus: boolean; plus: boolean };
}

export function normalizeHymnTitleForAudioFallback(raw?: string): string {
    return (raw || '')
        .toLowerCase()
        .replace(/ё/g, 'е')
        .replace(/^\s*(?:№|#)?\s*\d+[\.\s\-–—:)]+/, '')
        .replace(/[^a-zа-я0-9]+/gi, ' ')
        .trim();
}

function titlesMatchForAudioFallback(a: string, b: string): boolean {
    if (!a || !b) return false;
    if (a === b) return true;
    const shorter = a.length <= b.length ? a : b;
    const longer = a.length <= b.length ? b : a;
    return shorter.length >= 9 && longer.startsWith(shorter);
}

/**
 * Resolves the best available on-disk audio track for a hymnal presentation,
 * falling back across other installed hymnals (e.g. Hymns of Hope) when the same
 * hymn shares a normalized title ("Коль славен", etc.) and the native pack lacks that track.
 */
export async function resolveEffectiveHymnAudioTrack(
    hymnalId: string,
    hymnOrder: number,
    hymnName: string,
    preferredVariant: HymnalAudioVariant = 'minus'
): Promise<ResolvedHymnAudioTrack | null> {
    const hymnalRec = await db.hymnals.get(hymnalId);
    const canonicalId = resolveCanonicalAudioHymnalId(hymnalId, hymnalRec?.name) || hymnalId;

    const api = IpcService.isElectron() ? window.electron?.ipcRenderer?.hymnalAudio : undefined;
    if (!api?.getAvailableVariants) {
        return {
            fileId: buildHymnalAudioFileId(canonicalId, hymnOrder, preferredVariant),
            variant: preferredVariant,
            sourceHymnalId: canonicalId,
            sourceHymnNumber: hymnOrder,
            availableVariants: { minus: true, plus: false },
        };
    }

    let nativeVariants = { minus: false, plus: false };
    try {
        nativeVariants = await api.getAvailableVariants(canonicalId, hymnOrder);
    } catch {
        nativeVariants = { minus: false, plus: false };
    }

    if (nativeVariants[preferredVariant]) {
        return {
            fileId: buildHymnalAudioFileId(canonicalId, hymnOrder, preferredVariant),
            variant: preferredVariant,
            sourceHymnalId: canonicalId,
            sourceHymnNumber: hymnOrder,
            availableVariants: nativeVariants,
        };
    }

    // Cross-hymnal fallback by normalized hymn title (prioritizing Hymns of Hope)
    // Uses the O(1) in-memory hymn index instead of scanning 5,000+ IndexedDB records with slides.
    const normTitle = normalizeHymnTitleForAudioFallback(hymnName);
    if (normTitle.length >= 5) {
        try {
            const [allHymnals, indexedEntries] = await Promise.all([
                db.hymnals.toArray(),
                ensureHymnIndexLoaded().catch(() => [] as IndexedHymnEntry[]),
            ]);
            const hymnalNameById = new Map(allHymnals.map(h => [h.id, h.name]));

            let matching: CandidateRef[] = [];
            if (indexedEntries.length > 0) {
                const { byTitle, all } = getIndexedCandidates(indexedEntries);
                const exact = (byTitle.get(normTitle) || []).filter(c => c.hymnalId !== hymnalId);
                if (exact.length > 0) {
                    matching = exact;
                } else {
                    matching = all.filter(c => c.hymnalId !== hymnalId && titlesMatchForAudioFallback(normTitle, c.normTitle));
                }
            } else {
                // Lightweight fallback for unit-test environments without populated hymn index snapshot
                const dbCandidates = await db.presentationFiles
                    .filter(p => Boolean(p.hymnalId && p.hymnalId !== hymnalId && typeof p.metadata?.hymnOrder === 'number'))
                    .toArray();
                matching = dbCandidates
                    .map(p => ({
                        hymnalId: p.hymnalId!,
                        hymnOrder: p.metadata!.hymnOrder as number,
                        normTitle: normalizeHymnTitleForAudioFallback(p.name),
                    }))
                    .filter(c => titlesMatchForAudioFallback(normTitle, c.normTitle));
            }

            matching = [...matching].sort((a, b) => {
                const aHop = a.hymnalId === 'hymns-of-hope-ru' ? 0 : 1;
                const bHop = b.hymnalId === 'hymns-of-hope-ru' ? 0 : 1;
                return aHop - bHop;
            });

            for (const cand of matching) {
                const candCanonical = resolveCanonicalAudioHymnalId(
                    cand.hymnalId,
                    hymnalNameById.get(cand.hymnalId)
                ) || cand.hymnalId;
                const candVars = await api.getAvailableVariants(candCanonical, cand.hymnOrder).catch(() => ({ minus: false, plus: false }));
                if (candVars[preferredVariant]) {
                    return {
                        fileId: buildHymnalAudioFileId(candCanonical, cand.hymnOrder, preferredVariant),
                        variant: preferredVariant,
                        sourceHymnalId: candCanonical,
                        sourceHymnNumber: cand.hymnOrder,
                        availableVariants: {
                            minus: nativeVariants.minus || candVars.minus,
                            plus: nativeVariants.plus || candVars.plus,
                        },
                    };
                }
            }
        } catch {
            // Non-fatal: continue with native fallback
        }
    }

    // If preferred variant missing everywhere, fall back to the other native variant if available
    const altVariant: HymnalAudioVariant = preferredVariant === 'plus' ? 'minus' : 'plus';
    if (nativeVariants[altVariant]) {
        return {
            fileId: buildHymnalAudioFileId(canonicalId, hymnOrder, altVariant),
            variant: altVariant,
            sourceHymnalId: canonicalId,
            sourceHymnNumber: hymnOrder,
            availableVariants: nativeVariants,
        };
    }

    return null;
}

/**
 * Synthesizes a virtual IAudioScope covering all slides of a hymnal presentation
 * when no explicit DB audioScopes exist (text-only .mrtp packages + downloaded audio packs).
 */
export async function synthesizeVirtualHymnScope(
    pres: Pick<IPresentationFile, 'id' | 'name' | 'hymnalId' | 'metadata'>,
    slides: ISlide[],
    options?: {
        idPrefix?: string;
        presentationIdOverride?: string;
        variant?: HymnalAudioVariant;
        strategy?: 'auto' | 'manual' | 'delay';
    }
): Promise<IAudioScope | null> {
    if (!pres.hymnalId || typeof pres.metadata?.hymnOrder !== 'number' || slides.length === 0) {
        return null;
    }

    const preferredVariant: HymnalAudioVariant = options?.variant === 'plus' ? 'plus' : 'minus';
    const resolved = await resolveEffectiveHymnAudioTrack(
        pres.hymnalId,
        pres.metadata.hymnOrder,
        pres.name,
        preferredVariant
    );
    if (!resolved) return null;

    const firstId = slides[0].id;
    const lastId = slides[slides.length - 1].id;
    const prefix = options?.idPrefix || 'hymn-virtual-audio';

    return {
        id: `${prefix}:${pres.id}:${resolved.variant}`,
        presentationId: options?.presentationIdOverride || pres.id,
        startSlideId: firstId,
        endSlideId: lastId,
        fileId: resolved.fileId,
        fileName: `${pres.name} (${resolved.variant === 'plus' ? '+' : '-'}).ogg`,
        volume: 1,
        loop: false,
        isGlobal: false,
        isMuted: false,
        strategy: options?.strategy ?? 'auto',
        audioVariant: resolved.variant,
        crossfadeSettings: { fadeInDuration: 0.5, fadeOutDuration: 1.5 },
    };
}
