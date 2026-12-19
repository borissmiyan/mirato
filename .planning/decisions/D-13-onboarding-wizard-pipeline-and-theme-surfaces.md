# D-13: First-Run Onboarding Wizard, 2-Stage Install Pipeline & Theme-Adaptive Surfaces

## Status
Accepted

## Date
2026-11-29

## Context
Removing bundled hymnals and Bibles from the installer required a polished, reliable first-run experience where churches choose only the languages, Bible translations, and hymnals they actually use — with live previews, fast archive unpacking, offline `.mrta` file import, and visual cohesion across all 4 color themes (`amber`, `rose`, `blue`, `stone`). Previously, hardcoded amber gradients leaked into non-amber themes, `.mrtp` unpacking was slow due to sequential IndexedDB writes and redundant full-table re-indexing, and skeleton loaders did not match real card layouts.

## Decision
1. **4-Step Onboarding Wizard & Choreography:**
   - Implemented 4-step flow (`language` → `bibles` → `hymnals` → `installing` → `complete`) in `src/features/onboarding/` with 3 distinct offline-bundled sacred artworks (`public/onboarding/sanctuary-{light,arches,sunrise}.jpg`), smooth directional transitions (`onboardingMotion.css`), `Select All` toggles, live Bible/hymnal previews, and a multi-phase completion screen (`OnboardingCompleteStep.tsx`) with subtle chime & haptic feedback (`onboardingFeedback.ts`).
   - Canceling the offline `.mrta` file dialog returns the user to `returnStep` rather than resetting to step 1 (`useOnboardingFlow.ts`).
2. **2-Stage Producer-Consumer Install Pipeline (5–10× Faster):**
   - Network downloads run with concurrency 3 while IndexedDB imports run sequentially to prevent Dexie write contention, surfacing an explicit `'queued'` state (`В очереди на запись…`).
   - `browserMrtaInstaller.ts` unpacks `.mrtp` files in parallel batches (`BATCH_SIZE = 48`) and writes in 250-item `bulkPut` chunks; `biblePackImporter.ts` eliminated the redundant full-table `reindexTranslationVerses` scan since `myBibleParser.ts` already computes search `words` in the worker.
3. **Theme-Adaptive Solid Surfaces & 1:1 Skeletons:**
   - Added solid theme-tinted CSS variables (`--surface-panel`, `--surface-card`, `--surface-card-hover`, `--surface-card-selected`, `--surface-card-active`, `--surface-well`, `--surface-track`) in `globals.css` for all 4 themes and replaced hardcoded gold progress gradients with `bg-accent` + `var(--accent-glow)`.
   - Built `MiratoSpinner` (`src/shared/ui/MiratoSpinner.tsx`) and exact 1:1 full-height `HymnalPreviewSkeleton.tsx` (24 `h-12` rows + 16:9 stage + 10 mini-slide trays) with opt-in `shimmer` in `Skeleton.tsx`.

## Key Invariants
- **No Hardcoded Accent Gradients:** Progress bars, primary loaders, and active states MUST use theme tokens (`bg-accent`, `var(--surface-*)`, `var(--accent-glow)`), never hardcoded `amber-*` hex gradients.
- **1:1 Layout Fidelity for Skeletons:** Loading skeletons MUST mirror the exact geometry of the loaded UI without spinners or invented pseudo-elements.
- **500-Line Component Ceiling:** `OnboardingWizard.tsx` and sibling onboarding components MUST remain ≤ 500 lines.

## Consequences
- **Positive:** 5–10× faster archive installation, crisp visual consistency across all 4 color themes, zero jarring layout shifts during preview loading, and safe cancellation during offline import.
- **Negative / Trade-offs:** Any future theme added to `globals.css` must define the complete `--surface-*` variable set alongside `--accent`.
