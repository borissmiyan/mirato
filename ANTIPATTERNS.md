# ANTIPATTERNS.md — Forbidden Engineering & UI Antipatterns

> **Rule for AI Agents:** Read before proposing architecture or modifying code. Never introduce these patterns.

---

## AP-001 — Raw Emojis in User Interfaces

**Severity:** 🔴 Critical — Breaks platform consistency and professional design aesthetics.

```tsx
// ❌ WRONG
<button>⚡ Quick Actions</button>
<span>🛡️ Verified</span>

// ✅ CORRECT
import { Zap, ShieldCheck } from 'lucide-react';
<button><Zap className="w-4 h-4 mr-2" /> Quick Actions</button>
<span className="flex items-center gap-1"><ShieldCheck className="w-4 h-4 text-emerald-400" /> Verified</span>
```

---

## AP-002 — Direct DB / API Client Calls inside Presentation Components

**Severity:** 🔴 Critical — Violates separation of concerns and breaks offline resilience.

```tsx
// ❌ WRONG
export function UserProfile() {
  useEffect(() => {
    supabase.from('users').select('*').then(...); // Direct API coupling
  }, []);
}

// ✅ CORRECT
import { fetchUserProfile } from '@/services/userService';
export function UserProfile() {
  const { data } = useQuery(['user'], fetchUserProfile); // Encapsulated in service layer
}
```

---

## AP-003 — Unmemoized Large Lists & Heavy Child Callbacks

**Severity:** 🟠 High — Causes massive UI frame drops and garbage collection churn.

```tsx
// ❌ WRONG
{items.map(item => (
  <ListItem item={item} onClick={() => handleSelect(item.id)} />
))}

// ✅ CORRECT
const handleSelect = useCallback((id: string) => { ... }, []);
// Inside ListItem.tsx:
export const ListItem = React.memo(function ListItem({ item, onSelect }: Props) { ... });
```

---

## AP-004 — Modifying Existing Tests to Make Broken Code Pass

**Severity:** 🔴 Critical (Anti-Tampering Violation) — Masks regression bugs. Existing tests are immutable truth.

---

## AP-005 — Glassmorphism & Translucent UI Surfaces

**Severity:** 🔴 Critical — Violates Mirato's solid opaque visual language and degrades GPU compositor performance on macOS Electron.

- **NEVER** apply `backdrop-blur-*` or semi-transparent backgrounds (`bg-stone-900/60`, `bg-stone-950/80`, `bg-white/5` panels, etc.) to UI surfaces: panels, sidebars, headers, footers, cards, popovers, menus, dropdowns, toolbars, or inputs.
- **ONLY** modal dimming backdrops (`fixed inset-0 ... apple-backdrop`) may use `backdrop-blur-*` and dark translucency.

```tsx
// ❌ WRONG
<div className="bg-stone-900/80 backdrop-blur-xl border border-white/10">...</div>

// ✅ CORRECT
<div className="bg-stone-900 border border-white/10">...</div>
```

---

## AP-006 — Monospace Fonts in UI Chrome

**Severity:** 🔴 Critical — Monospace typography looks raw and developer-centric instead of polished studio software.

- **NEVER** use `font-mono` in UI chrome: badges, language chips, translation codes (`RST`, `KJV`), hymn numbers, counters, metadata, buttons, or labels.
- Use the standard sans-serif UI font with `tabular-nums` whenever numeric alignment is needed.

---

## AP-007 — Middle-Dot (`·` / `•`) Metadata Separators

**Severity:** 🔴 Critical — Concatenating metadata with middle dots (`Выбрано: 2 · ~4.2 МБ`, `385 • ~2.1 МБ`, `Mirato · Church Edition`) is dated AI-slop design.

- **NEVER** join metadata values with `·`, `•`, or `|` text separators.
- **ALWAYS** express distinct attributes with semantic `lucide-react` icons, compact chips/badges, or clean flex spacing (`gap-2` / `gap-3`).

```tsx
// ❌ WRONG
<span>385 • ~2.1 МБ</span>
<span>Выбрано: 2 · ~4.2 МБ</span>

// ✅ CORRECT
<div className="flex items-center gap-2">
  <span className="inline-flex items-center gap-1 text-xs text-stone-400 tabular-nums">
    <Music className="w-3.5 h-3.5" /> 385
  </span>
  <Headphones className="w-3.5 h-3.5 text-stone-400" />
</div>
```

---

## AP-008 — Undersized Hit Targets, Uneven Heights & Unfilled Ghost Buttons

**Severity:** 🔴 Critical — Breaks visual proportion, rhythm, and touch/click ergonomics.

- **48px interactive rhythm:** All buttons, checkboxes/radio hit-targets, and adjacent status chips in the same bar MUST have a `48px` (`h-12`, `min-w-[48px]`) hit target and equal vertical height (e.g., a size chip next to "Next" must match the `48px` button height).
- **Equal 8px minimum spacing:** Maintain at least `8px` (`p-2`, `gap-2`) equally on top, bottom, left, and right around interactive controls inside cards and toolbars.
- **No unfilled ghost buttons:** Every action button MUST have a solid background fill (`variant="secondary"` or `variant="primary"`). Never render text-only transparent `variant="ghost"` buttons in onboarding or primary studio flows.

---

## AP-009 — Border Outlines on Cards, Buttons & Chips

**Severity:** 🔴 Critical — Hairline borders around cards, buttons, and chips look dated and noisy.

- **NEVER** put `border` outlines around cards, buttons, badges, or chips in Mirato UI.
- **ALWAYS** separate surfaces purely through **tonal elevation** (distinct solid background fills: e.g. `#141210` panel → `#1e1b18` card/button → `#332d27` active/focused card, with contrasting recessed `#141210` or `#1c1916` chips inside active cards so chips never blend into the card background).

---

## AP-010 — Rounded OS Window Corners on Frameless Projector & Stage Windows

**Severity:** 🔴 Critical — On macOS, Electron frameless `BrowserWindow`s default to `roundedCorners: true`, exposing desktop pixels behind the 4 corners of fullscreen projector and stage displays.

- **ALWAYS** set `roundedCorners: false` and `hasShadow: false` on frameless output `BrowserWindow` instances (`projectorWindow`, `stageWindow`) in `electron/windows/windowManager.ts` so they fill 100% of the physical screen edge-to-edge.
