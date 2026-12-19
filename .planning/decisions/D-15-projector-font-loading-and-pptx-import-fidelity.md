# D-15: Secondary-Window Font Loading & Full-Fidelity PPTX Import Engine

## Status
Accepted

## Date
2026-11-29

## Context
1. Secondary Electron windows (`projector.html` → `ProjectorView`, `stage.html`) run in separate Chromium documents with their own `document.fonts` FontFaceSet. Bundled lazy `@fontsource/*` fonts and custom `.ttf`/`.otf` fonts stored in `db.mediaPool` were only loaded in the main window, causing projector displays to fall back to serif system fonts (especially for monospace fonts like `Consolas`, `Menlo`, `Courier New`, `JetBrains Mono`).
2. `PptxImportService` dropped slide background images (placed in `canvasItems` with `fills: []` instead of `backgroundOverride`), ignored gradients/`<p:bgRef>`, inverted dark-theme colors by ignoring `<p:clrMap>`, ignored DrawingML color transforms (`lumMod`/`lumOff`/`tint`/`shade`/`alpha`), let parent `defRPr` overwrite explicit `rPr` bold/italic flags, skipped `<p:txStyles>` and `normAutofit`, discarded text-free vector shapes, and ignored `<p:grpSp>` coordinate transforms.

## Decision
1. **Per-Window Font Hydration & Clean Monospace Stack:**
   - Added cached `fontInstallerService.ensureFontLoaded(rawFont, weight, style)` (`src/core/services/fontInstallerService.ts`) and invoked it inside `CanvasItemView.tsx`, `VerseDisplay.tsx`, `MultiVerseDisplay.tsx`, and `ParallelVerseDisplay.tsx` so every window (Controller, Projector, Stage) hydrates `@fontsource` and `db.mediaPool` custom fonts into its own `document.fonts`.
   - Expanded monospace detection in `src/core/utils/fontResolver.ts` (`mono` alias, `Consolas`, `Courier`, `Menlo`, `Monaco`, `Inconsolata`, `JetBrains`, `Cascadia`, `Iosevka`) with a clean sans-serif monospace fallback chain (`"SF Mono", "JetBrains Mono", "Consolas", "Menlo", "Monaco", monospace`) and unified `SlideContentRenderer.tsx` and Bible displays to use `resolveFontFamily()`.
2. **Full-Fidelity PPTX Import (`src/features/presenter/services/pptx/`):**
   - Created `pptxColorUtils.ts` for direct-child fill lookup (`noFill`, `solidFill`, `gradFill`), DrawingML color modifiers (`lumMod`, `lumOff`, `tint`, `shade`, `alpha`), and slideMaster `<p:clrMap>` mapping.
   - Created `pptxTableProcessor.ts` to import PowerPoint `<p:graphicFrame>` → `<a:tbl>` tables into aligned grids of editable canvas cells (preserving column widths, row heights, spans, fills, borders, and text styles).
   - Updated `pptxBackgroundResolver.ts` to emit proper `slide.backgroundOverride` layers for images, gradients, `<p:bgRef>`, and default theme `bg1`.
   - Updated `pptxXmlUtils.ts`, `pptxShapeProcessor.ts`, and `PptxImportService.ts` to preserve explicit run formatting (`boolean | null` specificity), inherit `<p:txStyles>` (`titleStyle`/`bodyStyle`/`otherStyle`) and `normAutofit fontScale`, preserve list bullets/numbering (`<a:buChar>`, `<a:buAutoNum>`), preserve mixed inline run styling via `<span>` HTML, emit decorative text-free shapes as `type: 'shape'`, carry non-placeholder master/layout decorations beneath slide content, and compose `<p:grpSp>` group transforms recursively.

## Key Invariants
- **Secondary Window Font Parity:** Any text item rendered via `CanvasItemView` MUST hydrate its font in the active window's `document.fonts` via `fontInstallerService.ensureFontLoaded()`.
- **Direct-Child Fill Lookup:** PPTX shape/background fill resolvers MUST inspect only direct child fill nodes (`getDirectChild`) and honor `<a:noFill/>`, never leaking nested `<a:ln>` border colors.
- **Specificity Preservation:** Run-level `rPr` flags MUST never be overwritten by `defRPr`, layout, or master defaults.

## Consequences
- **Positive:** Identical typography (including monospace and custom fonts) between preview and projector; accurate PowerPoint backgrounds, gradients, dark-theme colors, fonts, inline emphasis, vector cards, and grouped layouts.
- **Negative / Trade-offs:** Mixed-style PPTX text boxes produce inline `<span style="...">` HTML (rendered cleanly via `sanitizeHtml`), while uniform text boxes stay plain text.
