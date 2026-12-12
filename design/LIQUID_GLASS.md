# TRACEFORGE AI — Liquid Glass design spec

Single source of truth for the frontend redesign. **Every** new or restyled
surface must follow this document. Read it before writing any UI code.

---

## 1. Palette

| Token | Dark (default) | Light | Usage |
|---|---|---|---|
| `--bg` | `#04060c` obsidian | `#eef1f7` | page stage (rendered by `AmbientBackdrop`) |
| `--primary` | `#8b5cf6` violet | `#6d28d9` | brand actions, gradients |
| `--accent` | `#22d3ee` electric cyan | `#0e7490` | focus, links, active icons |
| `--success` | `#34d399` emerald | `#047857` | healthy / resolved |
| `--warning` | `#fbbf24` | `#b45309` | degraded / approval gate |
| `--danger` | `#f87171` | `#dc2626` | critical / rejected |
| `--fg` / `--fg-muted` / `--fg-subtle` | `#e9eefb` / `#94a2ba` / `#66748c` | `#080d1a` / `#44516a` / `#7b879d` | text ladder |

Never hardcode a colour literal in a component — use the Tailwind tokens
(`text-fg`, `bg-primary-soft`, `text-accent`, …) or `color-mix(in srgb, var(--x) N%, transparent)`.

**Contrast rule:** body text ≥ 4.5:1, large/secondary text ≥ 3:1. Primary
gradient buttons use `#8B5CF6 → #6D28D9 → 0E7490` so white text stays legible
across the whole ramp — do not extend it to `#22D3EE`.

---

## 2. The glass stack (optical depth, not just blur)

A panel is four layers. Use `.lg` — it composes all of them:

1. **body tint** — `--glass` (translucent, theme aware)
2. **volume** — vertical light falloff (bright top → dark bottom)
3. **edge refraction** — inset top highlight, inset bottom shadow, plus a
   1px gradient hairline rim (`.lg::after`, mask-composite)
4. **specular** — cursor-tracked radial highlight (`.lg::before`, driven by
   `--lg-x/--lg-y` which `useSpecular()` writes once per animation frame)

**Blur budget (hard rule).** `backdrop-filter` is expensive. Only these may
use `lg-blur`:
- `GlassNavbar` / app `Topbar`
- `Sidebar`
- `GlassModal`, toast, user menu popover
- the auth form card (`.glass-v3`)

Cards, list rows, tiles, badges and inputs must **not** use `backdrop-filter`
— they ride on gradients + shadows.

### CSS classes available

| Class | Purpose |
|---|---|
| `.lg` | full glass panel (tint + volume + bevel + rim + specular) |
| `.lg-soft` | inner tile: tint + 1px border, no rim/shadow (nest inside `.lg`) |
| `.lg-blur` | **opt-in** backdrop refraction |
| `.lg-sheen` | travelling specular band (decorative) |
| `.btn-sheen` | same band but only runs on `.group:hover` |
| `.lg-glow-cyan` / `.lg-glow-violet` | outer colour glow |
| `.text-gradient` | violet→cyan gradient text |
| `.ambient` | fixed obsidian + aurora stage (z-index:-1, rendered once in root layout) |
| `.bg-grid` | blueprint grid mask |
| `.skeleton` | shimmer loader |
| `.tabular` | tabular numerals |

---

## 3. Reusable components — import from `@/components/glass`

```ts
import {
  LiquidGlass,      // core panel: blur / soft / glow / sheen / radius / interactive
  GlassCard, GlassCardHeader, GlassCardTitle, GlassCardDescription,
  GlassCardContent, GlassCardFooter,
  GlassButton,      // fluid hover (spring lift) + press + hover sheen
  GlassInput, GlassTextarea, GlassLabel,
  GlassNavbar,      // floating pill/bar header
  GlassModal,       // AnimatePresence dialog, Esc + scroll lock
  GlassFooter,      // minimal glass footer
  PageTransition,   // per-route cinematic settle
  AmbientBackdrop,  // fixed aurora stage
  ToastProvider, useToast,   // animated notifications
} from "@/components/glass";
```

`ui/card`, `ui/button` and `ui/input` re-export the glass versions, so legacy
`<Card>` / `<Button>` / `<Input>` call sites are already glass. Prefer the
`Glass*` names in new code.

### Writing a panel

```tsx
<GlassCard className="p-5">            // rim + specular come for free
  <div className="relative z-[1]">…</div> // content above highlights
</GlassCard>
```
`GlassCardHeader/Content/Footer` already carry `relative z-[1]`. If you hand-roll
content inside a `LiquidGlass`, add `relative z-[1]` yourself.

---

## 4. Motion

- **Toolkit:** `framer-motion` for choreography, CSS for state changes.
- **Springs:** `stiffness 340–480, damping 26–36` (snappy, Apple-like).
- **Easing for non-springs:** `[0.22, 1, 0.36, 1]`.
- **Hover:** `whileHover={{ y: -1.5, scale: 1.015 }}`, **press:**
  `whileTap={{ scale: 0.965 }}`. Never move more than 2px.
- **Morphing:** the active sidebar pill uses `layoutId` — it glides between
  items. Reuse `layoutId` for tab underlines and segmented controls.
- **GPU only:** animate `transform` / `opacity` / `filter` (short blur peeks are
  fine). Never animate `width`, `height`, `top`, `left` on scroll paths.
- **Always** call `useReducedMotion()` and skip the animation when it returns
  true. The global CSS also collapses durations under
  `prefers-reduced-motion: reduce`.

---

## 5. Layout rules

- Page stage = `AmbientBackdrop` (already in root layout). Do **not** paint an
  opaque `bg-bg` over it, or the aurora disappears.
- Floating chrome sits in `sticky top-3/top-4` containers with `px-3` gutters.
- Max content width: `max-w-7xl` (`mx-auto`).
- Breakpoints: mobile-first; sidebar is `hidden lg:block` (drawer below `lg`).
- **No horizontal overflow at 375px** — the responsive Playwright check fails
  the build otherwise. Avoid `min-w-*` on full-width rows and give wide chip
  rows `overflow-x-auto no-scrollbar`.
- Radius scale: controls `rounded-xl` (sm: `rounded-lg`), panels
  `rounded-[22px]`–`rounded-[28px]`, pills `rounded-full`.

---

## 6. Honesty rules (non-negotiable, enforced by tests)

- Every simulated record keeps its `SIMULATED` badge/banner.
- Never fabricate AI output. If an endpoint is unavailable, render the real
  error (`error.message`) or an explicit "not available" state.
- Server-rendered pages must keep these exact markers (auth smoke test):
  `/dashboard` → `Overview` · `/incidents` → `Incidents` ·
  `/knowledge` → `Knowledge base` · `/reports` → `Reports` ·
  `/settings` → `Settings` · `/twin` → `digital twin` ·
  `/investigate` → `Autonomous investigation timeline` ·
  `/explainability` → `Explainability Studio` · `/` → `Explain` + `TraceForge`.
- Component tests assert exact strings/roles in
  `investigate-view.test.tsx`, `explainability-view.test.tsx`,
  `login-form.test.tsx`, `badge.test.tsx`, `sparkline.test.tsx`.
  **Run `bun run test` after every change.**

---

## 7. Performance checklist

- Three.js: `dynamic(..., { ssr: false })`, `dpr={[1, 1.75]}`,
  `frameloop="demand"` for reduced motion, dispose geometry/materials,
  shared materials / `InstancedMesh`, pause when `document.hidden`.
- Lazily `next/dynamic` any heavy scene; show a glass skeleton while loading.
- No allocation inside `useFrame`.
- Limit `backdrop-filter` per the blur budget above.
- One `requestAnimationFrame` write per pointer move (see `useSpecular`).
