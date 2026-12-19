# D-12: External `.mrta` Content Catalog, Dynamic Hymnal Audio Resolution & Beat-Adapted Lyrics

## Status
Accepted

## Date
2026-11-29

## Context
Bundling 7 Russian hymnals (5,300+ `.mrtp` files, ~29 MB) directly inside `extraResources` bloated installers, polluted the main git history with thousands of binary ZIP diffs on every lyric edit, and prevented shipping updated texts or vocal tracks without releasing a new app binary. In addition, `hymns-of-hope-ru` carried hardcoded `audioScopes` inside every `.mrtp` file, whereas newer hymnals were text-only, creating architectural inconsistency and orphan-scope risk whenever slide counts changed.

## Decision
1. **External Content Repository (`borissmiyan/mirato-hymnals`):**
   - All Bibles, hymnal lyrics packs (`*-lyrics.mrta`), offline starter bundles (`mirato-offline-ru.mrta`, `mirato-offline-en.mrta`), and audio packs (`*-minus.mrta`, `*-plus.mrta`) are hosted externally via GitHub Releases and indexed by `catalog.json` + lightweight `previews/*.json`.
   - Removed `bundled-hymnals/` from `package.json` `extraResources`, deleted it from git, and added `bundled-hymnals/` to `.gitignore`. Existing desktop users (`v2.4.x -> v2.5.0`) are protected by the one-time migration in `electron/ipc/hymnDirectories.ts` (`bundled/ -> downloaded/`).
2. **Unified Dynamic Audio Resolution:**
   - Cleared hardcoded `audioScopes` from all 385 `hymns-of-hope-ru` `.mrtp` files (`manifestVersion: 4`) so every hymnal follows one clean invariant: text `.mrtp` files contain zero baked audio scopes.
   - `src/features/presenter/services/hymnAudioResolver.ts` dynamically synthesizes virtual `hymnal-audio://<hymnalId>/[plus/]<num>.ogg` scopes at runtime based on `hymnalId`, `metadata.hymnOrder`, and the selected `audioVariant` (`minus` | `plus`).
   - Installing, updating (`v1 -> v2`), or removing any audio pack in `src/features/settings/components/useHymnalAudioPacks.ts` calls `audioService.dispose()` to immediately evict stale in-memory audio buffers and revoke Blob URLs.
3. **Beat-Adapted Lyrics Pipeline & Catalog Badges:**
   - Vocal tracks across 6 Russian hymnals (+640 new tracks) were encoded to Opus `.ogg`, encrypted into AES-256-GCM `.mrta` archives, and analyzed with STFT BPM + active `music_sec` (`scripts/hymnal-audio-pipeline.py`) to adapt slide grouping (1 line/slide for slow hymns, 2 lines/slide ≤ 4 visual lines for fast tempos, balanced `<br>` breaks without hanging prepositions).
   - Official catalog hymnals display a `Catalog` (`Каталог`) badge in Settings (`HymnalSettingsRow.tsx`), reserving `Custom` (`Свой`) strictly for user-imported hymnals.

## Key Invariants
- **Zero Baked Audio Scopes:** Official hymnal `.mrtp` archives MUST NOT embed hardcoded `audioScopes`; audio binding is always resolved dynamically via `hymnAudioResolver.ts`.
- **Cache Eviction on Pack Mutation:** Any audio pack install, update, or removal MUST invoke `audioService.dispose()`.
- **No Bundled Hymnals in App Repo:** `bundled-hymnals/` MUST NOT be re-committed to the main app repository or re-added to `extraResources`.

## Consequences
- **Positive:** Installers are ~29 MB lighter; main git repo stays clean of binary `.mrtp` churn; lyrics and vocal/instrumental audio packs update independently over the air via `catalog.json` (`manifestVersion` / `version`); offline churches can install everything from a single `mirato-offline-*.mrta` file.
- **Negative / Trade-offs:** Content updates require maintaining `borissmiyan/mirato-hymnals` releases and keeping `catalog.json` hashes (`sha256`, `sizeBytes`) and `src/features/hymns/services/hymnalAudioCatalog.ts` synchronized.
