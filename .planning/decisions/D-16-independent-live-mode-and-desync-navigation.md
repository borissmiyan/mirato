# D-16: Independent Live Broadcast Mode vs Workspace Mode, Background Live Navigation & Zero-Glow Design Rule

## Status
Accepted

## Date
2026-11-29

## Context
During live church services, operators frequently switch between Presentations, Hymns, and Bible to prepare upcoming slides or locate Scripture passages while another mode is currently live on the projector. Previously, switching between Bible and Presentations could disrupt the projector broadcast or allow single clicks in Bible to overwrite a live slide, arrow keys did not distinguish between workspace preview vs background live broadcast during cross-mode desync, and mode desync had no visual indicator on the mode picker. Additionally, the design system needed an explicit no-glow invariant.

## Decision
1. **Separate Live Broadcast Mode (`liveBroadcastModeAtom`):**
   - Added `liveBroadcastModeAtom` (`'scripture' | 'presentation' | null`) in `src/core/store/uiAtoms.ts`, updated strictly by `liveSyncService.showVerse()`, `showMultiVerses()`, `showSlide()`, `clear()`, and `closeProjector()`.
   - Switching `appModeAtom` (workspace mode: `scripture` | `presentation` | `hymns`) never interrupts the active projector, StageView, Remote, audio, video, or timers.
   - `bibleStore.clickVerse()` always updates preview and records the verse in `historyStore`, but only updates the projector if `projectorIsLive && !isMultiVerseMode && liveBroadcastMode !== 'presentation'`. Taking over live from a presentation requires explicit `Enter` (`commitToProjector()`) or the Go Live button, fading out playing audio (`audioService.stopAll(1.0)`).
   - `useControllerRemoteSync` broadcasts `liveBroadcastMode || appMode` so Mobile Remote and StageView always mirror Live.
2. **Desync-Aware Keyboard Navigation (`useGlobalShortcuts.ts`):**
   - When `liveBroadcastMode === workspaceMode` (synced): plain arrows control Live (existing linked behavior).
   - When `liveBroadcastMode !== workspaceMode` (desynced): plain arrows navigate **Preview** in the operator's current workspace; **`Cmd/Ctrl + Arrows`** safely navigate **Live** in the background (`targetModeOverride`); **`Enter`** takes over Live with the current workspace preview; **`Space`** remains Play/Pause for live media.
3. **Mode Picker Desync Indicator (Zero Glow) & Per-Item History Deletion:**
   - Added the **NO GLOW EFFECTS** rule to `DESIGN-AI.md` (zero box-shadow/drop-shadow glows on buttons, pickers, badges, or icons).
   - `NavigationHeader.tsx` shows a crisp 1px `border-accent/70` outline (no glow, no icon dot) and a standard `<Tooltip>` (`В эфире: ... • Нажмите Enter, чтобы переключить эфир`) when desynced; `ModePicker.tsx` displays a `LIVE` badge next to the active live mode.
   - Added `removeFromHistory(index)` in `historyStore.ts` and per-verse delete buttons in `HistoryPanel.tsx`.

## Key Invariants
- **Workspace Switch Never Mutates Live:** Changing `appModeAtom` MUST NEVER emit `set-app-mode` or overwrite the projector unless the operator explicitly commits content (`Enter` / Go Live).
- **No Glow Effects:** Interactive chrome (buttons, mode pickers, badges, icons) MUST NOT use glow shadows; communicate state via crisp 1px borders, badges, and tooltips.
- **Stage & Remote Follow Live:** StageView and Mobile Remote MUST reflect `liveBroadcastMode`, independent of the operator's workspace mode.

## Consequences
- **Positive:** Zero accidental screen disruptions when searching Bible verses during songs/sermons; safe background live control via `Cmd/Ctrl + Arrows`; unobtrusive desync awareness on the mode picker; clean individual verse history management.
- **Negative / Trade-offs:** Operators switching modes while live must press `Enter` (or click the projector Go Live button) to hand over the projector to the new mode.
