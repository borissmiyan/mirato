# D-14: Optical Hymn Typography Calibration & Self-Updating Marketing Website

## Status
Accepted

## Date
2026-11-29

## Context
1. Hymn lyrics rendered from `.mrtp` archives appeared too small on church projectors due to narrow legacy text boxes (`~63%` width) and uniform `lineHeight` across fonts with very different x-heights and ascenders.
2. The marketing website (`website/`, deployed on Cloudflare Workers as `mirato-website`) hardcoded `APP_VERSION` and GitHub Release download URLs in `landingData.ts`, requiring a manual code edit and redeploy on every app release, and offered no way for offline churches to download `.mrta` starter packs directly.

## Decision
1. **Optical Hymn Typography & Wide Text Box:**
   - Expanded hymn text boxes in `hymnThemeMaterializer.ts`, `hymnThemeConstants.ts`, and `hymnThemePresets.ts` to `90%` width centered (`86%` side-anchored) and `82%` height, with a `< 88%` safeguard that automatically widens legacy `.mrtp` boxes.
   - Calibrated base font sizes (`86–108px` on `1920×1080`, `74–78px` Lower Third) and per-typeface `lineHeight` (`1.18–1.32`), bumping built-in theme `updatedAt: 3` in `hymnThemeService.ts` so existing IndexedDB installations refresh automatically.
2. **Self-Updating Download Links & Offline Bundles on `mirato-website`:**
   - Created `website/src/hooks/useLatestRelease.ts` to fetch `https://api.github.com/repos/borissmiyan/mirato/releases/latest` (with automatic fallback to `/releases?per_page=1` for pre-releases and static `landingData.ts` fallback offline, cached 15 min in `sessionStorage`), dynamically updating version labels and all 5 platform installers across `Navbar`, `HeroScrollStage`, `DownloadSection`, and `Footer`.
   - Fetches `starterPacks` from `borissmiyan/mirato-hymnals/main/catalog.json` and exposes an **Offline Packages (Bibles + Hymnals)** download block (`mirato-offline-ru.mrta`, `mirato-offline-en.mrta`) plus a link to `ru-audio-packs-v1` directly in `DownloadSection.tsx`.

## Key Invariants
- **Legacy Box Safeguard:** `hymnThemeMaterializer.ts` MUST normalize narrow legacy hymn text boxes (`< 88%`) to the calibrated wide box so beat-adapted lines never wrap prematurely.
- **Zero-Breakage Website Downloads:** `useLatestRelease.ts` MUST always preserve a valid static fallback when GitHub API is rate-limited or unreachable.

## Consequences
- **Positive:** Dramatically improved readability from the back row of a sanctuary across all built-in fonts; future app releases (`v2.5.0+`) appear on the website automatically without redeploying `mirato-website`; offline churches can download both the installer and the `.mrta` starter bundle from one page.
- **Negative / Trade-offs:** GitHub unauthenticated API rate limits (60 req/hr per IP) are mitigated via 15-minute `sessionStorage` caching and static fallback, but heavy bursts from a single shared NAT IP will gracefully fall back to the baked-in release version.
