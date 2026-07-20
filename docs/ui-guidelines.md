# UI Guidelines

These reflect the conventions already established in `src/app/globals.css`
and `src/components/ui/*` — new components should match them rather than
introduce parallel styles.

## Typography

- Font: Geist Sans (`--font-geist-sans`, via `next/font/google`), monospace
  fallback Geist Mono for code-like content. Applied globally in `body`.
- No formal type scale exists yet beyond utility classes used ad hoc
  (`text-sm`, `text-base`, `text-xs`, etc). As more routes are built, define
  a small set of heading/body scale utilities (e.g. via `SectionHeading` for
  section titles) rather than picking sizes per component.
- Headings should route through `components/ui/SectionHeading.tsx` where the
  pattern is a section title + optional subtitle, to keep section headers
  visually consistent.

## Spacing

- Layout width is controlled by `components/ui/Container.tsx` — use it
  instead of ad hoc `max-w-*`/`mx-auto` combinations.
- Section vertical rhythm and card padding follow Tailwind's default spacing
  scale (`p-4`, `gap-2`, etc, as seen in `ProductCard`) — stay on the default
  scale rather than introducing custom spacing values.

## Color palette

Defined as CSS variables in `globals.css` and exposed to Tailwind via
`@theme inline`:

| Token | Hex | Use |
|---|---|---|
| `primary-50`…`primary-700` | `#fff7ed` → `#b34c0b` | Brand orange — primary actions, links, focus rings |
| `accent-500` | `#f2542d` | Discount badges, wishlist active state |
| `success-500`/`600` | `#16a34a` / `#15803d` | Profit amounts, positive states |
| `ink-900`/`800`/`600`/`400` | `#14181f` → `#9ca3af` | Text hierarchy (headings → muted text) |
| `background` / `foreground` | `#ffffff` / `#1f2937` | Page background / default text |

New UI should draw colors from this palette (`bg-primary-600`,
`text-ink-900`, etc) rather than introducing raw hex values or Tailwind's
default gray/orange scales directly.

## Buttons

Use `components/ui/Button.tsx`. Supports:
- Variants: `primary`, `secondary`, `outline`, `outline-white`, `dark`
- Sizes: `md`, `lg`
- Renders as `<button>` or `<a>` depending on whether `href` is passed —
  don't hand-roll link-styled-as-button markup elsewhere.
- Base style: full pill (`rounded-full`), `active:scale-[0.97]` press
  feedback, `focus-visible:outline` for keyboard focus.

## Cards

Product/content cards follow the shape established in `ProductCard.tsx`:
`rounded-2xl border border-gray-100 bg-white`, `hover:shadow-lg` on hover,
image area using `PlaceholderArt` until real product images exist.

## Forms

No form components exist yet (Phase 2 introduces auth/checkout forms). When
added: inputs should share a single `ui/Input`-style component (analogous to
`Button`) with consistent focus-ring, error, and disabled states — don't
style inputs inline per form.

## Tables

No tables exist yet (introduced with admin/reseller dashboards in
Phase 3/4). When added, prefer a shared `ui/Table` wrapper for consistent
header, zebra-striping, and responsive (horizontally-scrollable) behavior,
rather than raw `<table>` markup per dashboard page.

## Modals

No modal/dialog component exists yet. When needed, use the native `<dialog>`
element or a single shared `ui/Modal` component with a consistent
focus-trap and `Escape`-to-close behavior — do not implement ad hoc overlays
per feature.

## Responsive breakpoints

Tailwind defaults (`sm`, `md`, `lg`, `xl`, `2xl`) plus a custom `xs: 480px`
breakpoint defined in `globals.css` for phone-width tuning below `sm`.
Design mobile-first: base styles target the smallest screen, breakpoints add
complexity upward.

## Animations

- Standard transition timing: `duration-200`/`duration-300 ease-out`,
  consistent with `Button` and `ProductCard`.
- All motion must respect `prefers-reduced-motion: reduce` — already
  enforced globally in `globals.css` (durations collapse to ~0). Do not add
  animations that bypass this (e.g. raw CSS animations outside Tailwind's
  transition utilities) without also respecting the same media query.

## Accessibility

- Skip-to-content link present in the root layout — keep it as the first
  focusable element on every route.
- Icon-only controls must have `aria-label` and, where they toggle state,
  `aria-pressed` (see the wishlist button in `ProductCard.tsx`).
- Focus states use `focus-visible:outline` with an explicit color and
  offset — never remove focus outlines without providing a visible
  replacement.
- Maintain sufficient contrast against the `ink`/`primary` palette above;
  don't introduce lighter tints for body text.

## Dark mode strategy

Not implemented yet — `globals.css` defines `background`/`foreground` as
static values with no `prefers-color-scheme` handling. If/when dark mode is
added, extend the existing `@theme inline` token approach (swap the CSS
variable values under a `.dark` class or `prefers-color-scheme: dark` media
query) rather than introducing a second, parallel color system.
