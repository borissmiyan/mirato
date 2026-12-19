import type { IHymnal } from '@/core/types/hymn';
import type { HymnalAudioPackEntry, HymnalAudioPackPart, HymnalAudioVariant } from './hymnalAudioCatalog';
import { getAudioPackStorageKey } from './hymnalAudioCatalog';

export const DEFAULT_REMOTE_CATALOG_URL =
    'https://raw.githubusercontent.com/borissmiyan/mirato-hymnals/main/catalog.json';

const CATALOG_CACHE_KEY = 'mirato_remote_hymnal_catalog_v2';
const CATALOG_URL_OVERRIDE_KEY = 'mirato_remote_catalog_url_override';
const CATALOG_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

export interface RemoteHymnalPreviewItem {
    n: number;
    t: string;
    s: string[];
}

export interface RemoteHymnalPreview {
    id: string;
    name: string;
    hymns: RemoteHymnalPreviewItem[];
}

export interface RemoteBibleSampleVerse {
    ref: string;
    text: string;
}

export interface RemotePackDownloadSpec {
    url: string;
    sizeBytes: number;
    sha256?: string;
    parts?: HymnalAudioPackPart[];
}

export interface RemoteAudioPackSpec extends RemotePackDownloadSpec {
    version: number;
    trackCount: number;
}

export interface RemoteHymnalCatalogEntry {
    id: string;
    name: string;
    language: string;
    publisher?: string;
    year?: number;
    description?: string;
    hymnCount: number;
    manifestVersion: number;
    previewUrl?: string;
    lyricsPack?: RemotePackDownloadSpec;
    audioPacks?: {
        minus?: RemoteAudioPackSpec;
        plus?: RemoteAudioPackSpec;
    };
}

export interface RemoteBibleCatalogEntry {
    id: string;
    name: string;
    shortName?: string;
    language: string;
    description?: string;
    sampleVerse?: RemoteBibleSampleVerse;
    isDefault?: boolean;
    url: string;
    sizeBytes: number;
    sha256?: string;
}

export interface RemoteStarterPackEntry {
    id: string;
    language: string;
    name: string;
    url: string;
    sizeBytes: number;
    sha256?: string;
}

export interface RemoteHymnalCatalog {
    schemaVersion: number;
    updatedAt?: string;
    hymnals: RemoteHymnalCatalogEntry[];
    bibles?: RemoteBibleCatalogEntry[];
    starterPacks?: RemoteStarterPackEntry[];
}

interface CachedCatalogRecord {
    fetchedAt: number;
    etag?: string;
    catalog: RemoteHymnalCatalog;
}

function isRecord(v: unknown): v is Record<string, unknown> {
    return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function parseParts(raw: unknown): HymnalAudioPackPart[] | undefined {
    if (!Array.isArray(raw)) return undefined;
    const parts: HymnalAudioPackPart[] = [];
    for (const item of raw) {
        if (!isRecord(item) || typeof item.url !== 'string' || !item.url.trim()) continue;
        parts.push({
            url: item.url.trim(),
            sha256: typeof item.sha256 === 'string' ? item.sha256.trim() : '',
            sizeBytes: typeof item.sizeBytes === 'number' && Number.isFinite(item.sizeBytes) ? item.sizeBytes : 0,
        });
    }
    return parts.length > 0 ? parts : undefined;
}

function parseDownloadSpec(raw: unknown): RemotePackDownloadSpec | undefined {
    if (!isRecord(raw)) return undefined;
    const url = typeof raw.url === 'string' ? raw.url.trim() : '';
    const parts = parseParts(raw.parts);
    if (!url && !parts) return undefined;
    return {
        url,
        sizeBytes: typeof raw.sizeBytes === 'number' && Number.isFinite(raw.sizeBytes) ? raw.sizeBytes : 0,
        sha256: typeof raw.sha256 === 'string' && raw.sha256.trim() ? raw.sha256.trim() : undefined,
        parts,
    };
}

function parseAudioSpec(raw: unknown): RemoteAudioPackSpec | undefined {
    const base = parseDownloadSpec(raw);
    if (!base || !isRecord(raw)) return undefined;
    return {
        ...base,
        version: typeof raw.version === 'number' && Number.isFinite(raw.version) ? raw.version : 1,
        trackCount: typeof raw.trackCount === 'number' && Number.isFinite(raw.trackCount) ? raw.trackCount : 0,
    };
}

/**
 * Strictly validates an untrusted JSON payload into a typed RemoteHymnalCatalog.
 * Returns null if the top-level structure is invalid.
 */
export function parseRemoteCatalog(raw: unknown): RemoteHymnalCatalog | null {
    if (!isRecord(raw) || !Array.isArray(raw.hymnals)) return null;
    const schemaVersion = typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 1;
    const hymnals: RemoteHymnalCatalogEntry[] = [];

    for (const item of raw.hymnals) {
        if (!isRecord(item)) continue;
        const id = typeof item.id === 'string' ? item.id.trim() : '';
        const name = typeof item.name === 'string' ? item.name.trim() : '';
        const language = typeof item.language === 'string' ? item.language.trim().toLowerCase() : 'ru';
        if (!id || !name) continue;

        const lyricsPack = parseDownloadSpec(item.lyricsPack);
        const rawAudio = isRecord(item.audioPacks) ? item.audioPacks : undefined;
        const minus = rawAudio ? parseAudioSpec(rawAudio.minus) : undefined;
        const plus = rawAudio ? parseAudioSpec(rawAudio.plus) : undefined;

        hymnals.push({
            id,
            name,
            language: language || 'ru',
            publisher: typeof item.publisher === 'string' ? item.publisher : undefined,
            year: typeof item.year === 'number' ? item.year : undefined,
            description: typeof item.description === 'string' ? item.description : undefined,
            hymnCount: typeof item.hymnCount === 'number' && Number.isFinite(item.hymnCount) ? item.hymnCount : 0,
            manifestVersion: typeof item.manifestVersion === 'number' && Number.isFinite(item.manifestVersion) ? item.manifestVersion : 1,
            previewUrl: typeof item.previewUrl === 'string' && item.previewUrl.trim() ? item.previewUrl.trim() : undefined,
            lyricsPack,
            audioPacks: (minus || plus) ? { minus, plus } : undefined,
        });
    }

    const bibles: RemoteBibleCatalogEntry[] = [];
    if (Array.isArray(raw.bibles)) {
        for (const b of raw.bibles) {
            if (!isRecord(b)) continue;
            const id = typeof b.id === 'string' ? b.id.trim() : '';
            const name = typeof b.name === 'string' ? b.name.trim() : '';
            const url = typeof b.url === 'string' ? b.url.trim() : '';
            if (!id || !name || !url) continue;
            const rawSample = isRecord(b.sampleVerse)
                && typeof b.sampleVerse.ref === 'string'
                && typeof b.sampleVerse.text === 'string'
                ? { ref: b.sampleVerse.ref.trim(), text: b.sampleVerse.text.trim() }
                : undefined;
            bibles.push({
                id,
                name,
                shortName: typeof b.shortName === 'string' ? b.shortName.trim() : undefined,
                language: typeof b.language === 'string' ? b.language.trim().toLowerCase() : 'ru',
                description: typeof b.description === 'string' ? b.description : undefined,
                sampleVerse: rawSample,
                isDefault: b.isDefault === true,
                url,
                sizeBytes: typeof b.sizeBytes === 'number' && Number.isFinite(b.sizeBytes) ? b.sizeBytes : 0,
                sha256: typeof b.sha256 === 'string' && b.sha256.trim() ? b.sha256.trim() : undefined,
            });
        }
    }

    const starterPacks: RemoteStarterPackEntry[] = [];
    if (Array.isArray(raw.starterPacks)) {
        for (const sp of raw.starterPacks) {
            if (!isRecord(sp)) continue;
            const id = typeof sp.id === 'string' ? sp.id.trim() : '';
            const name = typeof sp.name === 'string' ? sp.name.trim() : '';
            const url = typeof sp.url === 'string' ? sp.url.trim() : '';
            if (!id || !name || !url) continue;
            starterPacks.push({
                id,
                language: typeof sp.language === 'string' ? sp.language.trim().toLowerCase() : 'ru',
                name,
                url,
                sizeBytes: typeof sp.sizeBytes === 'number' && Number.isFinite(sp.sizeBytes) ? sp.sizeBytes : 0,
                sha256: typeof sp.sha256 === 'string' && sp.sha256.trim() ? sp.sha256.trim() : undefined,
            });
        }
    }

    return {
        schemaVersion,
        updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
        hymnals,
        ...(bibles.length > 0 ? { bibles } : {}),
        ...(starterPacks.length > 0 ? { starterPacks } : {}),
    };
}

export function getRemoteCatalogUrl(): string {
    try {
        const override = localStorage.getItem(CATALOG_URL_OVERRIDE_KEY);
        if (override && /^https?:\/\//i.test(override.trim())) return override.trim();
    } catch { /* ignore storage errors */ }
    return DEFAULT_REMOTE_CATALOG_URL;
}

export function readCachedRemoteCatalog(): CachedCatalogRecord | null {
    try {
        const raw = localStorage.getItem(CATALOG_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<CachedCatalogRecord>;
        if (!parsed || typeof parsed.fetchedAt !== 'number') return null;
        const catalog = parseRemoteCatalog(parsed.catalog);
        if (!catalog) return null;
        return { fetchedAt: parsed.fetchedAt, etag: parsed.etag, catalog };
    } catch {
        return null;
    }
}

export function writeCachedRemoteCatalog(catalog: RemoteHymnalCatalog, etag?: string): void {
    try {
        const record: CachedCatalogRecord = { fetchedAt: Date.now(), etag, catalog };
        localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(record));
    } catch { /* ignore quota errors */ }
}

/**
 * Fetches the remote hymnal catalog via Electron main IPC (no CORS, 8s timeout),
 * falling back silently to cached data when offline or when remote catalog.json is not yet published.
 */
export async function fetchRemoteHymnalCatalog(options?: { force?: boolean }): Promise<{
    catalog: RemoteHymnalCatalog | null;
    fromCache: boolean;
    error?: string;
}> {
    const cached = readCachedRemoteCatalog();
    if (!options?.force && cached && Date.now() - cached.fetchedAt < CATALOG_TTL_MS) {
        return { catalog: cached.catalog, fromCache: true };
    }

    const packsApi = window.electron?.ipcRenderer?.hymnalPacks;
    if (!packsApi) {
        // Browser / localhost dev mode fallback (raw.githubusercontent.com allows CORS GET)
        try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 8000);
            const res = await fetch(getRemoteCatalogUrl(), { signal: controller.signal });
            clearTimeout(timer);
            if (res.ok) {
                const raw = await res.json();
                const parsed = parseRemoteCatalog(raw);
                if (parsed) {
                    writeCachedRemoteCatalog(parsed);
                    return { catalog: parsed, fromCache: false };
                }
            }
        } catch { /* fall back to cache */ }
        return { catalog: cached?.catalog ?? null, fromCache: Boolean(cached) };
    }

    const res = await packsApi.fetchCatalog({
        url: getRemoteCatalogUrl(),
        etag: options?.force ? undefined : cached?.etag,
    });

    if (res.ok && res.notModified && cached) {
        writeCachedRemoteCatalog(cached.catalog, res.etag ?? cached.etag);
        return { catalog: cached.catalog, fromCache: true };
    }

    if (res.ok && res.data) {
        const parsed = parseRemoteCatalog(res.data);
        if (parsed) {
            writeCachedRemoteCatalog(parsed, res.etag);
            return { catalog: parsed, fromCache: false };
        }
    }

    return {
        catalog: cached?.catalog ?? null,
        fromCache: Boolean(cached),
        error: res.error,
    };
}

/**
 * Merges built-in audio packs with any remote catalog audio packs.
 * Remote entries supersede built-in entries for the same (hymnalId, variant) key when newer or new.
 */
export function mergeAudioCatalogs(
    builtin: HymnalAudioPackEntry[],
    remote: RemoteHymnalCatalog | null
): HymnalAudioPackEntry[] {
    const byKey = new Map<string, HymnalAudioPackEntry>();
    for (const pack of builtin) {
        byKey.set(getAudioPackStorageKey(pack.hymnalId, pack.variant ?? 'minus'), pack);
    }

    if (remote) {
        for (const h of remote.hymnals) {
            const variants: Array<[HymnalAudioVariant, RemoteAudioPackSpec | undefined]> = [
                ['minus', h.audioPacks?.minus],
                ['plus', h.audioPacks?.plus],
            ];
            for (const [variant, spec] of variants) {
                if (!spec) continue;
                const key = getAudioPackStorageKey(h.id, variant);
                const existing = byKey.get(key);
                if (!existing || spec.version >= existing.version) {
                    byKey.set(key, {
                        hymnalId: h.id,
                        name: h.name,
                        language: h.language,
                        variant,
                        version: spec.version,
                        trackCount: spec.trackCount,
                        sizeBytes: spec.sizeBytes,
                        sha256: spec.sha256 ?? '',
                        downloadUrl: spec.url,
                        parts: spec.parts,
                    });
                }
            }
        }
    }

    return Array.from(byKey.values());
}

/**
 * Splits remote catalog hymnals into:
 * - `availableToDownload`: remote hymnals with a lyricsPack not yet installed locally
 * - `updatesByHymnalId`: locally installed hymnals that have a newer `manifestVersion` remotely
 */
export function computeCatalogDiff(
    remote: RemoteHymnalCatalog | null,
    localHymnals: IHymnal[]
): {
    availableToDownload: RemoteHymnalCatalogEntry[];
    updatesByHymnalId: Record<string, RemoteHymnalCatalogEntry>;
} {
    if (!remote) return { availableToDownload: [], updatesByHymnalId: {} };

    const localById = new Map(localHymnals.map(h => [h.id, h]));
    const availableToDownload: RemoteHymnalCatalogEntry[] = [];
    const updatesByHymnalId: Record<string, RemoteHymnalCatalogEntry> = {};

    for (const entry of remote.hymnals) {
        if (!entry.lyricsPack) continue;
        const local = localById.get(entry.id);
        if (!local) {
            availableToDownload.push(entry);
        } else if (entry.manifestVersion > (local.syncedManifestVersion ?? 0)) {
            updatesByHymnalId[entry.id] = entry;
        }
    }

    return { availableToDownload, updatesByHymnalId };
}
